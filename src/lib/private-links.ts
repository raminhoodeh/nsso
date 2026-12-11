import { safeContactUrl, safeWebUrl } from '@/lib/urls'

/**
 * Sorts a profile's links and contacts for the compact nsso Private layout:
 * well-known services become an icon row, links that point at one of the
 * member's projects are folded into that project's card, and the rest stay
 * as a short list.
 */

export type QuickIconKind =
    | 'email' | 'whatsapp' | 'phone' | 'telegram'
    | 'instagram' | 'tiktok' | 'x' | 'linkedin' | 'youtube' | 'github'
    | 'facebook' | 'calendly' | 'threads' | 'spotify'

export type QuickIcon = { kind: QuickIconKind; label: string; href: string; external: boolean }
export type PlainLink = { id: string; name: string; href: string; host: string }

type LinkInput = { id: string | number; link_name?: string | null; link_url?: string | null }
type ContactInput = { id: string | number; method?: string | null; custom_method_name?: string | null; value?: string | null }
type ProjectInput = { project_name?: string | null; project_url?: string | null }

const SERVICES: Array<{ kind: QuickIconKind; label: string; hosts: string[] }> = [
    { kind: 'instagram', label: 'Instagram', hosts: ['instagram.com', 'instagr.am'] },
    { kind: 'tiktok', label: 'TikTok', hosts: ['tiktok.com'] },
    { kind: 'x', label: 'X', hosts: ['x.com', 'twitter.com'] },
    { kind: 'linkedin', label: 'LinkedIn', hosts: ['linkedin.com', 'lnkd.in'] },
    { kind: 'youtube', label: 'YouTube', hosts: ['youtube.com', 'youtu.be'] },
    { kind: 'github', label: 'GitHub', hosts: ['github.com'] },
    { kind: 'facebook', label: 'Facebook', hosts: ['facebook.com', 'fb.com'] },
    { kind: 'calendly', label: 'Calendly', hosts: ['calendly.com', 'cal.com'] },
    { kind: 'threads', label: 'Threads', hosts: ['threads.net', 'threads.com'] },
    { kind: 'spotify', label: 'Spotify', hosts: ['spotify.com'] },
]

const CONTACTS: Partial<Record<string, { kind: QuickIconKind; label: string }>> = {
    email: { kind: 'email', label: 'Email' },
    whatsapp: { kind: 'whatsapp', label: 'WhatsApp' },
    phone: { kind: 'phone', label: 'Call' },
    telegram: { kind: 'telegram', label: 'Telegram' },
}

function hostOf(url: string): string {
    return new URL(url).hostname.toLowerCase().replace(/^(www\.|m\.)/, '')
}

function matchesHost(host: string, candidates: string[]): boolean {
    return candidates.some(candidate => host === candidate || host.endsWith(`.${candidate}`))
}

function comparable(url: string): string {
    const parsed = new URL(url)
    return `${hostOf(url)}${parsed.pathname.replace(/\/+$/, '')}`.toLowerCase()
}

export function simpleName(value: string | null | undefined): string {
    return (value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')
}

export function sortPrivateLinks(links: LinkInput[], contacts: ContactInput[], projects: ProjectInput[]) {
    const icons: QuickIcon[] = []
    const plain: PlainLink[] = []
    const projectNames = new Set(projects.map(project => simpleName(project.project_name)).filter(Boolean))
    /** Project name (simplified) -> link URL, for projects that have no URL of their own. */
    const projectLinks: Record<string, string> = {}
    const projectUrls = new Set(projects.flatMap(project => {
        const url = safeWebUrl(project.project_url)
        return url ? [comparable(url)] : []
    }))

    for (const contact of contacts) {
        const known = CONTACTS[(contact.method ?? '').toLowerCase()]
        const href = safeContactUrl(contact.method, contact.value)
        if (known && href) icons.push({ ...known, href, external: href.startsWith('https:') })
    }

    const seenServices = new Set<QuickIconKind>()
    for (const link of links) {
        const href = safeWebUrl(link.link_url)
        if (!href) continue
        const host = hostOf(href)
        const service = SERVICES.find(candidate => matchesHost(host, candidate.hosts))
        if (service && !seenServices.has(service.kind)) {
            seenServices.add(service.kind)
            icons.push({ kind: service.kind, label: service.label, href, external: true })
            continue
        }
        if (projectUrls.has(comparable(href))) continue
        const nameKey = simpleName(link.link_name)
        if (nameKey && projectNames.has(nameKey)) {
            projectLinks[nameKey] ??= href
            continue
        }
        plain.push({ id: String(link.id), name: link.link_name?.trim() || host, href, host })
    }

    return { icons, plain, projectLinks }
}
