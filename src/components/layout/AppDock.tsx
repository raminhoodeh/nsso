'use client'

import Link from 'next/link'
import { Suspense, type ReactNode } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { Home, Search, UserRound, UsersRound } from 'lucide-react'
import { useUser } from '@/components/providers/UserProvider'
import { cn } from '@/lib/utils'
import { routeShowsAppDock, routeUsesDashboardSidebar } from '@/lib/tahoe-glass/route-boundaries'
import { activeDockItem } from '@/lib/app-dock'


function DockLink({ href, label, active, children }: { href: string; label: string; active: boolean; children: ReactNode }) {
    return <Link href={href} prefetch={false} aria-label={label} aria-current={active ? 'page' : undefined} data-active={active || undefined} className="nsso-app-dock-item">
        {children}
        <span className="nsso-app-dock-label">{label}</span>
    </Link>
}

function AppDockContent() {
    const { user, loading } = useUser()
    const pathname = usePathname()
    const searchParams = useSearchParams()

    if (loading || !user || !routeShowsAppDock(pathname)) return null

    const username = user.username || null
    const active = activeDockItem(pathname, searchParams.get('view'), searchParams.get('discover'), username)
    const meHref = username ? `/${username}` : '/dashboard?view=profile'
    const iconClass = 'h-[21px] w-[21px]'

    return <nav
        data-app-dock="true"
        aria-label="App"
        className={cn('nsso-app-dock', routeUsesDashboardSidebar(pathname) && 'lg:hidden')}
    >
        <DockLink href="/?view=home" label="Home" active={active === 'home'}><Home aria-hidden="true" className={iconClass} /></DockLink>
        <DockLink href="/dashboard?view=my-nsso&discover=1" label="Discover" active={active === 'discover'}><Search aria-hidden="true" className={iconClass} /></DockLink>
        <button
            type="button"
            aria-label="Ask Deity"
            data-active={active === 'deity' || undefined}
            className="nsso-app-dock-item nsso-app-dock-deity"
            onClick={() => { if (pathname !== '/deity') window.dispatchEvent(new CustomEvent('open-deity-chat')) }}
        >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/nsso-agent-avatar.png" alt="" className="h-8 w-8 rounded-full object-cover" />
            <span className="nsso-app-dock-label">Deity</span>
        </button>
        <DockLink href="/dashboard?view=my-nsso" label="My nsso" active={active === 'my-nsso'}><UsersRound aria-hidden="true" className={iconClass} /></DockLink>
        <DockLink href={meHref} label="Me" active={active === 'me'}><UserRound aria-hidden="true" className={iconClass} /></DockLink>
    </nav>
}

/** One signed-in navigation on every page: Home, Discover, Deity, My nsso and your own profile. */
export default function AppDock() {
    return <Suspense fallback={null}><AppDockContent /></Suspense>
}
