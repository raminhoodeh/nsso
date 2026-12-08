import { test, expect } from '@playwright/test'
import { build } from 'esbuild'
import { compile } from '@tailwindcss/node'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expectWhiteEditorControls } from './helpers/white-control-assertions.mjs'
import { DECK_BACKGROUND_ASSET, DECK_BACKGROUND_COLOR } from '../../src/lib/deck-background.ts'

const root = fileURLToPath(new URL('../../', import.meta.url))
let bundle, securityCss
test.beforeAll(async () => {
    const securityFiles = ['src/app/dashboard/security/page.tsx', 'src/components/ui/LightButton.tsx', 'src/components/ui/light-button-styles.ts', 'src/components/ui/light-panel.ts']
    const candidates = securityFiles.flatMap(file => [...readFileSync(root + file, 'utf8').matchAll(/["'`]([^"'`\n]+)["'`]/g)].flatMap(match => match[1].split(/\s+/)))
    const compiler = await compile(readFileSync(root + 'src/app/globals.css', 'utf8'), { base: root + 'src/app', onDependency() {} })
    securityCss = compiler.build(candidates)
    const result = await build({
        absWorkingDir: root, bundle: true, write: false, platform: 'browser', format: 'iife', jsx: 'automatic',
        define: { 'process.env.NODE_ENV': '"test"' },
        plugins: [{ name: 'account-journey-fixture', setup(builder) {
            builder.onResolve({ filter: /^(?:next\/(?:navigation|image|link)|@\/lib\/supabase\/client|@\/components\/ui\/Toast|@\/components\/auth\/WalletLogin|@\/components\/providers\/(?:UserProvider|ProfileProvider)|@\/components\/layout\/Header|@\/components\/profile\/ProfileSaveStatus|@\/app\/dashboard\/components\/(?:AdvancedModeCard|EarningsTab))$/ }, args => ({ path: args.path, namespace: 'fixture' }))
            builder.onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => ({ loader: 'tsx', resolveDir: root, contents:
                path === 'next/navigation' ? 'export const useRouter=()=>window.fixtureRouter; export const useSearchParams=()=>new URLSearchParams(location.search);' :
                path === 'next/image' ? 'export default function Image({fill,unoptimized,priority,...props}){return <img {...props}/>;}' :
                path === 'next/link' ? 'export default function Link(props){return <a {...props}/>;}' :
                path.endsWith('/supabase/client') ? 'export const createClient=()=>window.fixtureSupabase;' :
                path.endsWith('/Toast') ? 'export const useToast=()=>({showToast:(text)=>window.fixtureToasts.push(text)});' :
                path.endsWith('/UserProvider') ? `import {useSyncExternalStore} from 'react';const subscribe=fn=>{window.addEventListener('fixture-account',fn);return()=>window.removeEventListener('fixture-account',fn)};export const useUser=()=>useSyncExternalStore(subscribe,()=>window.fixtureAccount);` :
                path.endsWith('/ProfileProvider') ? `import {useSyncExternalStore} from 'react';const subscribe=fn=>{window.addEventListener('fixture-profile',fn);return()=>window.removeEventListener('fixture-profile',fn)};export const useProfile=()=>useSyncExternalStore(subscribe,()=>window.fixtureProfile);` :
                'export default function OptionalFixture(){return null;}'
            }))
        } }],
        stdin: { resolveDir: root, loader: 'tsx', contents: `
            import React from 'react'; import {createRoot} from 'react-dom/client';
            import SignIn from './src/app/sign-in/page'; import SignUp from './src/app/sign-up/page';
            import Reset from './src/app/reset-password/page'; import SetPassword from './src/app/set-password/page';
            import Security from './src/app/dashboard/security/page'; import Dashboard from './src/app/dashboard/page';
            window.fixtureCalls=[];window.fixtureNavigation=[];window.fixtureToasts=[];window.fixtureMode=window.fixtureInitialMode || 'ok';window.fixtureSession=false;
            window.fixtureRouter={push:path=>window.fixtureNavigation.push(path),replace:path=>window.fixtureNavigation.push(path),refresh:()=>{}};
            const account=owner=>({user:{id:owner,username:owner,is_premium:true},loading:false,error:null,refreshUser:async()=>{}});
            window.fixtureAccount=account('actor-a');
            const profile=owner=>({profile:{user_id:owner,full_name:owner,headline:owner+' headline',bio:owner+' bio',profile_pic_url:null},links:[],contacts:[],loading:false,refreshProfile:async()=>{},patchProfile:async()=>true,updateField:async()=>true,updateLink:async(id,field,value)=>{window.fixtureProfile={...window.fixtureProfile,links:window.fixtureProfile.links.map(row=>row.id===id?{...row,[field]:value}:row)};window.dispatchEvent(new Event('fixture-profile'));return true;}});
            window.fixtureProfile=profile('actor-a');
            window.fixtureChangeAccount=owner=>{window.fixtureAccount=account(owner);window.fixtureProfile=profile(owner);window.dispatchEvent(new Event('fixture-account'));window.dispatchEvent(new Event('fixture-profile'));};
            async function call(name,args){
                window.fixtureCalls.push({name,args});
                if(name==='ensure_current_account'&&window.fixtureSetupError)return {data:null,error:{message:'Synthetic setup refusal'}};
                if(window.fixtureMode==='throw')throw Error('PRIVATE_AUTH_DIAGNOSTIC');
                if(window.fixtureMode==='hold')await new Promise(resolve=>window.fixtureRelease=resolve);
                if(window.fixtureMode==='error')return {data:{user:null},error:{message:'Check your sign-in details.'}};
                if(name==='listFactors')return {data:{all:[],totp:[]},error:null};
                if(name==='getAuthenticatorAssuranceLevel')return {data:{currentLevel:'aal1'},error:null};
                if(name==='enroll')return {data:{id:'unverified-fixture-factor',totp:{qr_code:'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>',secret:'SYNTHETIC_SETUP_KEY'}},error:null};
                return {data:{user:{id:'actor-a'},session:window.fixtureSession?{user:{id:'actor-a'}}:null},error:null};
            }
            window.fixtureSupabase={auth:{signInWithPassword:args=>call('signInWithPassword',args),signInWithOAuth:args=>call('signInWithOAuth',args),signUp:args=>call('signUp',args),resetPasswordForEmail:(email,args)=>call('resetPasswordForEmail',{email,...args}),getUser:()=>call('getUser'),setSession:args=>call('setSession',args),updateUser:args=>call('updateUser',args),signOut:args=>call('signOut',args),mfa:{listFactors:()=>call('listFactors'),getAuthenticatorAssuranceLevel:()=>call('getAuthenticatorAssuranceLevel'),enroll:args=>call('enroll',args),unenroll:args=>call('unenroll',args),challengeAndVerify:args=>call('challengeAndVerify',args)}},rpc:(name,args)=>call(name,args),from(){throw Error('Dashboard must use its scoped providers, not duplicate raw account/profile reads');}};
            const pages={'/sign-in':SignIn,'/sign-up':SignUp,'/reset-password':Reset,'/set-password':SetPassword,'/dashboard/security':Security,'/dashboard':Dashboard};
            const Page=pages[location.pathname];createRoot(document.getElementById('root')).render(<Page/>);
        ` },
    })
    bundle = result.outputFiles[0].text
})

async function fixture(page, path, initialMode = 'ok', { usePassword = true } = {}) {
    const requests = []
    const isSecurity = new URL(path, 'https://nsso.test').pathname === '/dashboard/security'
    await page.route('**/*', route => {
        const url = new URL(route.request().url())
        if (isSecurity && url.origin === 'https://nsso.test' && url.pathname === DECK_BACKGROUND_ASSET) return route.fulfill({ contentType: 'image/webp', body: readFileSync(root + 'public' + DECK_BACKGROUND_ASSET) })
        if (url.hostname === 'nsso.test' && !url.pathname.startsWith('/api/')) return route.fulfill({ contentType: 'text/html', body: (isSecurity ? '<meta name="viewport" content="width=device-width,initial-scale=1">' : '') + '<div id="root"></div>' })
        if (url.pathname.startsWith('/api/')) {
            requests.push({ path: url.pathname, method: route.request().method(), body: route.request().postData() })
            if (url.pathname === '/api/check-username') return route.fulfill({ json: { available: true } })
            return route.fulfill({ json: { connections: [] } })
        }
        throw new Error('Unexpected nonlocal request in isolated account fixture: ' + url.origin)
    })
    await page.goto('https://nsso.test' + path)
    // The app shell supplies this exact static deck scene on security routes.
    // Keep native translucent controls over those pixels, not the bare black html fallback.
    if (isSecurity) {
        await page.addStyleTag({ content: securityCss + `\nbody{min-height:100vh;background:${DECK_BACKGROUND_COLOR} url('${DECK_BACKGROUND_ASSET}') center/cover fixed}` })
        await page.evaluate(async asset => { const image = new Image(); image.src = asset; await image.decode() }, DECK_BACKGROUND_ASSET)
    }
    await page.evaluate(mode => { window.fixtureInitialMode = mode }, initialMode)
    await page.addScriptTag({ content: bundle })
    // Sign-in and sign-up open on the emailed one-time code; these journeys cover the password fallback.
    const authPath = new URL(path, 'https://nsso.test').pathname
    if (usePassword && (authPath === '/sign-in' || authPath === '/sign-up')) {
        await page.getByRole('button', { name: authPath === '/sign-in' ? 'Use my password instead' : 'Create a password instead', exact: true }).click()
    }
    return requests
}
async function credentials(page, signup = false) {
    await page.getByRole('textbox', { name: 'Email address', exact: true }).fill('fixture@example.invalid')
    await page.getByLabel('Password', { exact: true }).fill('Synthetic-valid-password1!')
    if (signup) await page.getByLabel('Confirm password', { exact: true }).fill('Synthetic-valid-password1!')
}

test('password sign-in honors the protected destination and exposes accessible autofill fields', async ({ page }) => {
    await fixture(page, '/sign-in?next=%2Fdashboard%2Fsecurity%3Fnext%3D%252Fadmin')
    await credentials(page)
    await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('autocomplete', 'current-password')
    await page.getByRole('button', { name: 'Sign In', exact: true }).click()
    await expect.poll(() => page.evaluate(() => window.fixtureNavigation)).toEqual(['/dashboard/security?next=%2Fadmin'])
})

for (const path of ['/sign-in', '/sign-up']) test(`${path} opens on an emailed code with a password fallback`, async ({ page }) => {
    await fixture(page, path, 'ok', { usePassword: false })
    const card = page.locator('section[data-auth-card="true"]')
    await expect(card.getByLabel('Email address', { exact: true })).toHaveAttribute('autocomplete', 'email')
    await expect(card.getByLabel('Password', { exact: true })).toHaveCount(0)
    await expect(card.getByRole('button', { name: path === '/sign-in' ? 'Use my password instead' : 'Create a password instead', exact: true })).toHaveAttribute('type', 'button')
    expect(await page.evaluate(() => window.fixtureCalls)).toEqual([])
})

for (const path of ['/sign-in', '/sign-up']) test(`${path} uses the shared contour-free shell without losing form semantics`, async ({ page }) => {
    await fixture(page, path)
    const card = page.locator('section[data-auth-card="true"]')
    await expect(card).toHaveCount(1)
    await expect(card).toHaveAttribute('data-tahoe-glass-surface', 'card')
    await expect(card).toHaveAttribute('data-tahoe-displacement-profile', 'prism-top')
    await expect(card).toHaveAttribute('data-tahoe-material-lighting', 'uniform')
    await expect(card.locator('form')).toHaveCount(1)
    await expect(card.getByRole('link', { name: 'nsso home', exact: true })).toHaveAttribute('href', '/')
    const logo = card.getByRole('img', { name: 'nsso', exact: true })
    expect(await logo.evaluate(image => ({ filter: getComputedStyle(image).filter, opacity: getComputedStyle(image).opacity }))).toEqual({ filter: 'none', opacity: '1' })
    await expect(card.getByLabel('Email address', { exact: true })).toHaveAttribute('autocomplete', 'email')
    await expect(card.getByLabel('Email address', { exact: true })).toHaveAttribute('required', '')
    await expect(card.getByLabel('Password', { exact: true })).toHaveAttribute('autocomplete', path === '/sign-in' ? 'current-password' : 'new-password')
    await expect(card.getByLabel('Password', { exact: true })).toHaveAttribute('required', '')
    for (const provider of ['Google', 'GitHub']) await expect(card.getByRole('button', { name: `Continue with ${provider}`, exact: true })).toHaveAttribute('type', 'button')
    await expect(card.getByRole('button', { name: path === '/sign-in' ? 'Sign In' : 'Create Account', exact: true })).toHaveAttribute('type', 'submit')
    if (path === '/sign-up') {
        await expect(card.getByLabel('Password', { exact: true })).toHaveAttribute('minlength', '8')
        await expect(card.getByLabel('Confirm password', { exact: true })).toHaveAttribute('autocomplete', 'new-password')
        await expect(card.getByLabel('Confirm password', { exact: true })).toHaveAttribute('minlength', '8')
        await expect(card.getByLabel('Confirm password', { exact: true })).toHaveAttribute('required', '')
    }
    expect(await page.evaluate(() => window.fixtureCalls)).toEqual([])
})

for (const path of ['/sign-in', '/sign-up']) test(`${path} suppresses duplicate submissions while the existing auth action is pending`, async ({ page }) => {
    await fixture(page, path, 'hold')
    await credentials(page, path === '/sign-up')
    await page.locator('form').evaluate(form => { form.requestSubmit(); form.requestSubmit() })
    const operation = path === '/sign-in' ? 'signInWithPassword' : 'signUp'
    await expect.poll(() => page.evaluate(() => window.fixtureCalls.map(call => call.name))).toEqual([operation])
    await expect(page.getByRole('button', { name: path === '/sign-in' ? 'Signing in...' : 'Creating account...', exact: true })).toBeDisabled()
    await expect(page.getByRole('button', { name: 'Continue with Google', exact: true })).toBeDisabled()
    await page.evaluate(() => { window.fixtureMode = 'ok'; window.fixtureRelease() })
    await expect.poll(() => page.evaluate(() => window.fixtureNavigation.length)).toBe(1)
    expect(await page.evaluate(name => window.fixtureCalls.filter(call => call.name === name).length, operation)).toBe(1)
})

for (const path of ['/sign-in', '/sign-up']) test(`${path} still refuses navigation if authenticated account preparation fails`, async ({ page }) => {
    await fixture(page, path)
    await page.evaluate(() => { window.fixtureSession = true; window.fixtureSetupError = true })
    await credentials(page, path === '/sign-up')
    await page.getByRole('button', { name: path === '/sign-in' ? 'Sign In' : 'Create Account', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText('could not be prepared')
    expect(await page.evaluate(() => window.fixtureNavigation)).toEqual([])
    expect(await page.evaluate(() => window.fixtureCalls.map(call => call.name))).toEqual([path === '/sign-in' ? 'signInWithPassword' : 'signUp', 'ensure_current_account'])
    await expect(page.getByLabel('Email address', { exact: true })).toHaveValue('fixture@example.invalid')
})

test('signup retains server-boundary-independent password validation after the visual extraction', async ({ page }) => {
    await fixture(page, '/sign-up')
    await credentials(page, true)
    await page.getByLabel('Confirm password', { exact: true }).fill('Different-valid-password1!')
    await page.getByRole('button', { name: 'Create Account', exact: true }).click()
    await expect(page.getByRole('alert')).toHaveText('Passwords do not match')
    expect(await page.evaluate(() => window.fixtureCalls)).toEqual([])
    await page.getByLabel('Password', { exact: true }).fill('short')
    await page.getByLabel('Confirm password', { exact: true }).fill('short')
    // Exercise the application guard as well as native minLength validation.
    await page.locator('form').evaluate(form => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
    await expect(page.getByRole('alert')).toHaveText('Password must be at least 8 characters')
    expect(await page.evaluate(() => window.fixtureCalls)).toEqual([])
})

test('OAuth and email confirmation preserve the requested free URL without claiming it', async ({ page }) => {
    await fixture(page, '/sign-up?name=My_Profile')
    await expect(page.getByText('This name is a draft, not a reservation. Confirm availability and save it in profile setup.')).toBeVisible()
    await page.getByRole('button', { name: 'Continue with Google', exact: true }).click()
    let args = await page.evaluate(() => window.fixtureCalls.find(call => call.name === 'signInWithOAuth').args)
    expect(new URL(args.options.redirectTo).searchParams.get('next')).toBe('/dashboard?claim=my_profile')
    await credentials(page, true)
    await page.getByRole('button', { name: 'Create Account', exact: true }).click()
    args = await page.evaluate(() => window.fixtureCalls.find(call => call.name === 'signUp').args)
    expect(new URL(args.options.emailRedirectTo).searchParams.get('next')).toBe('/dashboard?claim=my_profile')
    expect(await page.evaluate(() => window.fixtureNavigation.at(-1))).toBe('/sign-in?next=%2Fdashboard%3Fclaim%3Dmy_profile')
    expect(await page.evaluate(() => window.fixtureCalls.some(call => call.name.includes('claim')))).toBe(false)
})

test('an immediate signup session enters the intended dashboard instead of falsely requesting email confirmation', async ({ page }) => {
    await fixture(page, '/sign-up?name=free_profile')
    await page.evaluate(() => { window.fixtureSession = true })
    await credentials(page, true)
    await page.getByRole('button', { name: 'Create Account', exact: true }).click()
    await expect.poll(() => page.evaluate(() => window.fixtureNavigation)).toEqual(['/dashboard?claim=free_profile'])
    expect(await page.evaluate(() => window.fixtureToasts)).not.toContain('Check your email to confirm your account!')
})

for (const path of ['/sign-in', '/sign-up', '/reset-password']) test(`${path} transport failure preserves fields and enables a truthful retry`, async ({ page }) => {
    await fixture(page, path)
    if (path === '/reset-password') await page.getByLabel('Email address').fill('fixture@example.invalid')
    else await credentials(page, path === '/sign-up')
    await page.evaluate(() => { window.fixtureMode = 'throw' })
    const button = page.getByRole('button', { name: path === '/sign-in' ? 'Sign In' : path === '/sign-up' ? 'Create Account' : 'Send Reset Link', exact: true })
    await button.click()
    await expect(page.getByRole('alert')).toBeVisible()
    await expect(button).toBeEnabled()
    await expect(page.getByLabel('Email address')).toHaveValue('fixture@example.invalid')
    await expect(page.locator('body')).not.toContainText('PRIVATE_AUTH_DIAGNOSTIC')
    await page.evaluate(() => { window.fixtureMode = 'ok' })
    await button.click()
    if (path === '/reset-password') await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible()
    else await expect.poll(() => page.evaluate(() => window.fixtureNavigation.length)).toBe(1)
})

test('callback errors are visible and external return paths fall back safely', async ({ page }) => {
    await fixture(page, '/sign-in?error=password-link&next=https%3A%2F%2Foutside.invalid')
    await expect(page.getByRole('alert')).toContainText('expired')
    await credentials(page)
    await page.getByRole('button', { name: 'Sign In', exact: true }).click()
    await expect.poll(() => page.evaluate(() => window.fixtureNavigation)).toEqual(['/dashboard'])
})

test('password-link checking has an explicit outage retry and preserves new passwords after a failed save', async ({ page }) => {
    await fixture(page, '/set-password')
    await page.getByLabel('New password', { exact: true }).fill('Synthetic-new-password1!')
    await page.getByLabel('Confirm new password', { exact: true }).fill('Synthetic-new-password1!')
    await page.evaluate(() => { window.fixtureMode = 'throw' })
    await page.getByRole('button', { name: 'Save password', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText('entries are kept')
    await expect(page.getByLabel('New password', { exact: true })).toHaveValue('Synthetic-new-password1!')
    await expect(page.getByRole('button', { name: 'Save password', exact: true })).toBeEnabled()
})

test('expired password links cannot use an unrelated existing session to offer password editing', async ({ page }) => {
    await fixture(page, '/set-password#error=access_denied&error_code=otp_expired')
    await expect(page.getByRole('alert')).toContainText('expired')
    await expect(page.getByLabel('New password', { exact: true })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Request a new password reset link' })).toBeVisible()
    expect(await page.evaluate(() => window.fixtureCalls.some(call => call.name === 'getUser'))).toBe(false)
})

test('dashboard uses the scoped profile and preserves a claim draft, then clears it on an account switch', async ({ page }) => {
    await fixture(page, '/dashboard?claim=desired_name')
    await expect(page.getByRole('textbox', { name: 'Profile username' })).toHaveValue('desired_name')
    await expect(page.getByLabel('FULL NAME', {exact:true})).toHaveValue('actor-a')
    await expect(page.getByLabel('FULL NAME', {exact:true})).toHaveAttribute('autocomplete', 'name')
    await expect(page.getByLabel('HEADLINE', {exact:true})).toHaveValue('actor-a headline')
    await expect(page.getByLabel('BIO', {exact:true})).toHaveValue('actor-a bio')
    await page.getByRole('textbox', { name: 'Profile username' }).fill('my_unsaved_name')
    await page.evaluate(() => { window.fixtureProfile = { ...window.fixtureProfile, profile: { ...window.fixtureProfile.profile, bio: 'Updated from Deity' } }; window.dispatchEvent(new Event('fixture-profile')) })
    await expect(page.getByRole('textbox', { name: 'Profile username' })).toHaveValue('my_unsaved_name')
    await page.evaluate(() => { window.fixtureChangeAccount('actor-b') })
    await expect(page.getByLabel('FULL NAME', {exact:true})).toHaveValue('actor-b')
    await expect(page.getByRole('textbox', { name: 'Profile username' })).toHaveValue('actor-b')
})

test('link fields and drag controls are named, and URL status reports syntax without claiming a verified destination', async ({ page }) => {
    await fixture(page, '/dashboard')
    await page.evaluate(() => {
        window.fixtureProfile = { ...window.fixtureProfile, links: [{ id: '11111111-1111-4111-8111-111111111111', user_id: 'actor-a', link_name: 'Portfolio', link_url: 'httpfoobar', display_order: 0 }] }
        window.dispatchEvent(new Event('fixture-profile'))
    })
    await expect(page.getByRole('textbox', {name:'Link name',exact:true})).toHaveValue('Portfolio')
    const url = page.getByRole('textbox', {name:'Link URL',exact:true})
    await expect(url).toHaveAttribute('inputmode', 'url')
    await expect(page.getByRole('img', {name:'Invalid URL format',exact:true})).toBeAttached()
    await url.fill('https://example.test/portfolio')
    await expect(page.getByRole('img', {name:'Valid URL format; destination not checked',exact:true})).toBeAttached()
    await expect(page.getByRole('button', {name:'Drag to reorder Portfolio',exact:true}).first()).toBeVisible()
    await url.fill('https://name:secret@example.test')
    await expect(page.getByRole('img', {name:'Invalid URL format',exact:true})).toBeAttached()
})

test('same-phone MFA enrollment exposes a private manual setup key and can cancel only its unfinished factor', async ({ page }) => {
    await fixture(page, '/dashboard/security')
    await expect(page.getByRole('button', { name: 'Set up authenticator', exact: true })).toBeVisible()
    await expectWhiteEditorControls(page.locator('main'))
    await page.getByRole('button', { name: 'Set up authenticator', exact: true }).click()
    await expect(page.getByLabel('Authenticator setup key')).toHaveValue('SYNTHETIC_SETUP_KEY')
    await expectWhiteEditorControls(page.locator('main'))
    await page.getByRole('button', { name: 'Cancel this setup', exact: true }).click()
    await expect(page.getByLabel('Authenticator setup key')).toHaveCount(0)
    await expectWhiteEditorControls(page.locator('main'))
    expect(await page.evaluate(() => window.fixtureCalls.filter(call => call.name === 'unenroll').map(call => call.args))).toEqual([{ factorId: 'unverified-fixture-factor' }])
})

test('MFA glass verification keeps native keyboard submit and disables duplicate pending attempts', async ({ page }) => {
    await fixture(page, '/dashboard/security')
    await page.getByRole('button', { name: 'Set up authenticator', exact: true }).click()
    const code = page.getByLabel('Six-digit authenticator code', { exact: true })
    await code.fill('123456')
    await expect(page.getByRole('button', { name: 'Verify and continue', exact: true })).toHaveAttribute('type', 'submit')
    await expectWhiteEditorControls(page.locator('main'))
    await page.evaluate(() => { window.fixtureMode = 'hold' })
    await code.press('Enter')
    await expect(page.getByRole('button', { name: 'Checking…', exact: true })).toBeDisabled()
    expect(await page.evaluate(() => window.fixtureCalls.filter(call => call.name === 'challengeAndVerify').map(call => call.args))).toEqual([{ factorId: 'unverified-fixture-factor', code: '123456' }])
    await expect(page.getByRole('button', { name: 'Sign out other sessions', exact: true })).toBeDisabled()
})


test('password-link verification outages leave a retry action instead of an endless spinner', async ({ page }) => {
    await fixture(page, '/set-password', 'throw')
    await expect(page.getByRole('alert')).toContainText('secure link could not be checked')
    await page.evaluate(() => { window.fixtureMode = 'ok' })
    await page.getByRole('button', { name: 'Retry secure link', exact: true }).click()
    await expect(page.getByLabel('New password', { exact: true })).toBeVisible()
    await expect(page.getByRole('alert')).toHaveCount(0)
})

for (const path of ['/set-password', '/dashboard/security']) test(`${path} read stalls end at the UI deadline and offer explicit recovery`, async ({ page }) => {
    await page.clock.install()
    await fixture(page, path, 'hold')
    // React effects may start after addScriptTag resolves, especially in
    // WebKit. Advance from the actual held read, not from the render request.
    await expect.poll(() => page.evaluate(() => window.fixtureCalls.map(call => call.name))).toEqual(path === '/set-password' ? ['getUser'] : ['listFactors', 'getAuthenticatorAssuranceLevel'])
    await page.clock.fastForward(8100)
    if (path === '/set-password') {
        await expect(page.getByRole('alert')).toContainText('secure link could not be checked')
        await page.evaluate(() => { window.fixtureMode = 'ok' })
        await page.getByRole('button', { name: 'Retry secure link', exact: true }).click()
        await expect(page.getByLabel('New password', { exact: true })).toBeVisible()
    } else {
        await expect(page.getByText('Security settings could not be loaded. Reload to retry.')).toBeVisible()
        await expect(page.getByRole('button', { name: 'Set up authenticator', exact: true })).toBeDisabled()
        await page.evaluate(() => { window.fixtureMode = 'ok' })
        await page.getByRole('button', { name: 'Retry security settings', exact: true }).click()
        await expect(page.getByRole('button', { name: 'Set up authenticator', exact: true })).toBeEnabled()
    }
})
