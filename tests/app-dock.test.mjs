import { test } from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
async function load(entry) {
    const out = await build({ absWorkingDir: root, entryPoints: [entry], bundle: true, write: false, platform: 'node', format: 'esm', alias: { '@': root + 'src' } })
    return import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'))
}
const { routeShowsAppDock } = await load('src/lib/tahoe-glass/route-boundaries.ts')

test('app dock shows on app pages and profiles, not on sign-in or route-owned scenes', () => {
    for (const path of ['/', '/ramin', '/ramin/', '/dashboard', '/dashboard/products', '/preview', '/deity', '/news/feed']) assert.equal(routeShowsAppDock(path), true, path)
    for (const path of ['/sign-in', '/sign-up', '/reset-password', '/auth/callback', '/places/dubai', '/film/razinflix', '/dreamsea', '/dreamsea/privacy', '/glass-reference']) assert.equal(routeShowsAppDock(path), false, path)
})

test('app dock marks the page you are on', async () => {
    const { activeDockItem } = await load('src/lib/app-dock.ts')
    assert.equal(activeDockItem('/', null, null, 'troy'), 'home')
    assert.equal(activeDockItem('/dashboard', 'my-nsso', '1', 'troy'), 'discover')
    assert.equal(activeDockItem('/dashboard', 'my-nsso', null, 'troy'), 'my-nsso')
    assert.equal(activeDockItem('/Troy/', null, null, 'troy'), 'me')
    assert.equal(activeDockItem('/ramin', null, null, 'troy'), null)
    assert.equal(activeDockItem('/deity', null, null, 'troy'), 'deity')
})
