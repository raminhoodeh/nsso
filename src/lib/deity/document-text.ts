/** Reads a CV or LinkedIn "Save to PDF" export as plain text for Deity. */
export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024
export const MAX_DOCUMENT_CHARS = 24_000

export type DocumentKind = 'pdf' | 'docx' | 'text'

export class DocumentReadError extends Error {
    readonly status: number
    constructor(message: string, status = 400) { super(message); this.status = status }
}

export function documentKind(name: string, type: string, head: Uint8Array): DocumentKind | null {
    const lower = name.toLowerCase()
    const isPdf = head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46 // %PDF
    const isZip = head[0] === 0x50 && head[1] === 0x4b // PK (docx container)
    if (isPdf) return 'pdf'
    if (isZip && (lower.endsWith('.docx') || type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')) return 'docx'
    if ((lower.endsWith('.txt') || lower.endsWith('.md') || type.startsWith('text/')) && !head.slice(0, 512).includes(0)) return 'text'
    return null
}

/** Collapse layout whitespace and control characters, then bound the length. */
export function cleanDocumentText(raw: string): { text: string; truncated: boolean } {
    const text = raw
        .replace(/\r\n?/g, '\n')
        .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ')
        .replace(/[ \t ]+/g, ' ')
        .replace(/ *\n */g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
    return text.length > MAX_DOCUMENT_CHARS
        ? { text: text.slice(0, MAX_DOCUMENT_CHARS), truncated: true }
        : { text, truncated: false }
}

export async function extractDocumentText(name: string, type: string, bytes: Uint8Array): Promise<{ text: string; truncated: boolean; kind: DocumentKind }> {
    if (bytes.byteLength === 0) throw new DocumentReadError('That file is empty.')
    if (bytes.byteLength > MAX_DOCUMENT_BYTES) throw new DocumentReadError('That file is over 5 MB. Try a smaller PDF.', 413)
    const kind = documentKind(name, type, bytes.subarray(0, 512))
    if (!kind) throw new DocumentReadError('Upload a PDF, Word (.docx) or text file.', 415)
    let raw: string
    try {
        if (kind === 'pdf') {
            const { extractText, getDocumentProxy } = await import('unpdf')
            const pdf = await getDocumentProxy(new Uint8Array(bytes))
            if (pdf.numPages > 30) throw new DocumentReadError('That PDF has more than 30 pages. Upload just your CV.')
            raw = (await extractText(pdf, { mergePages: true })).text
        } else if (kind === 'docx') {
            const mammoth = await import('mammoth')
            raw = (await mammoth.extractRawText({ buffer: Buffer.from(bytes) })).value
        } else raw = new TextDecoder('utf-8', { fatal: false }).decode(bytes)
    } catch (error) {
        if (error instanceof DocumentReadError) throw error
        throw new DocumentReadError('That file could not be read. If it is a PDF, try saving it again or upload a Word file.', 422)
    }
    const cleaned = cleanDocumentText(raw)
    if (cleaned.text.length < 40) throw new DocumentReadError('No text was found in that file. A scanned image of a CV can\'t be read yet; upload the original PDF or Word file.', 422)
    return { ...cleaned, kind }
}
