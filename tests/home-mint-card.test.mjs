import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const out = await build({ absWorkingDir: root, stdin: { contents: "export { slugFromName } from './src/components/home/HomeMintCard.tsx'", resolveDir: root, loader: 'ts' }, bundle: true, write: false, platform: 'node', format: 'esm', jsx: 'automatic',
    plugins: [{ name: 'stub', setup(b) { b.onResolve({ filter: /^(react|react\/jsx-runtime|next\/navigation|@\/components\/providers\/UserProvider)$/ }, a => ({ path: a.path, namespace: 'stub' })); b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: 'export const useState=()=>[];export const useEffect=()=>{};export const useId=()=>"";export const useRef=()=>({});export const jsx=()=>null;export const jsxs=()=>null;export const Fragment=null;export const useRouter=()=>({});export const useUser=()=>({});export const privateProfileSerif={variable:""};', loader: 'js' })) } }],
    alias: { '@': root + 'src' } })
const { slugFromName } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'))

test('a typed name becomes the nsso.me address it suggests', () => {
    assert.equal(slugFromName('Troy Cooke'), 'troycooke')
    assert.equal(slugFromName('  Zoë  O’Brien-Smith '), 'zoeobriensmith')
    assert.equal(slugFromName('Ramin'), 'ramin')
    assert.equal(slugFromName('!!!'), '')
    assert.equal(slugFromName('a'.repeat(50)).length, 30)
})

test('home page closes with Mint your card and carries the name into sign-up', () => {
    const page = readFileSync(root + 'src/app/page.tsx', 'utf8')
    assert.ok(page.indexOf('<HomeMintCard />') > page.indexOf('<HomeCircle />'))
    assert.ok(page.indexOf('<HomeMintCard />') < page.indexOf('<HomeFinale'))
    const card = readFileSync(root + 'src/components/home/HomeMintCard.tsx', 'utf8')
    assert.match(card, /\/api\/check-username\?username=/)
    assert.match(card, /\/sign-up\?name=/)
    assert.match(card, /\/dashboard\?claim=/)
    assert.match(card, /nsso-profile-name-draft/)
})
