import { withRuntimeGuard } from '@/lib/server/runtime-route'
import { isTransientAuthError } from '@/lib/auth-errors'
import { createClient } from '@/lib/supabase/server'
import { assertSameOrigin, permissionErrorResponse } from '@/lib/server/permissions'
import { readBoundedBody, requestBodyErrorResponse } from '@/lib/server/bounded-request'
import { guardActorUpload } from '@/lib/server/runtime-guard'
import { DocumentReadError, MAX_DOCUMENT_BYTES, extractDocumentText } from '@/lib/deity/document-text'

export const runtime = 'nodejs'
export const maxDuration = 30
const respond = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })

/** Turns an uploaded CV into text for Deity. The file itself is never stored. */
async function handlePOST(request: Request) {
    try {
        assertSameOrigin(request)
        const session = await createClient()
        const { data: { user }, error: authError } = await session.auth.getUser()
        if (isTransientAuthError(authError)) return respond({ error: 'Uploads are temporarily unavailable. Please retry.' }, 503)
        if (authError || !user) return respond({ error: 'Please sign in to import your CV.' }, 401)
        if (request.headers.get('x-nsso-account') !== user.id) return respond({ error: 'Your account changed. Reopen Deity and try again.', code: 'ACCOUNT_CHANGED' }, 409)
        const quotaDenied = await guardActorUpload(user.id)
        if (quotaDenied) return quotaDenied
        const contentType = request.headers.get('content-type') || ''
        if (!contentType.toLowerCase().startsWith('multipart/form-data;')) return respond({ error: 'Send the file using the upload button.' }, 415)
        const bytes = await readBoundedBody(request, MAX_DOCUMENT_BYTES + 32768)
        let form: FormData
        try { form = await new Response(new Uint8Array(bytes).buffer, { headers: { 'Content-Type': contentType } }).formData() }
        catch { return respond({ error: 'The upload could not be read.' }, 400) }
        const file = form.get('file')
        if ([...form.keys()].some(key => key !== 'file') || form.getAll('file').length !== 1 || !(file instanceof File)) return respond({ error: 'Send one file.' }, 400)
        const result = await extractDocumentText(file.name, file.type, new Uint8Array(await file.arrayBuffer()))
        return respond({ name: file.name.slice(0, 200), text: result.text, truncated: result.truncated, kind: result.kind })
    } catch (error) {
        if (error instanceof DocumentReadError) return respond({ error: error.message }, error.status)
        return permissionErrorResponse(error) || requestBodyErrorResponse(error) || respond({ error: 'That file could not be read. Please try again.' }, 503)
    }
}

export const POST = withRuntimeGuard(handlePOST)
