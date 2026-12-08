/** Apps whose built-in browsers keep their own cookie jar (so sign-ins don't
 * carry over to Safari/Chrome) and where Google refuses OAuth sign-in. */
const IN_APP_BROWSERS: ReadonlyArray<readonly [name: string, pattern: RegExp]> = [
    ['Instagram', /\bInstagram\b/i],
    ['Facebook', /\bFBAN\/|\bFBAV\/|\bFB_IAB\b/],
    ['Messenger', /\bMessengerForiOS\b|\bFB_IAB\/MESSENGER\b/i],
    ['Threads', /\bBarcelona\b/],
    ['TikTok', /musical_ly|\bBytedanceWebview\b|\bTikTok\b/i],
    ['LinkedIn', /\bLinkedInApp\b/i],
    ['Snapchat', /\bSnapchat\b/i],
    ['X', /\bTwitter(?:Android)?\b/i],
    ['Pinterest', /\bPinterest\b/i],
    ['WhatsApp', /\bWhatsApp\b/i],
    ['Line', /\bLine\/\d/],
]

export type InAppBrowser = { app: string; platform: 'ios' | 'android' | 'other' }

/** Returns the app hosting this page when it is a known in-app browser, else null. */
export function detectInAppBrowser(userAgent: string | null | undefined): InAppBrowser | null {
    if (!userAgent) return null
    const match = IN_APP_BROWSERS.find(([, pattern]) => pattern.test(userAgent))
    if (!match) return null
    const platform = /\b(iPhone|iPad|iPod)\b/.test(userAgent) ? 'ios' : /\bAndroid\b/.test(userAgent) ? 'android' : 'other'
    return { app: match[0], platform }
}

/** On Android, an intent URL hands the page to Chrome (or the default browser). */
export function androidExternalBrowserUrl(href: string) {
    const url = new URL(href)
    if (url.protocol !== 'https:') return null
    return `intent://${url.host}${url.pathname}${url.search}#Intent;scheme=https;S.browser_fallback_url=${encodeURIComponent(url.href)};end`
}
