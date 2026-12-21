/** Which app dock item matches the page you are on. */
export type DockKey = 'home' | 'discover' | 'deity' | 'my-nsso' | 'me'

export function activeDockItem(pathname: string, view: string | null, discover: string | null, username?: string | null): DockKey | null {
    const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
    if (path === '/') return 'home'
    if (path === '/deity') return 'deity'
    if (path === '/dashboard' && view === 'my-nsso') return discover === '1' ? 'discover' : 'my-nsso'
    if (username && path.toLowerCase() === `/${username.toLowerCase()}`) return 'me'
    return null
}
