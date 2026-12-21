import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../../../', import.meta.url))

/**
 * The shipped look paints the light trailer sky on every page (NSSO_SKY_SCENE
 * = 'light'), and black and gold is one switch away. These fixtures keep
 * exercising the original Vanta clouds and blue deck (NSSO_SITE_THEME = 'sky',
 * NSSO_SKY_SCENE = 'classic'), so that path never rots.
 */
export const skyThemePlugin = {
    name: 'nsso-sky-theme',
    setup(builder) {
        builder.onResolve({ filter: /^@\/lib\/site-theme$/ }, () => ({ path: 'site-theme', namespace: 'nsso-sky-theme' }))
        builder.onLoad({ filter: /.*/, namespace: 'nsso-sky-theme' }, () => ({
            loader: 'ts',
            resolveDir: root,
            contents: readFileSync(root + 'src/lib/site-theme.ts', 'utf8')
                .replace(/export const NSSO_SITE_THEME([^=]*)= "gold"/, 'export const NSSO_SITE_THEME$1= "sky"')
                .replace(/export const NSSO_SKY_SCENE([^=]*)= "light"/, 'export const NSSO_SKY_SCENE$1= "classic"'),
        }))
    },
}
