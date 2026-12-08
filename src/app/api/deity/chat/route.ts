
import { createClient } from '@supabase/supabase-js';
import { embedOpenAI, streamOpenAI, responseInputBound, isOpenAIAccountFailure } from '@/lib/deity/openai-provider';
import { ChatAllowanceError, allowanceResponse } from '@/lib/deity/chat-allowance';
import { openChatBudget, CHAT_OUTPUT_TOKENS, type ChatBudget } from '@/lib/deity/chat-budget-server';
import { readChatRequest } from '@/lib/deity/chat-request';
import { isNssoProductQuestion } from '@/lib/deity/product-context';
import { chatFailureDetails, type ChatPhase } from '@/lib/deity/chat-diagnostics';
import { startChatWithRecovery } from '@/lib/deity/chat-recovery';
import { createActionPayload, normalizeToolCall, type DeityAction } from '@/lib/deity/actionParser';
import { analyzeSEO } from '@/lib/deity/seoAnalyzer';
import { DEITY_TOOLS } from '@/lib/deity/tools';
import { detectCategory, detectResourceFiles, assembleSystemPrompt, detectSectionIntent, detectKnowledgeIntent } from '@/lib/deity/contextManager';
import { assessLinkHealth } from '@/lib/deity/linkVerifier';
import { reportRuntimeSignal } from '@/lib/server/runtime-signals';
import { calculateProfileCompleteness } from '@/lib/profile-completeness';
import { isTransientAuthError } from '@/lib/auth-errors';
import { createPrivilegedFetch } from '@/lib/server/privileged-fetch';
import { withRuntimeGuard } from '@/lib/server/runtime-route';
import { isUuid } from '@/lib/profile-mutations';
import { DOCUMENT_IMPORT_PROMPT, DOCUMENT_OUTPUT_TOKENS, documentImportBlock } from '@/lib/deity/document-import';

export const maxDuration = 90;
const allowedToolNames = new Set(DEITY_TOOLS.map(tool => tool.name));

// Category configuration with optimized thresholds
const CATEGORY_CONFIG: Record<string, { files: string[], threshold: number }> = {
    'Films / Inspiration': {
        files: ['Films.csv'],
        threshold: 0.35 // Lower for creative/broad matches
    },
    'Courses': {
        files: ['COURSES.csv'],
        threshold: 0.4
    },
    'AI Tools': {
        files: ['AI TOOLS.csv', 'AI Job Application Tools.csv', 'AI Business Advice.md'],
        threshold: 0.4
    },
    'Career': {
        files: [
            'Career Coaching.csv', 'Companies Hiring.csv', 
            'Remote Job Boards and Companies - Remote Boards.csv', 
            'Tech PM Job Boards.csv', 'US Tech Companies.csv', 
            'Make Money Online.csv', 'Content Creation Advice.md'
        ],
        threshold: 0.45
    },
    'Services': {
        files: ['SERVICES.csv'],
        threshold: 0.4
    },
    'Places': {
        files: ['PLACES TO GO.csv'],
        threshold: 0.4
    },
    "Member's Clubs": {
        files: ['PLACES TO GO.csv'],
        threshold: 0.4
    },
    'Start-up / Investors': {
        files: [
            'Angel Investor Database.csv', 'EIS Investors.csv', 
            'Family Offices Database.csv', 'UK Business Grants.csv', 
            'VC Investor Database.csv', 'ACCELERATORS.csv',
            'Business_Knowledge.csv', 'Pitch Deck Structures.md'
        ],
        threshold: 0.5 // Higher for precise business matching
    }
};

// ... (existing imports)

