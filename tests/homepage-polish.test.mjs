import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const load = filename => ts.createSourceFile(filename, readFileSync(path.join(root, filename), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
const opening = node => ts.isJsxElement(node) ? node.openingElement : node
const tag = (node, source) => opening(node).tagName.getText(source)
function attributes(node, source) {
    return new Map(opening(node).attributes.properties.filter(ts.isJsxAttribute).map(attribute => {
        const value = attribute.initializer
        return [attribute.name.getText(source), !value ? true : ts.isStringLiteral(value) ? value.text : ts.isJsxExpression(value) ? value.expression?.getText(source) : value.getText(source)]
    }))
}
function elements(node) {
    const found = []
    function visit(child) {
        if (ts.isJsxElement(child) || ts.isJsxSelfClosingElement(child)) found.push(child)
        ts.forEachChild(child, visit)
    }
    visit(node)
    return found
}
function text(node) {
    const parts = []
    function visit(child) {
        if (ts.isJsxText(child)) parts.push(child.text)
        else if (ts.isJsxExpression(child) && child.expression && ts.isStringLiteral(child.expression)) parts.push(child.expression.text)
        else ts.forEachChild(child, visit)
    }
    visit(node)
    return parts.join(' ').replace(/\s+/g, ' ').trim()
}
function marked(source, name) {
    const matches = elements(source).filter(node => attributes(node, source).get(name) === 'true')
    assert.equal(matches.length, 1, `Expected one ${name} landmark`)
    return matches[0]
}
const home = load('src/app/page.tsx')

test('the members-club hero has one headline, plain typography and no glass panels', () => {
    // Dec 2026 (Troy): the Clarify / Organise / Future-Proof word wheel was replaced.
    const hero = readFileSync(path.join(root, 'src/components/home/HomeHero.tsx'), 'utf8')
    assert.match(hero, /data-home-hero="true"/)
    assert.equal((hero.match(/<h1\b/g) || []).length, 1)
    // Dec 21 2026 (Troy): back to blue-white, leading with the professional profile.
    assert.match(hero, /lead: 'All of you\.'/)
    assert.match(hero, /accent: 'All in one place\.'/)
    assert.match(hero, /professional homepage, link in bio, résumé and shop/)
    // The members' club copy stays with the black and gold switch.
    assert.match(hero, /One name\./)
    assert.doesNotMatch(hero, /Glass|Panel|HomeProfileClaim/)
    assert.match(hero, /href=\{signedIn \? '\/dashboard' : '#mint-your-card'\}/)
    assert.match(home.text, /<HomeHero signedIn=\{!!user\} \/>/)
})

test('the shared sign-in material is a pure visual wrapper with a uniform, contour-free light panel', () => {
    const panel = load('src/components/ui/LightGlassPanel.tsx')
    const surfaces = elements(panel).filter(node => tag(node, panel) === 'TahoeBackdropSurface')
    assert.equal(surfaces.length, 1)
    const props = attributes(surfaces[0], panel)
    for (const [name, value] of [['variant', 'card'], ['radius', '40'], ['tone', 'dark'], ['displacementProfile', 'prism-top'], ['materialLighting', 'uniform'], ['data-light-glass-panel', 'true']]) {
        assert.equal(props.get(name), value, name)
    }
    assert.doesNotMatch(panel.text, /(?:createClient|useRouter|useSearchParams|localStorage|sessionStorage|fetch\()/)
    const auth = load('src/components/auth/AuthPageShell.tsx')
    assert.equal(tag(marked(auth, 'data-auth-card'), auth), 'LightGlassPanel')
})

test('the blue-white homepage brings back the professional story and the film', () => {
    // Dec 21 2026 (Troy): sky colours and the professional elements return.
    const sky = ['<HomeHero', '<HomeAbout', '<HomeLayers', '<HomeFilm', '<HomeDeityDemo', '<HomeCircle', '{professional && <HomeConcierge', '<HomeMintCard', '<HomeFinale']
    const positions = sky.map(marker => home.text.indexOf(marker))
    positions.forEach((position, i) => assert.ok(position > 0, `${sky[i]} is on the homepage`))
    for (let i = 1; i < positions.length; i++) assert.ok(positions[i - 1] < positions[i], `${sky[i - 1]} comes before ${sky[i]}`)
    assert.match(home.text, /const professional = NSSO_SITE_THEME === 'sky'/)
    const about = readFileSync(path.join(root, 'src/components/home/HomeProfessional.tsx'), 'utf8')
    assert.match(about, /unified professional homepage that triples as a link-in-bio tool, professional Resumé, and personal shop/)
    assert.match(about, /<HomeProfileDemo \/>/)
    assert.match(about, /<HomeVisionPlayer \/>/)
    for (const label of ['AI-assisted profile creation', 'Integrate web3 wallet', 'Connect Facebook Pixel']) assert.match(about, new RegExp(label))
})

test('the profile tabs sit in one row of five, including Concierge, and the page ends with a quiet footer', () => {
    const showcase = readFileSync(path.join(root, 'src/components/home/HomeShowcase.tsx'), 'utf8')
    const labels = [...showcase.matchAll(/\{ key: '(\w+)', label: '([^']+)'/g)].map(match => match[2])
    assert.deepEqual(labels, ['Home', 'Links', 'Résumé', 'Shop', 'Concierge'])
    assert.match(showcase, /nsso-layer-tabs/)
    for (const item of ['Restaurants', 'Hotels', 'Cars', 'Events']) assert.match(showcase, new RegExp(`title: '${item}'`))
    assert.match(showcase, /data-home-contact="true"/)
    const mint = readFileSync(path.join(root, 'src/components/home/HomeMintCard.tsx'), 'utf8')
    assert.match(mint, /id="mint-your-card"/)
})
