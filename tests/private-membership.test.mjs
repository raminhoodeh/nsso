import { test } from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const out = await build({ absWorkingDir: root, entryPoints: ['src/lib/private-membership.ts'], bundle: true, write: false, platform: 'node', format: 'esm' })
const mod = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'))

test('reads members and numbers from the environment', () => {
    const env = { NSSO_PRIVATE_MEMBERS: ' Ramin:1, alexandra:7 ,late:120,nonumber', VERCEL_ENV: 'production' }
    assert.deepEqual(mod.getPrivateMembership('ramin', { env }), { memberNumber: 1, tierLabel: 'Founding member', preview: false })
    assert.deepEqual(mod.getPrivateMembership('ALEXANDRA', { env }), { memberNumber: 7, tierLabel: 'Founding member', preview: false })
    assert.equal(mod.getPrivateMembership('late', { env }).tierLabel, 'Member')
    assert.equal(mod.getPrivateMembership('nonumber', { env }).memberNumber, null)
    assert.equal(mod.getPrivateMembership('someone', { env }), null)
})

test('preview look only outside production', () => {
    assert.equal(mod.getPrivateMembership('someone', { look: 'private', env: { VERCEL_ENV: 'production' } }), null)
    assert.equal(mod.getPrivateMembership('someone', { look: 'private', env: { VERCEL_ENV: 'preview' } }).preview, true)
    assert.equal(mod.getPrivateMembership('someone', { look: ['private'], env: {} }).tierLabel, 'Preview')
    assert.equal(mod.getPrivateMembership('someone', { look: 'other', env: {} }), null)
})

test('formats member numbers', () => {
    assert.equal(mod.formatMemberNumber(7), 'No. 007')
})
