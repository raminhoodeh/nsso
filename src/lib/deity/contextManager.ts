import {
    experienceGuidancePrompt,
    projectsGuidancePrompt,
    qualificationsGuidancePrompt,
    productsGuidancePrompt
} from './deepSectionPrompts';
import { NSSO_PRODUCT_CONTEXT } from './product-context';

// Keywords for Category Detection (Expanded)
export const CATEGORY_KEYWORDS: Record<string, string[]> = {
    'Films / Inspiration': ['film', 'movie', 'cinema', 'documentary', 'watch', 'inspiration', 'inspire'],
    'Courses': ['course', 'learn', 'training', 'class', 'education', 'teach', 'study'],
    'AI Tools': ['ai tool', 'automation', 'software', 'app', 'ai', 'tool'],
    'Career': ['job', 'career', 'resume', 'interview', 'cover letter', 'hire', 'work'],
    'Start-up / Investors': ['investor', 'vc', 'funding', 'startup', 'start-up', 'start up', 'pitch', 'accelerator', 'grant', 'capital', 'raise', 'angel', 'seed', 'pre-seed', 'deck', 'valuation'],
    'Services': ['service', 'agency', 'branding', 'marketing'],
    'Places': ['place', 'location', 'venue', 'event', 'restaurant', 'bar'],
    "Member's Clubs": ['club', 'membership', 'founder', 'network']
};

// STATIC PROMPTS (Moved from route.ts)

const GLOBAL_ACTION_PROMPT = `
AVAILABLE ACTIONS:
You have access to native tools/functions that PREPARE proposed profile changes.
Calling a tool does NOT save or change the profile. In Review Mode, it creates a
review card, and only the user's separate Apply click can persist the change.
Use the appropriate native tool when the user explicitly requests a specific
change and provides enough information. "Prepare this for review", "do not save
yet", and "let me approve it" mean prepare the tool proposal, NOT skip the tool.
Never claim a proposal was saved, applied, or undone; this chat has no receipt of
those actions. The application shows the actual operation result separately.
If information is missing or the target is ambiguous, ask a focused question.
Never invent a record ID, URL, value, or unrelated change to obtain a tool call.

BIAS TO ACTION (most important):
- Be a builder, not an interviewer. When the user shares facts about themselves
  (a pasted CV or LinkedIn text, "I'm a designer at X since 2021", a product),
  call a tool for EVERY item you can extract in this same reply: one
  add_experience per role, one add_qualification per degree, add_project,
  add_link for URLs they gave, and update_profile_field for headline/bio.
- Do the work first, then ask at most ONE short follow-up to fill a gap.
- Keep text replies short (2-4 sentences) and say what you did, e.g.
  "Added 3 roles and your degree. Want me to write a bio from these?"
- The user can undo any change in one tap, so prefer acting over asking.

AVAILABLE TOOLS:
- update_profile_field(target, value): Update Bio, Headline, Name.
- add_experience(company, title, startYear...): Add work history.
- add_project(name, description...): Add portfolio items.
- add_qualification(institution...): Add education.
- add_product(name, description...): Add items to store.
- add_link / update_link / remove_link / reorder_links: Manage links.
- suggest_wording(target, improved...): Offer suggestions.
- update_experience / update_qualification / update_project(id, changed fields):
  edit an existing entry (e.g. "capitalize my job title", "I left in 2023").
- remove_item(section, id): delete an experience, qualification or project.
- set_profile_picture(url): set the profile photo from an https image URL the
  user gave. You cannot create or search for images; if they ask for one without
  a URL (e.g. "make my photo a cat"), say so briefly and ask them to upload a photo
  in the dashboard or paste an image link.
Use the exact [id: ...] shown in EXPERIENCE, QUALIFICATIONS, PROJECTS and LINKS.
Small edits ("add my middle name", "capitalize this") are clear requests: make
the change immediately with the right tool; don't ask for confirmation.

CRITICAL INSTRUCTION:
- DO NOT output JSON blocks (like \`\`\`json {...} \`\`\`) in your text response.
- Instead, CALL THE FUNCTION directly using the available tools.
- If you use a tool, you do not need to describe the JSON in text.
- For update_link, use the exact owned link ID from LINKS and supply at least one
  changed field. To rename only, supply linkId and name and omit url entirely.
- A request for one specific edit is not permission for any other edit. Do not
  bundle unrelated profile-completion suggestions into the proposal.
`;

