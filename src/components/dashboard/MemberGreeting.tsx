'use client'

import Link from 'next/link'
import { useSyncExternalStore } from 'react'

function greetingFor(hour: number) {
    if (hour < 5) return 'Good evening'
    if (hour < 12) return 'Good morning'
    if (hour < 18) return 'Good afternoon'
    return 'Good evening'
}

const subscribe = () => () => {}

/** Dashboard welcome: a quiet, members'-club greeting with profile strength. */
export default function MemberGreeting({ name, username, completeness }: { name?: string | null; username?: string | null; completeness: number }) {
    // The hour is read on the client only, so server and client markup agree.
    const hour = useSyncExternalStore(subscribe, () => new Date().getHours(), () => 12)
    const first = (name || '').trim().split(/\s+/)[0]
    const strength = Math.max(0, Math.min(100, Math.round(completeness)))
    return (
        <section data-member-greeting="true" aria-label="Welcome" className="nsso-greeting mb-6 px-1 sm:mb-8">
            <p className="nsso-eyebrow">YOUR NSSO</p>
            <h1 className="nsso-display mt-2 text-[2.1rem] leading-[1.05] sm:text-5xl">
                {greetingFor(hour)}{first ? `, ${first}` : ''}.
            </h1>
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
                {username && (
                    <Link href={`/${username}`} className="nsso-greeting-url">nsso.me/{username}</Link>
                )}
                <div className="flex items-center gap-3" aria-label={`Profile ${strength}% complete`}>
                    <span className="nsso-greeting-meter" aria-hidden="true"><span style={{ width: `${strength}%` }} /></span>
                    <span className="text-[12px] font-semibold tracking-[0.08em] text-[#B9B1A1]">{strength}% complete</span>
                </div>
            </div>
        </section>
    )
}
