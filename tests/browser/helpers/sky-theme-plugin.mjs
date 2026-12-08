import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../../../', import.meta.url))

/**
 * The gold look (Dec 2026) swaps the sky clouds and blue deck for one gold
 * scene. These fixtures keep exercising the original sky scenes, which stay
 * one switch away (NSSO_SITE_THEME = 'sky'), so that path never rots.
 */
export const skyThemePlugin = {
    name: 'nsso-sky-theme',
    setup(builder) {
        builder.onResolve({ filter: /^@\/lib\/site-theme$/ }, () => ({ path: 'site-theme', namespace: 'nsso-sky-theme' }))
        builder.onLoad({ filter: /.*/, namespace: 'nsso-sky-theme' }, () => ({
            loader: 'ts',
            resolveDir: root,
            contents: readFileSync(root + 'src/lib/site-theme.ts', 'utf8').replace(/export const NSSO_SITE_THEME([^=]*)= "gold"/, 'export const NSSO_SITE_THEME$1= "sky"'),
        }))
    },
}