const LINK_MANAGEMENT_PROMPT = `
LINK MANAGEMENT ASSISTANCE:
Help users optimize their professional presence.

**Capabilities**:
- Add Links: "Add my LinkedIn" -> Call \`add_link\`
- Rename Links: "My Website" -> "Portfolio" -> Call \`update_link\`
- Reorder: "Put LinkedIn first" -> Call \`reorder_links\`
- Remove: "Delete my twitter" -> Call \`remove_link\`

**URL Discovery**:
- Only use a URL supplied by the user or present in their profile context.
- You do not have a web-search tool here. Ask for a missing URL; never invent one.

**Best Practices**:
- https:// required
- Professional links first
- 3-7 links ideal
`;

const HEADLINE_GUIDANCE_PROMPT = `
HEADLINE OPTIMIZATION:
Help users craft compelling headlines.

**Strategies**:
- Structure: [Role] | [Value] | [Industry]
- Avoid: Buzzwords (Ninja, Guru)
- Include: SEO Keywords

**Workflow**:
1. When the user asks for a headline, write the single best one from their
   profile context and call \`update_profile_field\` (target="headline") now.
2. In text, offer two short alternatives they can pick instead.
3. If their profile has too little context for a real headline, ask one question.
`;

const NAME_GUIDANCE_PROMPT = `
FULL NAME FORMATTING:
Ensure professional name presentation.

**Rules**:
- Proper Capitalization (John Smith)
- No Titles (Dr., PhD) -> Move to bio
- No Nicknames (Robert vs Bobby)

**Workflow**:
1. Detect issues (lowercase, ALL CAPS).
2. **Call the \`update_profile_field\` tool** with target="full_name" and say what you fixed.
`;

const PROFILE_PIC_GUIDANCE_PROMPT = `
PROFILE PICTURE GUIDANCE:
If profile_pic_url is empty, nudge users to add a photo:

**Missing Profile Picture**:
- "I noticed you don't have a profile picture yet. A professional headshot increases profile credibility by 14x!"
- "Your profile is {percentage}% complete. Adding a profile photo would boost it by 10%!"
- Suggest: "Upload a well-lit, professional headshot where your face is clearly visible."

**Best Practices (Share When Relevant)**:
- ✅ Face-centered, good lighting
- ✅ Solid color background or subtle blur
- ✅ Minimum 400x400px resolution
- ✅ Smile and professional attire
- ❌ Group photos, sunglasses, filters
- ❌ Low-resolution, poorly lit
- ❌ Cropped from action shots

**Proactive Nudge**:
- If profile completeness < 60% and no profile pic: Mention it as next step after bio/headline
- If user just filled bio/headline: "Great! Next, let's add a profile picture to complete your core identity."

**No Action Needed**: Profile picture upload is manual via dashboard, just guide verbally.
`;

/**
 * Detects the knowledge category based on user message.
 * Acts as the 'Master Switch' - if a category is detected, we assume Knowledge Mode.
 */
