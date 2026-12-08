'use client'

import { useState, useSyncExternalStore } from 'react'
import { androidExternalBrowserUrl, detectInAppBrowser } from '@/lib/in-app-browser'

const subscribe = () => () => {}
const readUserAgent = () => navigator.userAgent
const serverUserAgent = () => ''

/** Sign-ins made inside Instagram/TikTok/etc. stay trapped in that app's browser,
 * and Google blocks sign-in there. Tell people before they hit a dead end. */
export default function InAppBrowserNotice() {
    const userAgent = useSyncExternalStore(subscribe, readUserAgent, serverUserAgent)
    const browser = detectInAppBrowser(userAgent)
    const [copied, setCopied] = useState(false)

    if (!browser) return null

    const external = browser.platform === 'android' ? androidExternalBrowserUrl(window.location.href) : null
    const copyLink = async () => {
        try { await navigator.clipboard.writeText(window.location.href); setCopied(true) } catch { setCopied(false) }
    }

    return (
        <div role="status" data-in-app-browser={browser.app} className="mb-6 rounded-2xl border border-amber-900/20 bg-amber-50/80 p-4 text-sm text-slate-950">
            <p className="font-semibold mb-1">You&apos;re in {browser.app}&apos;s browser</p>
            <p className="text-slate-950/80">
                Google sign-in doesn&apos;t work here, and you&apos;d be signed out when you leave {browser.app}.
                {browser.platform === 'ios'
                    ? ' Tap ••• or the share icon and choose “Open in Safari”, or use the email code below.'
                    : ' Open nsso in your browser, or use the email code below.'}
            </p>
            <div className="mt-3 flex gap-3">
                {external && <a href={external} className="font-semibold underline">Open in browser</a>}
                <button type="button" onClick={copyLink} className="font-semibold underline">{copied ? 'Link copied' : 'Copy link'}</button>
            </div>
        </div>
    )
}
