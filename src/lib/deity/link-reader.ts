import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

// Lets Deity read a public web page the member pasted (for example their own
// website) so it can write a bio or fill a section from it. Only public
// http(s) sites on standard ports are fetched; private, loopback and other
// internal addresses are refused before every request, including redirects.

const MAX_BYTES = 512_000;
const MAX_TEXT = 6_000;
const MAX_REDIRECTS = 3;
const TIMEOUT_MS = 4_000;

const URL_PATTERN = /\bhttps?:\/\/[^\s<>"'()]+/i;
const BARE_DOMAIN = /\b((?:www\.)?[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*\.[a-z]{2,24})(\/[^\s<>"'()]*)?/i;
const NOT_SITES = /\.(?:png|jpe?g|gif|pdf|docx?|zip|mp4|mov)$/i;

/** First web address in the text, as an https URL, or null. Emails are ignored. */
export function findLink(text: string): URL | null {
    const withScheme = text.match(URL_PATTERN)?.[0];
    const candidate = withScheme ?? (() => {
        for (const match of text.matchAll(new RegExp(BARE_DOMAIN, 'gi'))) {
            const before = text[(match.index ?? 0) - 1];
            if (before === '@' || before === '.') continue;
            return 'https://' + match[0];
        }
        return null;
    })();
    if (!candidate) return null;
    try {
        const url = new URL(candidate.replace(/[.,;:!?]+$/, ''));
        return acceptableUrl(url) ? url : null;
    } catch {
        return null;
    }
}

function acceptableUrl(url: URL) {
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return false;
    if (url.username || url.password || url.port) return false;
    const host = url.hostname.toLowerCase();
    if (!host.includes('.') || isIP(host.replace(/^\[|\]$/g, ''))) return false;
    if (/(?:^|\.)(?:localhost|local|internal|lan|home|corp|test|example|invalid|onion)$/.test(host)) return false;
    return !NOT_SITES.test(url.pathname);
}

/** True for addresses that are not on the public internet. */
export function isPrivateAddress(address: string): boolean {
    const v4 = address.startsWith('::ffff:') ? address.slice(7) : address;
    if (isIP(v4) === 4) {
        const [a, b] = v4.split('.').map(Number);
        return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127)
            || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)
            || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19));
    }
    const v6 = address.toLowerCase();
    return v6 === '::' || v6 === '::1' || v6.startsWith('fc') || v6.startsWith('fd') || v6.startsWith('fe8')
        || v6.startsWith('fe9') || v6.startsWith('fea') || v6.startsWith('feb') || v6.startsWith('ff') || v6.startsWith('64:ff9b');
}

async function resolvesPublicly(host: string) {
    const records = await lookup(host, { all: true, verbatim: true });
    return records.length > 0 && records.every(record => !isPrivateAddress(record.address));
}

function decodeEntities(text: string) {
    return text.replace(/&(#x?[0-9a-f]+|amp|lt|gt|quot|apos|nbsp);/gi, (whole, code: string) => {
        const lower = code.toLowerCase();
        if (lower === 'amp') return '&'; if (lower === 'lt') return '<'; if (lower === 'gt') return '>';
        if (lower === 'quot') return '"'; if (lower === 'apos') return "'"; if (lower === 'nbsp') return ' ';
        const value = lower.startsWith('#x') ? parseInt(lower.slice(2), 16) : parseInt(lower.slice(1), 10);
        return Number.isFinite(value) && value > 31 && value < 0x110000 ? String.fromCodePoint(value) : ' ';
    });
}

/** Title, description and readable text of an HTML page. */
export function pageText(html: string): { title: string; description: string; text: string } {
    const title = decodeEntities(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '').replace(/\s+/g, ' ').trim();
    const meta = html.match(/<meta[^>]+(?:name|property)=["'](?:og:)?description["'][^>]*>/i)?.[0] ?? '';
    const description = decodeEntities(meta.match(/content=["']([^"']*)["']/i)?.[1] ?? '').trim();
    const text = decodeEntities(html
        .replace(/<(script|style|noscript|svg|template|iframe)[\s\S]*?<\/\1>/gi, ' ')
        .replace(/<!--[\s\S]*?-->/g, ' ')
        .replace(/<(?:br|\/p|\/div|\/li|\/h[1-6]|\/section|\/article)[^>]*>/gi, '\n')
        .replace(/<[^>]+>/g, ' '))
        .replace(/[ \t\f\v\r]+/g, ' ').replace(/\n\s*/g, '\n').replace(/\n{2,}/g, '\n').trim();
    return { title: title.slice(0, 200), description: description.slice(0, 500), text: text.slice(0, MAX_TEXT) };
}

async function readBounded(response: Response) {
    const reader = response.body?.getReader();
    if (!reader) return '';
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (total < MAX_BYTES) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value); total += value.byteLength;
    }
    await reader.cancel().catch(() => undefined);
    const bytes = new Uint8Array(Math.min(total, MAX_BYTES));
    let offset = 0;
    for (const chunk of chunks) {
        const take = Math.min(chunk.byteLength, bytes.byteLength - offset);
        bytes.set(chunk.subarray(0, take), offset); offset += take;
        if (offset >= bytes.byteLength) break;
    }
    return new TextDecoder().decode(bytes);
}

export type ReadPage = { url: string; title: string; description: string; text: string };

/** Fetches a public page and returns its readable text, or null if it cannot. */
export async function readPublicPage(start: URL, transport: typeof fetch = fetch, resolve = resolvesPublicly): Promise<ReadPage | null> {
    const signal = AbortSignal.timeout(TIMEOUT_MS);
    let current = start;
    try {
        for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
            if (!acceptableUrl(current) || !(await resolve(current.hostname))) return null;
            const response = await transport(current, {
                redirect: 'manual', signal, cache: 'no-store',
                headers: { accept: 'text/html,text/plain;q=0.8', 'user-agent': 'nssoBot/1.0 (+https://www.nsso.me)' },
            });
            if (response.status >= 300 && response.status < 400) {
                const next = response.headers.get('location');
                await response.body?.cancel().catch(() => undefined);
                if (!next) return null;
                current = new URL(next, current);
                continue;
            }
            const type = response.headers.get('content-type') ?? '';
            if (!response.ok || !/text\/html|text\/plain|application\/xhtml/i.test(type)) {
                await response.body?.cancel().catch(() => undefined);
                return null;
            }
            const body = await readBounded(response);
            const page = /html/i.test(type) ? pageText(body) : { title: '', description: '', text: body.slice(0, MAX_TEXT).trim() };
            if (!page.text && !page.description) return null;
            return { url: current.href, ...page };
        }
    } catch {
        return null;
    }
    return null;
}
