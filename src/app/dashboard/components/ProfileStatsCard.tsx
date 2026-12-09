'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

type Stats = { days: number; views: number; clicks: number; previous_views: number; previous_clicks: number }

const change = (now: number, before: number) =>
    before === 0 ? (now > 0 ? 'new this week' : '') : `${now >= before ? '+' : ''}${Math.round(((now - before) / before) * 100)}% vs last week`

/** "Your profile this week": the reason to come back to the dashboard. */
export default function ProfileStatsCard({ username }: { username?: string }) {
    const [stats, setStats] = useState<Stats | null>(null)

    useEffect(() => {
        let alive = true
        void createClient().rpc('get_my_profile_stats', { p_days: 7 }).then(({ data, error }) => {
            if (alive && !error && data && typeof data === 'object') setStats(data as Stats)
        }, () => undefined)
        return () => { alive = false }
    }, [])

    if (!stats) return null
    const quiet = stats.views === 0 && stats.clicks === 0
    return (
        <section aria-label="Profile stats this week" className="nsso-crystal-panel rounded-[20px] bg-[#f4f6f9] p-4 text-slate-950">
            <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-sm font-semibold">Your profile this week</p>
                    {quiet && <p className="text-sm text-slate-800">No visits yet. Share {username ? `nsso.me/${username}` : 'your link'} in your bio, email signature or WhatsApp status.</p>}
                </div>
                <div className="flex gap-8">
                    <div><p className="text-3xl font-bold tabular-nums">{stats.views}</p><p className="text-xs text-slate-800">views {change(stats.views, stats.previous_views) && <span className="block">{change(stats.views, stats.previous_views)}</span>}</p></div>
                    <div><p className="text-3xl font-bold tabular-nums">{stats.clicks}</p><p className="text-xs text-slate-800">link clicks {change(stats.clicks, stats.previous_clicks) && <span className="block">{change(stats.clicks, stats.previous_clicks)}</span>}</p></div>
                </div>
            </div>
        </section>
    )
}