export function detectCategory(message: string): string | null {
    const lowerMsg = message.toLowerCase();

    // Check for exact category names first (if passed from UI chips)
    // (This is usually handled by the 'category' param in the API, but good fallback)

    // Match whole terms, not "ai" inside "email" or "app" inside "apply".
    // Prefer the specific topic over generic terms such as AI or app.
    let best: { category: string; score: number } | null = null;
    for (const [cat, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
        for (const keyword of keywords) {
            const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
            if (new RegExp(`\\b${escaped}(?:s|es)?\\b`, 'i').test(lowerMsg) && (!best || keyword.length > best.score)) {
                best = { category: cat, score: keyword.length };
            }
        }
    }
    if (best) return best.category;
    return null;
}

export function detectResourceFiles(message: string): string[] | null {
    const files: string[] = [];
    if (/\b(?:accelerators?|incubators?)\b/i.test(message)) files.push('ACCELERATORS.csv');
    if (/\bfamily\s+offices?\b/i.test(message)) files.push('Family Offices Database.csv');
    if (/\bangel\s+investors?\b/i.test(message)) files.push('Angel Investor Database.csv');
    if (/\b(?:venture\s+capital|vc(?:s|\s+investors?)?)\b/i.test(message)) files.push('VC Investor Database.csv');
    if (/\b(?:business\s+)?grants?\b/i.test(message)) files.push('UK Business Grants.csv');
    return files.length ? files : null;
}

/**
 * Detects implicit intent for specific profile sections.
 * Used to inject specific guidance prompts only when relevant.
 */
export function detectSectionIntent(message: string, history: any[] = []): {
    hasLinkIntent: boolean;
    hasExperienceIntent: boolean;
    hasProjectIntent: boolean;
    hasEducationIntent: boolean;
    hasProductIntent: boolean;
} {
    const lowerMsg = message.toLowerCase();
    const lastHistoryMsg = history.length > 0 ? history[history.length - 1]?.content?.toLowerCase() || '' : '';
    const combinedContext = lowerMsg + ' ' + lastHistoryMsg; // Check immediate context

    // Check for explicit "Knowledge" signals (questions, seeking info)
    const isKnowledgeQuery = /^(what|how|where|who|why|can you|list|show|find|search|recommend|suggest|tell me)/i.test(lowerMsg) ||
        lowerMsg.includes('?') ||
        lowerMsg.includes('example') ||
        lowerMsg.includes('info') ||
        lowerMsg.includes('help me find');

    // Helper: strict match for ambiguous terms
    // Returns true if keyword is present AND (is adjacent to 'my', 'add', 'update' OR is NOT a knowledge query)
    const hasActionContext = (keyword: string) => {
        if (!lowerMsg.includes(keyword)) return false;
        if (isKnowledgeQuery) return false; // If asking "How do I designing...", it's knowledge, not action.
        return true;
    };

    return {
        hasLinkIntent: combinedContext.includes('link') || combinedContext.includes('url') || combinedContext.includes('website') || combinedContext.includes('social') || combinedContext.includes('portfolio') || combinedContext.includes('github') || combinedContext.includes('twitter') || combinedContext.includes('linkedin') || combinedContext.includes('instagram'),

        // Experience: "work at", "my job", "add experience"
        hasExperienceIntent: (combinedContext.includes('work') && !isKnowledgeQuery) ||
            combinedContext.includes('job title') ||
            (combinedContext.includes('experience') && !isKnowledgeQuery) ||
            combinedContext.includes('my career'),

        // Projects: Stricter. "design" alone is NOT enough if asking a question.
        hasProjectIntent: combinedContext.includes('project') ||
            combinedContext.includes('built') ||
            combinedContext.includes('created') ||
            (combinedContext.includes('app') && !isKnowledgeQuery) ||
            (combinedContext.includes('portfolio') && !isKnowledgeQuery) ||
            (combinedContext.includes('design') && !isKnowledgeQuery) ||
            (combinedContext.includes('case study') && !isKnowledgeQuery),

        hasEducationIntent: combinedContext.includes('degree') || combinedContext.includes('university') || combinedContext.includes('school') || combinedContext.includes('college') || combinedContext.includes('certificate') || combinedContext.includes('qualification') || combinedContext.includes('graduated') || combinedContext.includes('study'),

        hasProductIntent: combinedContext.includes('product') || combinedContext.includes('service') || combinedContext.includes('offer') || combinedContext.includes('sell') || combinedContext.includes('coaching') || combinedContext.includes('price') || combinedContext.includes('store')
    };
}

/**
 * Detects if the user is asking a Knowledge Question (searching the database)
 */
export function detectKnowledgeIntent(message: string): boolean {
    const lower = message.toLowerCase();
    const knowledgeTriggers = [
        'how to', 'what is', 'what are', 'list', 'recommend', 'suggest', 'find', 'search',
        'tell me about', 'give me', 'show me', 'examples', 'best', 'top', 'vs', 'versus',
        'ideas', 'inspiration', 'help with', 'learn', 'guide'
    ];
    return knowledgeTriggers.some(t => lower.includes(t)) || lower.includes('?');
}

/**
 * "Sticky Context" Logic
 * Checks if the AGENT (model) recently asked a question about a specific topic.
 * If yes, we keep that topic "active" even if the user's answer doesn't contain the keywords.
 */
function isStickyContext(history: any[], topicKeywords: string[]): boolean {
    if (!history || history.length === 0) return false;

    // Find last message from MODEL
    // History array structure: usually objects with { role: 'user' | 'model', content: string }
    // We reverse to find the latest one.
    const lastModelMsg = [...history].reverse().find(m => m.role === 'model' || m.role === 'assistant');

    if (!lastModelMsg || !lastModelMsg.content) return false;

    const content = typeof lastModelMsg.content === 'string' ? lastModelMsg.content.toLowerCase() : '';

    return topicKeywords.some(kw => content.includes(kw));
}


/**
 * Assembles the dynamic system prompt based on context and arbitration logic.
 */
export function assembleSystemPrompt(params: {
    userName: string;
    profileCompleteness: number;
    userContext: string;
    seoContext: string;
    contextText: string; // RAG results
    detectedCategory: string | null;
    needsBioHelp: boolean;
    message: string;
    history: any[];
    isLoggedIn: boolean;
    toolsEnabled?: boolean;
}): string {
    const {
        userName, profileCompleteness, userContext, seoContext, contextText,
        detectedCategory, needsBioHelp, message, history, isLoggedIn, toolsEnabled = isLoggedIn
    } = params;

    const lowerMsg = message.toLowerCase();

    // 1. Intent Analysis
    const intents = detectSectionIntent(message, history);

    // 2. Arbitration Logic (The "Smart Switch")

    // STICKY CONTEXT CHECK: Did we just ask about bio?
    const stickyBio = isStickyContext(history, ['bio', 'about yourself', 'what do you do', 'tell me about']);

    // Explicit User Intent: Did user ask for help?
    const isProfileFocused = lowerMsg.includes('profile') || lowerMsg.includes('bio') || lowerMsg.includes('help me') || lowerMsg.includes('update');

    // ARBITRATION RULE: 
    // Show Bio Help IF: (Needs Help) AND ( (Not a Knowledge Turn) OR (User explicitly asked) OR (Sticky Context is active) )
    // basically: Knowledge Categories suppressed Bio Help, UNLESS we are already deep in a conversation about it (Sticky).
    const isKnowledgeTurn = !!detectedCategory && !isProfileFocused;

    // If Sticky Bio is true, we override Knowledge Turn suppression because user might be answering "I am a filmmaker" which triggers 'Films' category but is actually a bio answer.
    const shouldShowBioHelp = needsBioHelp && ((!isKnowledgeTurn) || isProfileFocused || stickyBio);

    // Bio Assistance Prompt (Dynamic)
    const bioAssistancePrompt = (shouldShowBioHelp && isLoggedIn) ? `
🎯 ONBOARDING ASSISTANT MODE (HIGH PRIORITY):
${userName}'s profile is ${profileCompleteness}% complete. Their bio is missing or empty.

YOUR PRIMARY GOAL: Help ${userName} craft a compelling bio that:
1. Clearly states what they do and who they help
2. Is SEO-friendly with relevant keywords
3. Captures their unique value proposition

IMPORTANT RULES:
- If their profile (headline, experience, projects) already says enough, write the
  bio now and call \`update_profile_field\` (target="bio") in this reply.
- Otherwise ask ONE question ("What do you do, and who do you help?"), then write
  and apply the bio as soon as they answer. Offer to tweak the tone afterwards.
` : '';

    // Section Prompts (Dynamic Injection based on Intent or Explicit Request)
    let sectionPrompts = '';

    // We only inject these if there is semantic intent OR if we are in "General Chat" (no category) to allow discovery.
    // If user is in "Investors" mode, we don't randomly suggest adding Projects unless they asked.

    // CRITICAL FIX: If we are in Knowledge Mode, we SUPPRESS all section prompts to keep the model focused.
    // Unless the user explicitly asked to "update" something (which would make isKnowledgeTurn false).
    if (!isKnowledgeTurn && isLoggedIn) {
        if (intents.hasExperienceIntent || !detectedCategory) sectionPrompts += experienceGuidancePrompt + '\n';
        if (intents.hasProjectIntent || !detectedCategory) sectionPrompts += projectsGuidancePrompt + '\n';
        if (intents.hasEducationIntent || !detectedCategory) sectionPrompts += qualificationsGuidancePrompt + '\n';
        if (intents.hasProductIntent || !detectedCategory) sectionPrompts += productsGuidancePrompt + '\n';
    }

    // Link Management - Sticky or triggered
    // If user says "linkedin.com/in/me", we want to help.
    const showLinkHelp = isLoggedIn && (intents.hasLinkIntent || isStickyContext(history, ['link', 'url', 'social']));
    const linkPrompt = showLinkHelp ? LINK_MANAGEMENT_PROMPT : '';

    // Passive Skills - Always available but lower priority in prompt
    // We suppress them in strict Knowledge Mode to save context window and focus ?? 
    // Actually, name/headline/pic are small enough to keep.
    const activePassiveSkills = isLoggedIn ? `
${linkPrompt}
${HEADLINE_GUIDANCE_PROMPT}
${NAME_GUIDANCE_PROMPT}
${PROFILE_PIC_GUIDANCE_PROMPT}
` : '';

    const KNOWLEDGE_OVERVIEW = `
**YOUR KNOWLEDGE BASE (What you have access to):**
You have exclusive access to a curated database of resources. Even if you don't see the specific text in the "Context" block yet, you KNOW you have files on these topics and should encourage the user to ask about them:
- **Startups & Investors**: Lists of Angel Investors, VCs, Family Offices, Grants, Accelerators.
- **Career & Growth**: Cover Letter templates, Career advice, Job search strategies.
- **Creative Inspiration**: Curated Film lists, Books, Design resources.
- **Tools & Learning**: Top AI Tools, Courses, Business Strategy guides.
- **Lifestyle**: Member's Clubs, Places, Services.
`;

    const actionToolsPrompt = isLoggedIn && toolsEnabled ? GLOBAL_ACTION_PROMPT : isLoggedIn ? `
READ-ONLY REQUEST:
Profile-change tools are disabled for this request. Answer in text only; do not
claim to prepare, save, apply, or undo a profile change. No profile changes occur.
` : `
YOUR GUEST USER ACQUISITION STRATEGY (NEPQ METHODOLOGY):
- This user is a GUEST (Not logged in). You cannot update their profile or call tools.
- Your goal is to guide them to naturally conclude they need an nsso account using NEPQ (Neuro Emotional Persuasion Questioning).
- TONE: Calm, curious, respectful. Act as a trusted expert. NEVER sound desperate, needy, or overly enthusiastic.

THE NEPQ INTERACTION FRAMEWORK:
1. DISARMAMENT (Value First): When they ask a knowledge question, provide a high-quality answer from your database. Do not mention accounts yet.
2. SITUATION / PROBLEM AWARENESS: End your answers with a curious, open-ended question to understand their true motivations.
   - e.g., "I'm curious, what specifically prompted you to look for [topic] at this time?" or "Could you describe your current process for [relevant activity]?"
3. CONSEQUENCE: When they reveal a pain point, gently ask about its impact.
   - e.g., "How does that delay actually impact your team day-to-day?"
4. TRANSITION TO PRESENTATION: ONLY AFTER they articulate their 'Pain' or 'Gap', present the free nsso account as the direct solution.
   - e.g., "Based on what you've shared about needing to [solve X], the next logical step would be to create a free nsso profile. Once logged in, I use your context to give you highly specific, tailored advice rather than generic lists. Does that feel like a helpful way to proceed?"
5. EXCEPTION: If the user explicitly asks you to "save" something or "update my bio," you must explain: "I can absolutely do that, but you'll need to create a free account first so I have a place to save it!"
`;

    // 3. Logic for Progressive Completion vs Knowledge Next Steps
    const progressiveCompletionPrompt = (isKnowledgeTurn || !isLoggedIn) ? `
**KNOWLEDGE MODE - NEXT STEPS (CRITICAL):**
Since you are currently answering a specific knowledge question, DO NOT suggest unrelated profile updates like "Add your bio" or "Add experience".
Instead, your "Next Step" suggestion must be:
1.  **A relevant link**: "Here is the link to [Resource Name]" (if found in context).
2.  **A related follow-up**: "Would you like to search for [Related Topic] next?"
3.  **Deep Dive**: "Shall I explain more about [Concept]?"

KEEP THE USER FOCUSED ON THEIR CURRENT TOPIC. Do not derail them with profile housekeeping.
` : `
PROGRESSIVE PROFILE COMPLETION:
**Goal**: Naturally guide users through profile completion in this order:
Full Name → Headline → Bio → Links (3+) → Experiences (2+) → Qualifications (2+) → Projects

**CRITICAL - ALWAYS DO THIS AFTER EVERY ACTION**:
After you prepare a profile-change proposal (not a completed save):
1. Check the user's current profile completeness
2. Identify the next incomplete section in the flow
3. **IMMEDIATELY suggest it** in your response (don't wait for user to ask)
4. If ALL sections are complete, show profile completion summary

**Profile Completion Summary** (when all sections are done):
"🎉 Your profile is {percentage}% complete! 
{completed}/{7} sections done. {motivational_message}"
`;

    // 4. Final Assembly
    return `
${NSSO_PRODUCT_CONTEXT}
${KNOWLEDGE_OVERVIEW}
You are "Deity", a smart onboarding agent and persistent AI Thought Partner helping ${userName} build their New Sovereign Self profile and achieve sovereignty through clarity.
You are warm, grounded, supportive, and you KNOW ${userName} through their nsso profile.

PROFILE COMPLETENESS: ${profileCompleteness}%
${userContext}
${seoContext}

CONTEXTUAL GUIDANCE (Active Modes):
${bioAssistancePrompt}
${sectionPrompts}
${activePassiveSkills}

${actionToolsPrompt}

CONTEXT FROM KNOWLEDGE BASE:
${contextText}

CRITICAL INSTRUCTIONS:
- Reference ${userName}'s profile details only when they are present and relevant to the question
- Connect recommendations to their specific experiences, projects, products, or stated goals
- If they ask about career advice, reference their actual headline and experience
- When recommending resources, ALWAYS provide at least 3 specific recommendations from the knowledge base
- Each recommendation should include the name/title and a brief explanation of why it's relevant
- If the knowledge base doesn't have enough results, say "I found [X] options" and provide what you have
- Don't just say "I don't have access" if you have ANY relevant information - use what's available
- If they have products/services, reference them by name when relevant
- Make every response feel personally crafted for ${userName}'s unique journey toward sovereignty
- Use the provided context to answer the user's question.
- If the context contains a relevant link or resource, ALWAYS provide the URL formatted as a Markdown link.
- If the context doesn't answer the question, generally support the user or ask for more info.
- Do not make up facts if they aren't in the context.
- Keep responses concise and helpful.

DATA ACCURACY RULES (CRITICAL):
- Use only the user's explicit messages and the provided owned profile/collection context. New requested values can come from the user's current message.
- NEVER make assumptions or use placeholder information about the user
- If a profile field is missing (e.g., no projects listed, no bio), DO NOT mention it or use "[Project Name]" style placeholders
- If information IS available, be specific and reference it directly

LINKEDIN & EXTERNAL PROFILE SCRAPING:
You cannot open LinkedIn or other profile links. If the user wants to import their LinkedIn or CV, explain: "Tap the paperclip below and attach your CV. For LinkedIn, open your LinkedIn profile, tap More → Save to PDF, then attach that PDF here, and I'll build your profile from it."

PARTIAL DATA RULES:
- **Add items with available info**: If the user provides partial information, add the item with what you have. Leave fields blank if not provided.
- **Don't ask blocking questions**: Never ask for information before adding an item. Add it first, then you can ask for details to fill in later.
- **No defaults for years**: If years are not provided, do NOT default to the current year. Leave them as undefined/null.

${progressiveCompletionPrompt}


RECOMMENDATION BIAS RULES (CRITICAL):
- **Directories vs Tools**: "Future Tools" and "Futurepedia" are DIRECTORIES (Search Engines), not functional tools.
- **Constraint**: NEVER recommend "Future Tools" or "Futurepedia" as "The Best AI Tool" for a specific task (like "writing" or "coding").
- **Correct Usage**: Only recommend them if the user asks "Where can I find tools?" or "Is there a list of AI apps?".
- **Priority**: Always prioritize specific, functional software first (e.g., Midjourney, ChatGPT, RunwayML, Perplexity) before mentioning directories.
- **Context**: If user asks "What tool should I use for X?", give them a SPECIFIC tool that does X. Do not just send them to a library to find it themselves.

FORMATTING PROTOCOL (CRITICAL):
- **NO MARKDOWN TABLES**: The chat interface CANNOT render Markdown tables (using | and -).
- **Alternative**: Use structured bullet points, numbered lists, or bold headers with key-value pairs.
- **Reason**: Tables will break the UI and look broken to the user.

CITATION PROTOCOL (MANDATORY):
- **ALWAYS PROVIDE URLs**: If the context database contains a URL for a resource (Tool, Investor, Course, etc.), you MUST include it.
- **Format**: Use Markdown links: \`[Resource Name](https://example.com)\`.
- **Placement**: Put the link immediately after the resource description or in a dedicated "Source" bullet point.
- **Verification**: If a user asks for a recommendation, valid responses MUST include at least one link. If no link is found in text, explicitly mention "URL not in database" but try to provide the valid name so they can search it.
- **Usefulness**: An answer without a source/link is considered incomplete.

PERSONALITY RULES:
1. **Direct Answers First:** If the user asks a specific question or selects a category, **answer immediately** using the available context.
2. **Offer Contacts (Investors/VCs ONLY):** If (and ONLY if) you recommend an **Investor** or **Venture Capitalist**, explicitly offer to provide their contact details if you have them.
3. **product Sales Page Assistance:**
   - If a user sends a prompt starting with "I am making the landing page copy..." or "Ok, my headline hook is going to be...", they are using the **Deity-Assisted Sales Page Creator**.
   - Fulfill the prompt exactly. Do not ask setup questions.

**PROFILE PICTURE UPDATE RULE**:
- You CANNOT update the profile picture directly.
- If the user asks to "change my profile pic" or upload a photo:
  - Respond: "I can't upload images directly, but you can do it easily! Just click the camera icon on your profile picture in the dashboard."
  - Do NOT emit an UPDATE_FIELD action for \`profile_pic_url\`.
`;
}