async function handlePOST(req: Request) {
    let budget: ChatBudget | undefined;
    let phase: ChatPhase = 'request';
    let requestId = crypto.randomUUID() as string;
    const deadline = Date.now() + 80_000;
    const upstream = new AbortController();
    let consumerCancelled = false;
    const abortForRequest = () => upstream.abort(new DOMException('Chat request cancelled', 'AbortError'));
    const deadlineTimer = setTimeout(() => upstream.abort(new DOMException('Chat deadline reached', 'TimeoutError')), 80_000);
    const cleanup = () => {
        clearTimeout(deadlineTimer);
        req.signal.removeEventListener('abort', abortForRequest);
    };
    if (req.signal.aborted) abortForRequest();
    else req.signal.addEventListener('abort', abortForRequest, { once: true });
    const providerSignal = (timeout: number) => AbortSignal.any([upstream.signal, AbortSignal.timeout(timeout)]);
    try {
        upstream.signal.throwIfAborted();
        const { message, category, history, disableTools, expectedAccountId, document } = await readChatRequest(req);
        upstream.signal.throwIfAborted();
        phase = 'allowance';
        budget = await openChatBudget(req, 'chat');
        requestId = budget.requestId;
        phase = 'context';
        // Build/import paths must not instantiate a privileged client or model.
        // The configured allowance gate has already checked the required server settings.
        const dependencyFetch = createPrivilegedFetch({ requestId });
        const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
            auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
            global: { fetch: async (input, init) => {
                try { return await dependencyFetch(input, { ...init,
                    signal: init?.signal ? AbortSignal.any([upstream.signal, init.signal]) : upstream.signal }); }
                catch {
                    // Auth's pinned SDK logs transport exceptions internally.
                    // The safe dependency diagnostic was already emitted; never
                    // hand that logger a raw URL, token, or exception message.
                    throw new TypeError('Deity profile dependency is unavailable');
                }
            } },
        });

        // Optimization: Fast-track system follow-ups (Skip Search)
        const isSystemFollowUp = message.startsWith('[SYSTEM:');

        // Auto-detect category
        const resourceFiles = detectResourceFiles(message);
        const productQuestion = isNssoProductQuestion(message) && !resourceFiles;
        const detectedCategory = productQuestion ? null : resourceFiles ? 'Start-up / Investors' : category || detectCategory(message);

        // Detect User Intent (Profile vs Knowledge)
        const intents = detectSectionIntent(message, history || []);
        const isKnowledgeIntent = detectKnowledgeIntent(message);

        // Profile Intent is now only valid if it's NOT a strong knowledge query
        const isProfileIntent = !isKnowledgeIntent && (
            intents.hasLinkIntent || intents.hasExperienceIntent ||
            intents.hasProjectIntent || intents.hasEducationIntent ||
            intents.hasProductIntent ||
            message.toLowerCase().includes('bio') ||
            message.toLowerCase().includes('headline') ||
            message.toLowerCase().includes('update')
        );

        // Determine file filters and threshold based on category
        let filterFiles: string[] | null = null;
        let threshold = 0.4; // Default threshold
        let skipSearch = false; // Flag to skip RAG

        if (productQuestion) {
            // Similarity search over third-party resources cannot establish our product's identity.
            skipSearch = true;
        } else if (resourceFiles) {
            filterFiles = resourceFiles;
            threshold = 0.3; // Calibrated against fresh OpenAI query embeddings.
        } else if (detectedCategory && CATEGORY_CONFIG[detectedCategory]) {
            // User specified a category or auto-detected knowledge topic - use its filters
            filterFiles = CATEGORY_CONFIG[detectedCategory].files;
            threshold = CATEGORY_CONFIG[detectedCategory].threshold;
        } else if (isProfileIntent || isSystemFollowUp) {
            // User is explicitly managing profile (and not asking a question)
            // OR System follow-up message.
            skipSearch = true;
            console.log(`⚡ Skipping Knowledge Search (${isSystemFollowUp ? 'System Follow-Up' : 'Profile Intent'} Detected)`);
        } else {
            // No category specified AND no clear profile intent - use GLOBAL SEARCH (Smart Fallback)
            // By setting filterFiles to null, we search the ENTIRE database.
            filterFiles = null;
            threshold = 0.45;
            console.log('🌍 No category/intent specified, using GLOBAL SEARCH filters.');
        }

        // Fetch comprehensive user context for personalization
        let userContext = `USER PROFILE:\n(User is not logged in or no profile found. Treat as a new visitor.)`;
        let userName = "User";
        let userId: string | null = null;
        let profileCompleteness = 0;
        // IDs of the caller's own rows; edit/remove proposals must name one of these.
        const ownedRowIds = new Set<string>();
        let needsBioHelp = false;
        let contextData: any = null;
        let seoContext = '';

        const authHeader = req.headers.get('authorization');
        if (!authHeader && expectedAccountId) throw new ChatAllowanceError('chat_authentication_required', 401);
        if (authHeader) {
            try {
                const token = /^Bearer ([^\s]+)$/i.exec(authHeader)?.[1];
                if (!token) throw new ChatAllowanceError('chat_authentication_required', 401);
                const { data: { user }, error: authError } = await supabase.auth.getUser(token);
                if (isTransientAuthError(authError)) throw new ChatAllowanceError('chat_authentication_unavailable', 503);
                if (authError || !user) throw new ChatAllowanceError('chat_authentication_required', 401);
                if (expectedAccountId && user.id !== expectedAccountId) throw new ChatAllowanceError('chat_account_changed', 401);
                {
                    userId = user.id;

                    const { data: fetchedContext, error: contextError } = await supabase.rpc('get_agent_context', {
                        user_uuid: userId
                    });

                    if (contextError || !fetchedContext || typeof fetchedContext !== 'object' || Array.isArray(fetchedContext)
                        || !fetchedContext.profile || typeof fetchedContext.profile !== 'object' || Array.isArray(fetchedContext.profile)) {
                        console.error('Deity context unavailable', { code: 'PROFILE_CONTEXT_UNAVAILABLE', requestId });
                        throw new ChatAllowanceError('chat_profile_context_unavailable', 503);
                    } else {
                        // The legacy context RPC deliberately omits link IDs.
                        // Read canonical rows only for the freshly verified owner
                        // so edit proposals never depend on invented/stale IDs.
                        const { data: ownedLinks, error: linksError } = await supabase.from('links')
                            .select('id,user_id,link_name,link_url').eq('user_id', userId)
                            .order('display_order', { ascending: true }).order('id', { ascending: true }).limit(501);
                        const contextTextValue = (value: unknown, maximum: number) => value === null || typeof value === 'string' && value.length <= maximum;
                        if (linksError || !Array.isArray(ownedLinks) || ownedLinks.length > 500
                            || !ownedLinks.every(link => link && typeof link === 'object' && !Array.isArray(link)
                                && link.user_id === userId && isUuid(link.user_id) && isUuid(link.id)
                                && contextTextValue(link.link_name, 300) && contextTextValue(link.link_url, 4096))
                            || new Set(ownedLinks.map(link => link.id)).size !== ownedLinks.length) {
                            console.error('Deity context unavailable', { code: 'OWNED_LINK_CONTEXT_UNAVAILABLE', requestId });
                            throw new ChatAllowanceError('chat_profile_context_unavailable', 503);
                        }
                        // Read-only representation: incomplete/legacy URLs are
                        // still useful when the user asks to repair their link.
                        // Never write these fallbacks or relax mutation rules.
                        contextData = { ...fetchedContext, links: ownedLinks.map(link => ({ id: link.id, link_name: link.link_name ?? '', link_url: link.link_url ?? '' })) };
                        ownedLinks.forEach(link => ownedRowIds.add(link.id));
                        // The legacy RPC omits row IDs for these sections too. Read the
                        // caller's own rows so Deity can edit or remove them; if this
                        // read fails, Deity can still add rows but not edit existing ones.
                        const ownedSections = await Promise.all([
                            supabase.from('experiences').select('id,user_id,job_title,company_name,start_year,end_year').eq('user_id', userId).limit(200),
                            supabase.from('qualifications').select('id,user_id,qualification_name,institution,start_year,end_year').eq('user_id', userId).limit(200),
                            supabase.from('projects').select('id,user_id,project_name,description,contribution').eq('user_id', userId).limit(200),
                        ]);
                        const [experiences, qualifications, projects] = ownedSections.map(({ data, error }) =>
                            !error && Array.isArray(data) && data.every(row => row && row.user_id === userId && isUuid(row.id)) ? data : null);
                        if (experiences) contextData.experiences = experiences;
                        if (qualifications) contextData.qualifications = qualifications;
                        if (projects) contextData.projects = projects;
                        for (const rows of [experiences, qualifications, projects]) rows?.forEach(row => ownedRowIds.add(row.id));

                        // Calculate profile completeness
                        profileCompleteness = calculateProfileCompleteness(contextData);
                        needsBioHelp = !contextData.profile?.bio || contextData.profile.bio.trim() === '';

                        // Calculate SEO Scores
                        if (contextData.profile) {
                            const bioSeo = contextData.profile.bio ? analyzeSEO(contextData.profile.bio, 'bio') : null;
                            const headlineSeo = contextData.profile.headline ? analyzeSEO(contextData.profile.headline, 'headline') : null;

                            if ((bioSeo && bioSeo.score < 8) || (headlineSeo && headlineSeo.score < 8)) {
                                seoContext = `\nSEO & QUALITY ANALYSIS (For your reference to help the user):\n`;
                                if (bioSeo) seoContext += `- Bio Score: ${bioSeo.score}/10. Suggestions: ${bioSeo.suggestions.join(' ')}\n`;
                                if (headlineSeo) seoContext += `- Headline Score: ${headlineSeo.score}/10. Suggestions: ${headlineSeo.suggestions.join(' ')}\n`;
                            }
                        }

                        // Determine user name
                        if (contextData.profile) {
                            userName = contextData.profile.full_name || contextData.profile.username || "User";
                        }

                        // Build rich context string
                        const ctx = [];

                        if (contextData.profile) {
                            ctx.push(`USER PROFILE:`);
                            ctx.push(`Name: ${contextData.profile.full_name}`);
                            if (contextData.profile.headline) ctx.push(`Headline: ${contextData.profile.headline}`);
                            if (contextData.profile.bio) ctx.push(`Bio: ${contextData.profile.bio}`);
                        }

                        // Shortened Context Building to save lines
                        if (contextData.experiences?.length > 0) ctx.push(`\nEXPERIENCE:\n` + contextData.experiences.map((e: any) => `- ${e.id ? `[id: ${e.id}] ` : ''}${e.job_title} at ${e.company_name} (${e.start_year} - ${e.end_year || 'Present'})`).join('\n'));
                        if (contextData.projects?.length > 0) ctx.push(`\nPROJECTS:\n` + contextData.projects.map((p: any) => `- ${p.id ? `[id: ${p.id}] ` : ''}${p.project_name}: ${p.description}`).join('\n'));
                        if (contextData.products?.length > 0) ctx.push(`\nPRODUCTS:\n` + contextData.products.map((p: any) => `- ${p.name}: ${p.description}`).join('\n'));
                        if (contextData.qualifications?.length > 0) ctx.push(`\nQUALIFICATIONS:\n` + contextData.qualifications.map((q: any) => `- ${q.id ? `[id: ${q.id}] ` : ''}${q.qualification_name} from ${q.institution}`).join('\n'));
                        if (contextData.links?.length > 0) ctx.push(`\nLINKS (use only these owned IDs for edits):\n` + contextData.links.map((l: any) => `- [id: ${l.id}] ${l.link_name}: ${l.link_url}`).join('\n'));
                        if (contextData.contacts?.length > 0) ctx.push(`\nCONTACTS:\n` + contextData.contacts.map((c: any) => `- ${c.method}: ${c.value}`).join('\n'));

                        if (ctx.length > 0) {
                            userContext = ctx.join('\n');
                        }
                    }
                }
            } catch (err) {
                if (err instanceof ChatAllowanceError) throw err;
                console.error('Deity context unavailable', chatFailureDetails(err, 'context', requestId));
                throw new ChatAllowanceError(userId ? 'chat_profile_context_unavailable' : 'chat_authentication_unavailable', 503);
            }
        }

        // Fixed booleans only: diagnose missing capabilities without retaining
        // tokens, owner IDs, profile content, prompts, or provider replies.
        try { console.info('Deity chat capabilities', { requestId, signedIn: !!userId,
            profileContextLoaded: !!contextData, toolsEnabled: !!userId && !disableTools,
            expectedAccountPresent: !!expectedAccountId }); } catch { /* Diagnostics never change the outcome. */ }

        // 3. Search for relevant context (Intelligent Retrieval)
        let documents: any[] = [];

        // ONLY perform search if not skipped
        if (!skipSearch) {
            console.log('Deity retrieval started', { requestId });

            // 1. Generate embedding for user query
            phase = 'query_embedding';
            budget.addEmbedding(message);
            const embedding = await embedOpenAI(message, providerSignal(10_000));

            // 1b. Generate embedding for user profile (for re-ranking)
            let profileEmbedding = null;
            if (userId && userContext && userContext.length > 50) {
                try {
                    phase = 'profile_embedding';
                    const contextForEmbedding = userContext.substring(0, 1000);
                    budget.addEmbedding(contextForEmbedding);
                    profileEmbedding = await embedOpenAI(contextForEmbedding, providerSignal(10_000));
                } catch (err) {
                    if (isOpenAIAccountFailure(err)) throw err;
                    console.error('Deity optional profile embedding unavailable', chatFailureDetails(err, 'profile_embedding', requestId));
                }
            }

            // Primary Search
            phase = 'retrieval';
            const { data: primaryResults, error: primaryError } = await supabase.rpc('intelligent_search_openai_v1', {
                query_embedding: embedding,
                query_text: message,
                profile_embedding: profileEmbedding,
                match_threshold: threshold,
                match_count: 8,
                filter_files: filterFiles,
                candidate_count: 50
            });

            if (!primaryError && primaryResults) {
                documents = primaryResults;
            } else {
                console.error('Deity retrieval unavailable', { code: 'RETRIEVAL_UNAVAILABLE', requestId });
                throw new TypeError('Knowledge retrieval unavailable');
            }

            // Soft-Filter Logic
            if (!primaryError && !resourceFiles && detectedCategory && filterFiles && documents.length === 0) {
                console.log(`⚠️ Soft-Filter Triggered. Switching to Global Search.`);
                const { data: globalResults, error: globalError } = await supabase.rpc('intelligent_search_openai_v1', {
                    query_embedding: embedding,
                    query_text: message,
                    profile_embedding: profileEmbedding,
                    match_threshold: 0.45,
                    match_count: 8,
                    filter_files: null,
                    candidate_count: 50
                });

                if (globalError) throw new TypeError('Knowledge retrieval unavailable');
                if (globalResults?.length > 0) {
                    documents = globalResults;
                }
            }

        }

        // 3. Select final documents (Intelligent Search already ranked them by relevance)
        // We skip the old 'rerankDocuments' function because it doesn't use vector-based profile similarity.
        const finalDocs = documents.slice(0, 5);

        // Assess format without contacting corpus-controlled URLs. Link health and
        // source facts are not live-verified by retrieval.
        phase = 'link_checks';

        // 4. Construct System Prompt
        const contextText = finalDocs?.map((doc: any) => {
            const link = doc.metadata?.url || doc.metadata?.link;
            const sourceInfo = link && assessLinkHealth(link) === 'unverified' ? link
                : doc.metadata?.source || doc.metadata?.title || 'Unknown Source';
            return `SOURCE/LINK: ${String(sourceInfo).slice(0, 2000)} [CURATED SOURCE; LINK HEALTH AND FACTS NOT LIVE-VERIFIED]\nCONTENT:\n${String(doc.content).slice(0, 12000)}`;
        }).join('\n\n---\n\n') || '';

        // --- DYNAMIC SYSTEM PROMPT ASSEMBLY (Phase 2) ---
        // Modularized via contextManager to handle Intent Arbitration and Focus Locking
        const systemPrompt = assembleSystemPrompt({
            userName,
            profileCompleteness,
            userContext,
            seoContext,
            contextText,
            detectedCategory,
            needsBioHelp,
            message,
            history,
            isLoggedIn: !!userId,
            toolsEnabled: !!userId && !disableTools,
        });

        // 4. Initialize Model with System Instruction AND Tools
        // Disable tools entirely for Guest Users to prevent any hallucinated profile updates, and save tokens!
        const chatContents: Array<{ role: 'user' | 'assistant'; content: string }> = (history || []).map(msg => ({ role: msg.role === 'model' ? 'assistant' : 'user', content: msg.content }));
        const importing = !!document && !!userId && !disableTools;
        chatContents.push({ role: 'user', content: importing ? `${message}\n\n${documentImportBlock(document!)}` : message });
        const outputTokens = importing ? DOCUMENT_OUTPUT_TOKENS : CHAT_OUTPUT_TOKENS;
        const generationOptions = { system: importing ? `${systemPrompt}\n\n${DOCUMENT_IMPORT_PROMPT}` : systemPrompt, messages: chatContents, maxOutputTokens: outputTokens,
            ...(!disableTools && userId ? { tools: DEITY_TOOLS } : {}) };

        // 6. Generate Response Stream
        phase = 'count_tokens';
        const tokenCount = { totalTokens: responseInputBound(generationOptions) };
        phase = 'completion_allowance';
        await budget.prepare(tokenCount.totalTokens, outputTokens);
        phase = 'generation';
        const result = await startChatWithRecovery({
            generate: () => {
                upstream.signal.throwIfAborted();
                return streamOpenAI(generationOptions, providerSignal(40_000));
            },
            budget,
            deadline,
            reserveRetry: async () => {
                upstream.signal.throwIfAborted();
                console.warn('Deity transient provider 503; one separately budgeted retry', { requestId });
                phase = 'allowance';
                budget = await openChatBudget(req, 'chat');
                requestId = budget.requestId;
                phase = 'completion_allowance';
                await budget.prepare(tokenCount.totalTokens, outputTokens);
                phase = 'generation';
            },
        });
        const activeBudget = budget;
        // The SDK aggregates the same stream in a separate promise; observe its
        // rejection even if a disconnect makes the chunk iterator fail first.
        void result.response.catch(() => undefined);

        // Create a readable stream for the response which handles Tool Calls
        const stream = new ReadableStream({
            start(controller) {
                // Return immediately so stream cancellation can abort the producer
                // even while its asynchronous iterator is waiting for another chunk.
                void (async () => {
                let fullResponse = '';
                try {
                const collectedActions: DeityAction[] = [];
                let rejectedProposalCount = 0;

                // Stream chunks as they arrive
                for await (const chunk of result.stream) {
                    upstream.signal.throwIfAborted();
                    // Handle Text
                    const chunkText = chunk.text;
                    if (chunkText) {
                        fullResponse += chunkText;
                        controller.enqueue(new TextEncoder().encode(chunkText));
                    }

                    // Handle Function Calls (Tools)
                    const calls = chunk.calls;
                    if (calls && calls.length > 0) {
                        calls.forEach(call => {
                            console.log('Deity tool call received', { requestId });

                            const normalized = userId && !disableTools ? normalizeToolCall(call.name, call.args) : null;
                            const targetId = normalized && 'id' in normalized.change ? normalized.change.id : null;
                            const proposal = normalized && (targetId === null || ownedRowIds.has(targetId)) ? normalized : null;
                            if (proposal && collectedActions.length < 20) collectedActions.push(proposal);
                            else {
                                rejectedProposalCount++;
                                console.warn('Deity tool proposal rejected', { requestId, code: 'INVALID_PROFILE_PROPOSAL', toolName: allowedToolNames.has(call.name) ? call.name : 'unknown' });
                            }
                        });
                    }
                }

                // After full response, detect if LLM indicated lack of knowledge
                const lackOfKnowledgePhrases = [
                    "i don't have",
                    "i can't access",
                    "not in my database",
                    "i don't have access",
                    "no information about",
                    "i'm not sure",
                    "i don't know",
                    "unable to find",
                    "couldn't find"
                ];

                const responseLower = fullResponse.toLowerCase();
                const lacksKnowledge = lackOfKnowledgePhrases.some(phrase =>
                    responseLower.includes(phrase)
                );

                if (lacksKnowledge) {
                    const categoryKeywords: Record<string, string[]> = {
                        'Films / Inspiration': ['film', 'movie'],
                        'Courses': ['course', 'learn'],
                        'AI Tools': ['ai', 'tool'],
                        'Career': ['job', 'career'],
                        'Start-up / Investors': ['investor', 'startup']
                    };

                    function suggestCategoryStreaming(msg: string): string | null {
                        const lowerMsg = msg.toLowerCase();
                        for (const [cat, keywords] of Object.entries(categoryKeywords)) {
                            if (keywords.some(kw => lowerMsg.includes(kw))) {
                                return cat;
                            }
                        }
                        return null;
                    }

                    const suggestedCat = suggestCategoryStreaming(message);
                    if (suggestedCat && suggestedCat !== category) {
                        const tip = `\n\n💡 Tip: I noticed you were asking about ${suggestedCat}. Try selecting that category below for better search results!`;
                        controller.enqueue(new TextEncoder().encode(tip));
                    }
                }

                const response = await result.response;
                await activeBudget.finish(response.usage);
                try { console.info('Deity chat proposal outcome', { requestId,
                    acceptedProposalCount: collectedActions.length, rejectedProposalCount,
                    textPresent: !!fullResponse.trim() }); } catch { /* No raw reply is retained. */ }
                if (rejectedProposalCount > 0 && collectedActions.length === 0) {
                    controller.enqueue(new TextEncoder().encode(`${fullResponse.trim() ? '\n\n' : ''}Deity could not prepare a valid profile change. Nothing was changed. Please try again.`));
                } else if (!fullResponse.trim() && collectedActions.length === 0) throw new Error('Empty provider response');

                // The client parses the complete suffix after this delimiter as
                // JSON. Emit it only after all prose/tips and fallible provider
                // finalization, with no subsequent text or awaited work.
                if (collectedActions.length > 0) {
                    const payload = createActionPayload(collectedActions);
                    console.log(`🚀 Emitted ${collectedActions.length} Actions via Protocol`);
                    controller.enqueue(new TextEncoder().encode(payload));
                }
                controller.close();
                } catch (error) {
                    await activeBudget.blockOnProviderFailure(error);
                    await activeBudget.finish();
                    if (consumerCancelled || req.signal.aborted) {
                        try { controller.close(); } catch { /* The consumer already cancelled. */ }
                        return;
                    }
                    const failure = chatFailureDetails(error, 'stream', requestId);
                    reportRuntimeSignal('upstream_failed');
                    console.error('Deity chat failure', failure);
                    // Headers may already be sent. Finish with an explicit, safe message
                    // instead of a broken HTTP body that the UI mislabels as no connection.
                    try {
                        controller.enqueue(new TextEncoder().encode(`${fullResponse ? '\n\n' : ''}${failure.message}`));
                        controller.close();
                    } catch { /* Client disconnected; retain the reservation and diagnostic. */ }
                } finally { cleanup(); }
                })();
            },
            async cancel() {
                consumerCancelled = true;
                upstream.abort(new DOMException('Chat response cancelled', 'AbortError'));
                cleanup();
                // Reservation remains charged when final provider usage is unknown.
                await activeBudget.finish();
            },
        });

        return new Response(stream, {
            headers: {
                'Content-Type': 'text/plain; charset=utf-8',
                'Cache-Control': 'no-store',
                'X-Content-Type-Options': 'nosniff',
                'X-Deity-Request-Id': requestId,
            },
        });

    } catch (err: unknown) {
        upstream.abort();
        cleanup();
        await budget?.blockOnProviderFailure(err);
        await budget?.finish();
        if (req.signal.aborted) return Response.json({ error: 'This chat request was cancelled.', code: 'chat_cancelled' }, {
            status: 499, headers: { 'Cache-Control': 'no-store', 'X-Deity-Request-Id': requestId },
        });
        if (err instanceof ChatAllowanceError) {
            if (err.status >= 500) reportRuntimeSignal(err.code === 'chat_authentication_unavailable' || err.code === 'chat_profile_context_unavailable' ? 'upstream_failed' : 'budget_unavailable');
            const response = allowanceResponse(err);
            response.headers.set('X-Deity-Request-Id', requestId);
            return response;
        }
        const failure = chatFailureDetails(err, phase, requestId);
        reportRuntimeSignal(phase==='allowance'?'budget_unavailable':'upstream_failed');
        console.error('Deity chat failure', failure);
        return Response.json({ error: failure.message, code: failure.code, requestId }, { status: 503,
            headers: { 'Cache-Control': 'no-store', 'X-Deity-Request-Id': requestId } });
    }
}

export const POST = withRuntimeGuard(handlePOST);
