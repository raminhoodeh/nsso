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

test('opening words stay in one plain, white, in-flow typographic hero, outside the cards and claim form', () => {
    const hero = marked(home, 'data-home-hero')
    const classes = attributes(hero, home).get('className') || ''
    assert.doesNotMatch(classes, /(?:^|\s)(?:[^\s:]+:)*(?:bg-|border(?:-|\s)|rounded-|shadow-|backdrop-|fixed\b|absolute\b)/)
    const descendants = elements(hero)
    assert.equal(descendants.filter(node => /(?:Glass|Panel|HomeProfileClaim|HomeProfileDemo)/.test(tag(node, home))).length, 0)
    assert.ok(descendants.some(node => /(?:^|\s)text-white(?:\s|$)/.test(attributes(node, home).get('className') || '')) || /(?:^|\s)text-white(?:\s|$)/.test(classes), 'Opening typography must remain white on the scene.')
    assert.equal(descendants.filter(node => tag(node, home) === 'h1').length, 1)
    const copy = text(hero)
    let cursor = -1
    for (const word of ['Clarify', 'Organise', 'Future-Proof Yourself', 'Present', 'Discover']) {
        const next = copy.indexOf(word)
        assert.ok(next > cursor, `Missing or reordered opening word: ${word}`)
        cursor = next
    }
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

test('the redesigned homepage tells one story in order: hero, mint, layers, Deity, circle, finale', () => {
    // Dec 2026 redesign (approved by Troy): the old intro panel, claim card,
    // offer cards, feature teasers and film were replaced by these sections.
    const order = ['data-home-hero', '<HomeMintCard', '<HomeLayers', '<HomeDeityDemo', '<HomeCircle', '<HomeFinale']
    const positions = order.map(marker => home.text.indexOf(marker))
    positions.forEach((position, i) => assert.ok(position > 0, `${order[i]} is on the homepage`))
    for (let i = 1; i < positions.length; i++) assert.ok(positions[i - 1] < positions[i], `${order[i - 1]} comes before ${order[i]}`)
    assert.doesNotMatch(home.text, /FeatureTeaser|HomeVisionPlayer|HomeProfileClaim|data-home-offer-card/)
})

test('the homepage ends with a gold call to action and a quiet contact line', () => {
    const showcase = readFileSync(path.join(root, 'src/components/home/HomeShowcase.tsx'), 'utf8')
    assert.match(showcase, /data-home-create-profile="true"/)
    assert.match(showcase, /'Mint your card'/)
    assert.match(showcase, /href=\{signedIn \? '\/dashboard' : '#mint-your-card'\}/)
    assert.match(showcase, /data-home-contact="true"/)
    const mint = readFileSync(path.join(root, 'src/components/home/HomeMintCard.tsx'), 'utf8')
    assert.match(mint, /id="mint-your-card"/)
})
