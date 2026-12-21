/**
 * nsso Private: the invite-only premium membership.
 *
 * Membership is granted by the team, not bought in the app yet, so it is read
 * from the NSSO_PRIVATE_MEMBERS environment variable:
 *
 *   NSSO_PRIVATE_MEMBERS="ramin:1,alexandra:7"
 *
 * Each entry is a username and an optional member number. The first 50 numbers
 * are the Founding cohort. Outside production, `?look=private` previews the
 * look on any profile so the design can be reviewed on real data.
 */

export type PrivateMembership = {
    memberNumber: number | null
    tierLabel: string
    preview: boolean
}

const FOUNDING_SEATS = 50

export function parsePrivateMembers(raw: string | undefined | null): Map<string, number | null> {
    const members = new Map<string, number | null>()
    for (const entry of (raw ?? '').split(',')) {
        const [name, number] = entry.trim().split(':')
        const username = name?.trim().toLowerCase()
        if (!username) continue
        const parsed = Number.parseInt(number ?? '', 10)
        members.set(username, Number.isInteger(parsed) && parsed > 0 ? parsed : null)
    }
    return members
}

export function formatMemberNumber(memberNumber: number): string {
    return `No. ${String(memberNumber).padStart(3, '0')}`
}

export function getPrivateMembership(
    username: string,
    options: { look?: string | string[] | null; env?: Record<string, string | undefined> } = {},
): PrivateMembership | null {
    const env = options.env ?? (typeof process === 'undefined' ? {} : process.env)
    const members = parsePrivateMembers(env.NSSO_PRIVATE_MEMBERS)
    const key = username.trim().toLowerCase()

    if (members.has(key)) {
        const memberNumber = members.get(key) ?? null
        const founding = memberNumber !== null && memberNumber <= FOUNDING_SEATS
        return { memberNumber, tierLabel: founding ? 'Founding member' : 'Member', preview: false }
    }

    const look = Array.isArray(options.look) ? options.look[0] : options.look
    const previewAllowed = env.VERCEL_ENV !== 'production'
    if (look === 'private' && previewAllowed) {
        return { memberNumber: null, tierLabel: 'Preview', preview: true }
    }

    return null
}
