import test from 'node:test'
import assert from 'node:assert/strict'
import { androidExternalBrowserUrl, detectInAppBrowser } from '../src/lib/in-app-browser.ts'

const ios = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'
const android = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36'

test('detects common social in-app browsers and their platform', () => {
    assert.deepEqual(detectInAppBrowser(`${ios} Instagram 360.0.0.0`), { app: 'Instagram', platform: 'ios' })
    assert.deepEqual(detectInAppBrowser(`${ios} [FBAN/FBIOS;FBAV/480.0]`), { app: 'Facebook', platform: 'ios' })
    assert.deepEqual(detectInAppBrowser(`${android} musical_ly_2023`), { app: 'TikTok', platform: 'android' })
    assert.deepEqual(detectInAppBrowser(`${ios} LinkedInApp`), { app: 'LinkedIn', platform: 'ios' })
})

test('ordinary browsers are not flagged', () => {
    assert.equal(detectInAppBrowser(`${ios} Version/18.1 Safari/604.1`), null)
    assert.equal(detectInAppBrowser(android), null)
    assert.equal(detectInAppBrowser(''), null)
    assert.equal(detectInAppBrowser(undefined), null)
})

test('android hand-off keeps the path and query and only allows https', () => {
    const url = androidExternalBrowserUrl('https://www.nsso.me/sign-in?next=%2Fdashboard')
    assert.equal(url, 'intent://www.nsso.me/sign-in?next=%2Fdashboard#Intent;scheme=https;S.browser_fallback_url=https%3A%2F%2Fwww.nsso.me%2Fsign-in%3Fnext%3D%252Fdashboard;end')
    assert.equal(androidExternalBrowserUrl('javascript:alert(1)'), null)
})
