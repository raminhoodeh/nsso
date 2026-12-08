import { test } from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const out = await build({ absWorkingDir: root, entryPoints: ['src/lib/private-links.ts'], bundle: true, write: false, platform: 'node', format: 'esm', alias: { '@': root + 'src' } })
const { sortPrivateLinks } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'))

test('socials become icons, project duplicates fold away, the rest stay listed', () => {
    const links = [
        { id: 1, link_name: 'Insta', link_url: 'https://www.instagram.com/someone' },
        { id: 2, link_name: 'Twitter', link_url: 'https://twitter.com/someone' },
        { id: 3, link_name: 'Book a call', link_url: 'https://calendly.com/someone/30min' },
        { id: 4, link_name: 'RazinFlix', link_url: 'https://razinflix.com' },
        { id: 5, link_name: 'My film', link_url: 'https://example.com/film/' },
        { id: 6, link_name: 'My book', link_url: 'https://books.example.org/novel' },
        { id: 7, link_name: 'Second Insta', link_url: 'https://instagram.com/other' },
        { id: 8, link_name: 'Bad', link_url: 'javascript:alert(1)' },
    ]
    const contacts = [
        { id: 'c1', method: 'Email', value: 'a@example.com' },
        { id: 'c2', method: 'WhatsApp', value: '+44 7000 000000' },
        { id: 'c3', method: 'Other', custom_method_name: 'Pager', value: '123' },
    ]
    const projects = [{ project_name: 'Razin Flix', project_url: null }, { project_name: 'Film', project_url: 'https://example.com/film' }]
    const { icons, plain, projectLinks } = sortPrivateLinks(links, contacts, projects)
    assert.deepEqual(icons.map(icon => icon.kind), ['email', 'whatsapp', 'instagram', 'x', 'calendly'])
    assert.equal(icons[0].external, false)
    assert.equal(icons[1].href, 'https://wa.me/447000000000')
    assert.deepEqual(plain.map(link => link.name), ['My book', 'Second Insta'])
    assert.equal(plain[0].host, 'books.example.org')
    assert.deepEqual(projectLinks, { razinflix: 'https://razinflix.com/' })
})
