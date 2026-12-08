import { withRuntimeGuard } from '@/lib/server/runtime-route'
import { isTransientAuthError } from '@/lib/auth-errors'
import { createClient } from '@/lib/supabase/server'

const headers = { 'Cache-Control': 'private, no-store', Vary: 'Cookie' }
const relations = new Set(['connected', 'requested', 'incoming', 'none'])

/** Signed-in search of members who appear in nsso search, by name, username, job title or company. */
async function handleGET(request: Request) {
    try {
        const raw = new URL(request.url).searchParams.get('q') ?? ''
        const query = raw.trim().replace(/^@/, '')
        if (query.length < 2 || query.length > 100) return Response.json({ error: 'Type at least two characters to search.' }, { status: 400, headers })
        const client = await createClient()
        const { data: { user }, error: authError } = await client.auth.getUser()
        if (isTransientAuthError(authError)) return Response.json({ error: 'Search is temporarily unavailable. Please retry.' }, { status: 503, headers })
        if (authError || !user) return Response.json({ error: 'Please sign in to search nsso.' }, { status: 401, headers })
        const { data, error } = await client.rpc('search_nsso_people', { p_query: query, p_limit: 20 })
        if (error) return Response.json({ error: 'Search is temporarily unavailable. Please retry.' }, { status: error.code === '22023' ? 400 : 503, headers })
        const people = (Array.isArray(data) ? data : []).filter(row => row && typeof row.username === 'string' && relations.has(row.relation)).map(row => ({
            userId: row.user_id as string, username: row.username as string, fullName: (row.full_name as string | null) || row.username,
            headline: (row.headline as string | null) || '', profilePicUrl: (row.profile_pic_url as string | null) || null, relation: row.relation as string,
        }))
        return Response.json({ people }, { headers })
    } catch {
        return Response.json({ error: 'Search is temporarily unavailable. Please retry.' }, { status: 503, headers })
    }
}

export const GET = withRuntimeGuard(handleGET)
