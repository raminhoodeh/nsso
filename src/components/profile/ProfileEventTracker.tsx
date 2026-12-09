'use client'

import { useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'

/** Counts one view per browser session and each link click, so owners can see
 * their profile working. Failures are ignored: stats never block the page. */
export default function ProfileEventTracker({ profileUserId }: { profileUserId: string }) {
    useEffect(() => {
        const supabase = createClient()
        const record = (kind: 'view' | 'link_click', linkId?: string) => {
            void supabase.rpc('record_profile_event', { p_profile_user_id: profileUserId, p_kind: kind, p_link_id: linkId ?? null })
                .then(() => undefined, () => undefined)
        }
        const seenKey = `nsso:viewed:${profileUserId}`
        try {
            if (!sessionStorage.getItem(seenKey)) { sessionStorage.setItem(seenKey, '1'); record('view') }
        } catch { record('view') }

        const onClick = (event: MouseEvent) => {
            const link = (event.target as Element | null)?.closest?.('[data-profile-link-id]')
            const id = link?.getAttribute('data-profile-link-id')
            if (id) record('link_click', id)
        }
        document.addEventListener('click', onClick, true)
        return () => document.removeEventListener('click', onClick, true)
    }, [profileUserId])
    return null
}
