import { withRuntimeGuard } from '@/lib/server/runtime-route'
import { isTransientAuthError } from '@/lib/auth-errors'
import { createClient } from '@/lib/supabase/server'
import { assertSameOrigin, permissionErrorResponse } from '@/lib/server/permissions'
import { readBoundedJson, requestBodyErrorResponse } from '@/lib/server/bounded-request'

const headers = { 'Cache-Control': 'private, no-store', Vary: 'Cookie' }
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const actions = ['send', 'accept', 'decline', 'withdraw', 'visibility'] as const

async function signedIn() {
    const client = await createClient()
    const { data: { user }, error } = await client.auth.getUser()
    if (isTransientAuthError(error)) return { response: Response.json({ error: 'Account verification is temporarily unavailable. Please retry.' }, { status: 503, headers }) }
    if (error || !user) return { response: Response.json({ error: 'Please sign in.' }, { status: 401, headers }) }
    return { client, user }
}

/** Requests waiting for you, and whether you appear in nsso search. */
async function handleGET() {
    try {
        const session = await signedIn()
        if (!session.client) return session.response
        const { data, error } = await session.client.rpc('my_nsso_inbox')
        if (error || !data || !Array.isArray(data.incoming)) return Response.json({ error: 'Your requests could not be loaded. Please retry.' }, { status: 503, headers })
        return Response.json({ discoverable: data.discoverable !== false, incoming: data.incoming }, { headers })
    } catch {
        return Response.json({ error: 'Your requests could not be loaded. Please retry.' }, { status: 503, headers })
    }
}

/** send | accept | decline | withdraw a connection request, or set search visibility. */
async function handlePOST(request: Request) {
    try {
        assertSameOrigin(request)
        const session = await signedIn()
        if (!session.client) return session.response
        const body = await readBoundedJson(request, 1024)
        const action = body.action
        if (!(actions as readonly unknown[]).includes(action)) return Response.json({ error: 'Choose a valid action.' }, { status: 400, headers })
        if (action === 'visibility') {
            if (typeof body.discoverable !== 'boolean') return Response.json({ error: 'Choose whether people can find you.' }, { status: 400, headers })
            const { data, error } = await session.client.rpc('set_nsso_discoverable', { p_discoverable: body.discoverable })
            if (error || typeof data?.discoverable !== 'boolean') return Response.json({ error: 'Your setting could not be saved. Please retry.' }, { status: 503, headers })
            return Response.json({ discoverable: data.discoverable }, { headers })
        }
        if (typeof body.userId !== 'string' || !uuid.test(body.userId) || body.userId === session.user.id) return Response.json({ error: 'Choose a valid person.' }, { status: 400, headers })
        const { data, error } = action === 'send'
            ? await session.client.rpc('request_my_nsso', { p_to_user_id: body.userId })
            : await session.client.rpc('respond_my_nsso', { p_user_id: body.userId, p_action: action })
        if (error) {
            if (error.code === 'P0002') return Response.json({ error: action === 'send' ? 'This profile is unavailable.' : 'This request is no longer waiting.' }, { status: 404, headers })
            if (error.code === '54000') return Response.json({ error: 'You have sent a lot of requests today. Please try again tomorrow.' }, { status: 429, headers })
            if (error.code === '22023') return Response.json({ error: 'Choose a valid person.' }, { status: 400, headers })
            return Response.json({ error: 'That could not be saved. Please retry.' }, { status: 503, headers })
        }
        if (!data || !['connected', 'requested', 'none'].includes(data.status)) return Response.json({ error: 'That could not be confirmed. Please check My nsso before retrying.' }, { status: 503, headers })
        return Response.json({ status: data.status }, { headers })
    } catch (error) {
        return permissionErrorResponse(error) ?? requestBodyErrorResponse(error)
            ?? Response.json({ error: 'That could not be saved. Please retry.' }, { status: 503, headers })
    }
}

export const GET = withRuntimeGuard(handleGET)
export const POST = withRuntimeGuard(handlePOST)
