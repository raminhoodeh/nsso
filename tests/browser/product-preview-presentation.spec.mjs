import { test as base, expect } from '@playwright/test'
import { build } from 'esbuild'
import { compile } from '@tailwindcss/node'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { expectOpaqueLightPanel, minimumTextContrast } from './helpers/light-panel-assertions.mjs'
import { skyThemePlugin } from './helpers/sky-theme-plugin.mjs'

const root = fileURLToPath(new URL('../../', import.meta.url))
const productId = '33333333-3333-4333-8333-333333333333'
let bundle, css
const needsSoftwareWebGL = process.platform === 'linux'
const renderingByPage = new WeakMap()

// Software-GPU metrology only: Vanta's volumetric shader can submit frames much
// faster than pinned SwiftShader completes them. Keep one unchanged full-scene
// draw in flight, skipping redundant submissions from the still-live vendor RAF
// until its real GPU fence signals. This measures completed work, not FPS or
// unchanged submission cadence; it never treats callbacks as GPU completion.
// This wraps the constructor before Vanta's first draw; vendor bytes, shader,
// geometry, physical drawing-buffer size and the normal-motion loop are intact.
const softwareCloudCompletionFence = `
;(() => {
    if (!window.fixtureFenceSoftwareCloudFrames) return;
    const Three = window.THREE, OriginalRenderer = Three.WebGLRenderer;
    window.fixtureCloudCompletions = new WeakMap();
    window.fixtureCloudCompletionRecords = [];
    Three.WebGLRenderer = new Proxy(OriginalRenderer, {
        construct(Target, args, NewTarget) {
            const owner = window.VANTA?.current;
            const renderer = Reflect.construct(Target, args, NewTarget);
            if (owner?.el !== document.getElementById('vanta-bg')) return renderer;
            const context = renderer.getContext();
            if (typeof context.fenceSync !== 'function' || typeof context.getBufferSubData !== 'function') throw new Error('The software completion fixture requires actual WebGL2');
            const record = { submitted: 0, completed: 0, lost: 0, errors: [], widths: [], heights: [], pixels: [], durations: [], polls: 0, backpressured: 0, maxInFlight: 0, createdSyncs: 0, deletedSyncs: 0, createdBuffers: 0, deletedBuffers: 0, disposed: false };
            window.fixtureCloudCompletions.set(renderer, record);
            window.fixtureCloudCompletionRecords.push(record);
            const originalRender = renderer.render, originalDispose = renderer.dispose, pixel = new Uint8Array(4);
            let pending = null, pixelBuffer = null;
            const withPixelBuffer = operation => {
                const previous = context.getParameter(context.PIXEL_PACK_BUFFER_BINDING);
                try { context.bindBuffer(context.PIXEL_PACK_BUFFER, pixelBuffer); return operation(); }
                finally { context.bindBuffer(context.PIXEL_PACK_BUFFER, previous); }
            };
            renderer.dispose = function (...disposeArgs) {
                try {
                    if (!record.disposed) {
                        record.disposed = true;
                        try {
                            if (pending) { const retiring = pending; pending = null; context.deleteSync(retiring.sync); record.deletedSyncs++; }
                        } finally {
                            if (pixelBuffer) { const retiring = pixelBuffer; pixelBuffer = null; context.deleteBuffer(retiring); record.deletedBuffers++; }
                        }
                    }
                } finally {
                    // The fixture's additional GPU objects must never prevent
                    // the real production Three renderer cleanup from running.
                    originalDispose.apply(this, disposeArgs);
                }
            };
            renderer.render = function (...renderArgs) {
                if (owner.renderer !== renderer) throw new Error('GPU completion fence must belong only to the owned Vanta renderer');
                if (record.disposed) throw new Error('The owned source rendered after disposal');
                if (context.isContextLost()) { record.lost++; throw new Error('The owned source context was lost'); }
                if (pending) {
                    record.polls++;
                    const status = context.clientWaitSync(pending.sync, 0, 0);
                    if (status === context.TIMEOUT_EXPIRED) { record.backpressured++; return; }
                    if (status !== context.ALREADY_SIGNALED && status !== context.CONDITION_SATISFIED) throw new Error('The owned source GPU fence failed');
                    withPixelBuffer(() => context.getBufferSubData(context.PIXEL_PACK_BUFFER, 0, pixel));
                    const error = context.getError();
                    record.errors.push(error);
                    if (context.isContextLost() || error !== context.NO_ERROR) throw new Error('The owned source GPU readback did not complete successfully');
                    record.completed++;
                    record.widths.push(pending.width);
                    record.heights.push(pending.height);
                    record.pixels.push([...pixel]);
                    record.durations.push(performance.now() - pending.began);
                    context.deleteSync(pending.sync); record.deletedSyncs++;
                    pending = null;
                }
                const began = performance.now();
                record.submitted++;
                const result = originalRender.apply(this, renderArgs);
                if (!pixelBuffer) {
                    pixelBuffer = context.createBuffer();
                    if (!pixelBuffer) throw new Error('The owned source pixel buffer was unavailable');
                    record.createdBuffers++;
                    withPixelBuffer(() => context.bufferData(context.PIXEL_PACK_BUFFER, 4, context.STREAM_READ));
                }
                // Capture this exact draw before preserveDrawingBuffer=false
                // presentation can clear its framebuffer. Read into a PBO, not
                // a JS array, so the browser main thread never waits on shader work.
                withPixelBuffer(() => context.readPixels(0, 0, 1, 1, context.RGBA, context.UNSIGNED_BYTE, 0));
                const sync = context.fenceSync(context.SYNC_GPU_COMMANDS_COMPLETE, 0);
                if (!sync) throw new Error('The owned source GPU fence was unavailable');
                record.createdSyncs++;
                pending = { sync, began, width: context.drawingBufferWidth, height: context.drawingBufferHeight };
                record.maxInFlight = Math.max(record.maxInFlight, record.submitted - record.completed);
                context.flush();
                return result;
            };
            return renderer;
        },
    });
})();
`

// Match the existing real-Vanta geometry suite: CI has no hardware GPU, so
// select ANGLE's actual software renderer rather than its platform default.
// WebKit retains its own renderer and never receives Chromium-only switches.
const test = base.extend({
    launchOptions: async ({ browserName }, provide) => {
        await provide(browserName === 'chromium' && needsSoftwareWebGL ? {
            args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
        } : {})
    },
})

test.beforeEach(async ({ browserName }, testInfo) => {
    // The integrated fixture compiles Vanta's initial cloud shader, then real
    // product Tahoe programs across route cycles, releasing the cloud canvas
    // on product pages and restoring it only for the excluded profile preview.
    // The pinned amd64 image completed those assertions in 64 seconds under CPU
    // emulation, so bound this software-only fixture at 75 seconds, not the suite.
    // Hardware Chrome/WebKit retain their normal 30-second test deadline.
    if (browserName === 'chromium' && needsSoftwareWebGL) testInfo.setTimeout(75_000)
})

test.afterEach(async ({ page }, testInfo) => {
    let cleanup = { complete: true }
    if (page && !page.isClosed()) {
        let cleanupDeadline
        try {
            cleanup = await Promise.race([
                page.evaluate(() => {
                    window.fixtureUnmount?.()
                    return document.getElementById('root')?.childElementCount === 0 && !document.querySelector('#vanta-bg canvas')
                }).then(complete => ({ complete }), error => ({ complete: false, reason: error.message })),
                new Promise(resolve => { cleanupDeadline = setTimeout(() => resolve({ complete: false, reason: 'React scene cleanup exceeded five seconds' }), 5_000) }),
            ])
        } finally { clearTimeout(cleanupDeadline) }
    }
    const measurements = renderingByPage.get(page)
    if (measurements && (testInfo.status !== testInfo.expectedStatus || !cleanup.complete)) {
        await testInfo.attach('product-rendering-diagnostics', { body: Buffer.from(JSON.stringify({ ...measurements, cleanup })), contentType: 'application/json' })
    }
    // Preserve the original failure, but never silently pass a successful case
    // whose graphics scene failed to release before the next context starts.
    if (testInfo.status === testInfo.expectedStatus) expect(cleanup.complete, JSON.stringify(cleanup)).toBe(true)
})

// Real product rendering, real Tahoe provider/surfaces and the pinned Vanta
// assets run together. Only account/data and Next's router are synthetic.
test.beforeAll(async () => {
    const files = [
        'src/app/products/[id]/page.tsx', 'src/components/VantaBackground.tsx',
        'src/components/providers/NSSOTahoeGlassEnvironment.tsx', 'src/components/providers/TahoeGlassProvider.tsx',
        'src/components/ui/PreviewCheckoutButton.tsx', 'src/components/ui/PayPalSmartButton.tsx', 'src/components/ui/light-panel.ts', 'src/components/ui/LightButton.tsx', 'src/components/ui/light-button-styles.ts',
        'src/components/ui/GlassButton.tsx', 'src/components/ui/tahoe-glass/TahoeGlassSurface.tsx',
        'src/components/ui/apple-tahoe-liquid-glass-button.tsx', 'src/components/ui/tahoe-glass/NativeGlassLens.tsx',
        'src/components/ui/experimental/liquid-glass-candidate.tsx',
    ]
    const candidates = files.flatMap(file => [...readFileSync(root + file, 'utf8').matchAll(/["'`]([^"'`\n]+)["'`]/g)].flatMap(match => match[1].split(/\s+/)))
    const compiler = await compile(readFileSync(root + 'src/app/globals.css', 'utf8'), { base: root + 'src/app', onDependency() {} })
    css = compiler.build(candidates)
    const result = await build({ absWorkingDir: root, bundle: true, write: false, platform: 'browser', format: 'iife', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"test"' },
        plugins: [skyThemePlugin, { name: 'product-presentation-fixture', setup(builder) {
            builder.onResolve({ filter: /^(?:next\/(?:navigation|image|link)|@\/lib\/supabase\/(?:client|public)|@\/components\/providers\/UserProvider)$/ }, args => ({ path: args.path, namespace: 'fixture' }))
            builder.onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => ({ loader: 'tsx', resolveDir: root, contents:
                path === 'next/navigation' ? `import{useSyncExternalStore}from'react';export const usePathname=()=>useSyncExternalStore(window.fixtureSubscribe,()=>new URL(window.fixturePath,'https://nsso.test').pathname),useParams=()=>({id:'${productId}'}),useRouter=()=>window.fixtureRouter,useSearchParams=()=>new URLSearchParams(window.fixturePreview?'preview=true':'');`
                    : path === 'next/image' ? 'export default({fill,priority,...props})=><img {...props} style={fill?{position:"absolute",inset:0,width:"100%",height:"100%"}:undefined}/>;'
                        : path === 'next/link' ? 'export default({children,...props})=><a {...props}>{children}</a>;'
                            : path.endsWith('UserProvider') ? 'export const useUser=()=>({user:null,loading:false,error:null});'
                                : path.endsWith('/public') ? 'export const createPublicReadClient=()=>window.fixturePublic;'
                                    : 'export const createClient=()=>{throw new Error("No authenticated client is allowed in this public fixture")};' }))
        } }], stdin: { resolveDir: root, loader: 'tsx', contents: `
            import React,{useSyncExternalStore}from'react';import{createRoot}from'react-dom/client';
            import Product from'./src/app/products/[id]/page';import Environment from'./src/components/providers/NSSOTahoeGlassEnvironment';import{UIProvider}from'./src/components/providers/UIProvider';import{useTahoeGlassControls}from'./src/components/providers/TahoeGlassProvider';import{TahoeGlassSurface}from'./src/components/ui/tahoe-glass/TahoeGlassSurface';
            window.fixturePath=window.fixtureInitialPath||'/preview';window.fixturePreview=false;const listeners=new Set();window.fixtureSubscribe=fn=>{listeners.add(fn);return()=>listeners.delete(fn)};
            window.fixtureNavigate=(path,preview=false)=>{window.fixturePath=path;window.fixturePreview=preview;listeners.forEach(fn=>fn())};window.fixtureRouter={push:path=>window.fixtureNavigate(path),back:()=>window.fixtureNavigate('/preview')};
            const product={id:'${productId}',user_id:'11111111-1111-4111-8111-111111111111',name:'Portfolio review',headline:'Your next chapter starts here',tagline:'A thoughtful review of your story',intro_text:'A synthetic offering used to verify product presentation.',price:'GBP 35',description:'A synthetic review',benefits:['Practical feedback on your portfolio'],testimonials:[{name:'Fixture customer',text:'Clear and useful guidance.'}],video_url:'',image_url:'/fixture-product.svg',purchase_link:'https://seller.example.test/pay',purchase_link_active:true,paypal_active:true,sales_page_published:true,value_proposition:'One personal portfolio review, with clear next steps and helpful written feedback.',payment_config:{version:1,kind:'payment-form',action:'https://www.paypal.com/ncp/payment/AB12CD34EF56G',fields:[],label:'Buy Now'}};
            const result=data=>({select(){return this},eq(){return this},abortSignal(){return this},single(){return Promise.resolve({data,error:null})},then(resolve,reject){return Promise.resolve({data,error:null}).then(resolve,reject)}});
            window.fixturePublic={rpc(){return{abortSignal:async()=>{await new Promise(resolve=>setTimeout(resolve,100));return{data:product,error:null}}}},from(table){return result(table==='users'?{username:'fixture-seller'}:[])}};
            function SourceControls(){const controls=useTahoeGlassControls();React.useLayoutEffect(()=>{window.fixtureSourceControls=controls},[controls]);return null}
            function App(){const path=useSyncExternalStore(window.fixtureSubscribe,()=>window.fixturePath);return <UIProvider><Environment><SourceControls/>{path.startsWith('/products/')?<Product/>:<main style={{position:'relative',padding:40,color:'white',minHeight:2400}}><h1>Fixture profile</h1><button style={{padding:20}} onClick={()=>window.fixtureNavigate('/products/${productId}')}>Open fixture offering</button>{path!=='/preview'&&<TahoeGlassSurface data-testid="fixture-static-glass" variant="card" tone="light" semanticTint="dark" semanticTintOpacity={.38} style={{marginTop:100,padding:24,maxWidth:500}}>Readable static-background glass</TahoeGlassSurface>}</main>}</Environment></UIProvider>};
            const fixtureRoot=createRoot(document.getElementById('root'));let mounted=true;window.fixtureUnmount=()=>{if(mounted){mounted=false;fixtureRoot.unmount()}};fixtureRoot.render(<App/>);
        ` } })
    bundle = result.outputFiles[0].text
})

async function mount(page, { initialPath = '/preview', expectVanta = true, reducedMotion = 'reduce' } = {}) {
    const errors = [], unexpected = [], requests = [], consoleMessages = []
    const measurements = { renderer: null, sourceFramesAtStart: 0, checkpoints: [], consoleMessages }
    renderingByPage.set(page, measurements)
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', message => consoleMessages.push(`${message.type()}: ${message.text()}`))
    const completeSoftwareCloudFrames = needsSoftwareWebGL && page.context().browser()?.browserType().name() === 'chromium' && reducedMotion === 'no-preference' && expectVanta
    await page.emulateMedia({ reducedMotion })
    await page.addInitScript(enabled => { window.fixtureFenceSoftwareCloudFrames = enabled }, completeSoftwareCloudFrames)
    await page.addInitScript(() => {
        const request = window.requestAnimationFrame.bind(window), cancel = window.cancelAnimationFrame.bind(window)
        const pending = new Map()
        window.fixtureFrameMetrics = { scheduled: 0, vantaScheduled: 0, vantaPending: () => [...pending.values()].filter(Boolean).length }
        window.requestAnimationFrame = callback => {
            const vanta = new Error().stack?.includes('/vendor/vanta-') ?? false
            window.fixtureFrameMetrics.scheduled++
            if (vanta) window.fixtureFrameMetrics.vantaScheduled++
            const id = request(timestamp => { pending.delete(id); callback(timestamp) })
            pending.set(id, vanta)
            return id
        }
        window.cancelAnimationFrame = id => { pending.delete(id); cancel(id) }
    })
    await page.route('**/*', async route => {
        const url = new URL(route.request().url())
        requests.push(url.pathname)
        if (url.origin !== 'https://nsso.test') { unexpected.push(url.href); return route.abort() }
        if (url.pathname === '/fixture.js') return route.fulfill({ contentType: 'application/javascript', body: bundle })
        if (url.pathname === '/fixture.css') return route.fulfill({ contentType: 'text/css', body: css })
        if (url.pathname.startsWith('/vendor/')) {
            const vendor = readFileSync(root + 'public' + url.pathname, 'utf8')
            return route.fulfill({ contentType: 'application/javascript', body: vendor + (url.pathname.includes('/three-') ? softwareCloudCompletionFence : '') })
        }
        if (url.pathname === '/assets/backgrounds/nsso-deck-blue.webp') return route.fulfill({ contentType: 'image/webp', body: readFileSync(root + 'public' + url.pathname) })
        if (url.pathname === '/guaranteed-logo.png') return route.fulfill({ contentType: 'image/png', body: readFileSync(root + 'public/guaranteed-logo.png') })
        if (url.pathname === '/fixture-product.svg') return route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><rect width="600" height="600" fill="#2e596d"/><circle cx="300" cy="250" r="130" fill="#d8b79b"/><text x="300" y="490" text-anchor="middle" fill="white" font-size="42">Portfolio review</text></svg>' })
        if (url.pathname === '/presentation-fixture') return route.fulfill({ contentType: 'text/html', body: `<meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/fixture.css"><div id="root"></div><script>window.fixtureInitialPath=${JSON.stringify(initialPath)}</script><script src="/fixture.js"></script>` })
        unexpected.push(url.href)
        return route.abort()
    })
    await page.goto('https://nsso.test/presentation-fixture')
    if (!expectVanta) {
        await expect(page.locator('[data-nsso-deck-background="true"]')).toHaveCount(1)
        await page.waitForFunction(() => {
            const image = new Image(); image.src = '/assets/backgrounds/nsso-deck-blue.webp'
            return image.complete && image.naturalWidth > 0
        })
        return { errors, unexpected, requests, measurements }
    }
    if (completeSoftwareCloudFrames) {
        // One startup RPC observes actual completed source work, captures its
        // resources and records diagnostics. Separate metadata RPCs would let
        // this intentionally live software loop perform several more costly
        // full-scene draws before Playwright can deliver the user's click.
        let readinessDeadline
        let startup
        try {
            startup = await Promise.race([
                page.evaluate(async () => {
                    for (;;) {
                        const effect = window.VANTA?.current
                        const renderer = effect?.renderer
                        const canvas = document.querySelector('#vanta-bg canvas')
                        const record = renderer && window.fixtureCloudCompletions?.get(renderer)
                        if (canvas?.width > 0 && canvas?.height > 0 && renderer?.domElement === canvas && renderer.info.render.calls > 0 && record?.completed >= 3) {
                            const context = renderer.getContext()
                            const debug = context.getExtension('WEBGL_debug_renderer_info')
                            window.fixtureCanvas = canvas
                            window.fixtureInitialEffect = effect
                            window.fixtureInitialRenderer = renderer
                            window.fixtureInitialContext = context
                            window.fixtureInitialDisposeCalls = 0
                            const dispose = renderer.dispose.bind(renderer)
                            renderer.dispose = () => { window.fixtureInitialDisposeCalls++; return dispose() }
                            return {
                                renderer: { available: !context.isContextLost(), version: context.getParameter(context.VERSION), renderer: context.getParameter(debug ? debug.UNMASKED_RENDERER_WEBGL : context.RENDERER) },
                                canvasCount: document.querySelectorAll('#vanta-bg canvas').length,
                                completedCloudWork: { ...record, rendererFrames: renderer.info.render.frame,
                                    drawingBuffer: { width: canvas.width, height: canvas.height },
                                    host: { width: effect.el.offsetWidth, height: effect.el.offsetHeight },
                                    devicePixelRatio, shaderScale: effect.scale,
                                    pendingRAF: window.fixtureFrameMetrics.vantaPending(),
                                    vantaScheduled: window.fixtureFrameMetrics.vantaScheduled,
                                    media: matchMedia('(prefers-reduced-motion: reduce)').matches },
                            }
                        }
                        await new Promise(requestAnimationFrame)
                    }
                }),
                new Promise((_, reject) => { readinessDeadline = setTimeout(() => reject(new Error('Software cloud source did not complete three actual frames within the existing 15-second startup deadline')), 15_000) }),
            ])
        } finally { clearTimeout(readinessDeadline) }
        expect(startup.canvasCount).toBe(1)
        expect(startup.renderer.available, JSON.stringify(startup.renderer)).toBe(true)
        expect(startup.renderer.version).toBeTruthy()
        expect(startup.renderer.renderer).toBeTruthy()
        expect(startup.renderer.version).toContain('WebGL 2')
        expect(startup.renderer.renderer).toContain('SwiftShader')
        measurements.renderer = startup.renderer
        measurements.sourceFramesAtStart = startup.completedCloudWork.rendererFrames
        measurements.completedSourceWork = startup.completedCloudWork
        return { errors, unexpected, requests, measurements }
    }
    const renderer = await page.evaluate(() => {
        const canvas = document.createElement('canvas')
        const gl = canvas.getContext('webgl2') || canvas.getContext('webgl')
        if (!gl) return { available: false, userAgent: navigator.userAgent }
        const debug = gl.getExtension('WEBGL_debug_renderer_info')
        const result = { available: true, version: gl.getParameter(gl.VERSION), renderer: gl.getParameter(debug ? debug.UNMASKED_RENDERER_WEBGL : gl.RENDERER) }
        gl.getExtension('WEBGL_lose_context')?.loseContext()
        return result
    })
    measurements.renderer = renderer
    expect(renderer.available, JSON.stringify({ renderer, errors, consoleMessages })).toBe(true)
    try {
        // Bound initial software shader compilation without retrying a broken
        // assertion or permitting a static/no-WebGL substitute to pass.
        await expect(page.locator('#vanta-bg canvas')).toHaveCount(1, { timeout: 15_000 })
        await page.waitForFunction(() => {
            const canvas = document.querySelector('#vanta-bg canvas')
            const sourceRenderer = window.VANTA?.current?.renderer
            return canvas?.width > 0 && canvas?.height > 0 && sourceRenderer?.domElement === canvas && sourceRenderer.info.render.calls > 0
        }, null, { timeout: 15_000 })
    } catch (error) {
        throw new Error(`${error.message}\nProduct scene startup: ${JSON.stringify({ renderer, errors, consoleMessages })}`)
    }
    await page.evaluate(() => {
        window.fixtureCanvas = document.querySelector('#vanta-bg canvas')
        window.fixtureInitialEffect = window.VANTA.current
        window.fixtureInitialRenderer = window.VANTA.current.renderer
        window.fixtureInitialContext = window.fixtureInitialRenderer.getContext()
        window.fixtureInitialDisposeCalls = 0
        const dispose = window.fixtureInitialRenderer.dispose.bind(window.fixtureInitialRenderer)
        window.fixtureInitialRenderer.dispose = () => { window.fixtureInitialDisposeCalls++; return dispose() }
    })
    measurements.sourceFramesAtStart = await page.evaluate(() => window.VANTA.current.renderer.info.render.frame)
    return { errors, unexpected, requests, measurements }
}

async function sourceFrames(page) { return page.evaluate(() => window.VANTA.current.renderer.info.render.frame) }
async function expectBlueBackground(page) {
    const { data } = await sharp(await page.screenshot()).extract({ left: 4, top: 40, width: 1, height: 1 }).raw().toBuffer({ resolveWithObject: true })
    expect(data[2]).toBeGreaterThan(data[0] + 8)
    expect(data[1]).toBeGreaterThan(data[0] + 5)
}

test('cold tool routes decode the real grain asset without loading clouds or running a cloud frame loop', async ({ page }, testInfo) => {
    const { errors, unexpected, requests, measurements } = await mount(page, { initialPath: '/earnings', expectVanta: false, reducedMotion: 'no-preference' })
    const staticRoutes = [
        '/earnings', '/deity', '/news/feed', '/admin', '/products/' + productId,
        '/dashboard', '/dashboard?view=profile', '/dashboard?view=my-nsso', '/dashboard?view=earnings',
        '/dashboard/security', '/dashboard/products/' + productId + '/creator',
        '/reset-password', '/set-password', '/ramin/privacy',
    ]
    for (const path of staticRoutes) {
        await page.evaluate(path => window.fixtureNavigate(path), path)
        await expect(page.locator('[data-nsso-deck-background="true"]')).toHaveCount(1)
        await expect(page.locator('#vanta-bg')).toHaveCount(0)
        await expect(page.locator('[data-tahoe-glass-provider]')).toHaveAttribute('data-tahoe-glass-source', /nsso-deck-blue/)
        await expect(page.locator('[data-tahoe-glass-provider]')).toHaveAttribute('data-tahoe-material-family', 'supplied')
    }
    const decoded = await page.evaluate(async () => {
        const image = new Image(); image.src = '/assets/backgrounds/nsso-deck-blue.webp'; await image.decode()
        return { width: image.naturalWidth, height: image.naturalHeight }
    })
    expect(decoded).toEqual({ width: 1920, height: 1360 })
    const glass = page.getByTestId('fixture-static-glass')
    await expect(glass).toBeVisible()
    await expect(glass).toHaveAttribute('data-tahoe-optical-engine', 'supplied-shared')
    await expect(glass).toHaveAttribute('data-tahoe-material-implementation', 'supplied-original')
    await expect(glass).not.toHaveAttribute('data-tahoe-chromium-optics')
    await expect(glass.locator(':scope > [data-supplied-glass-layer="coat"]')).toHaveCount(1)
    await expect(glass.locator(':scope > [data-supplied-glass-layer="rim"]')).toHaveCount(1)
    const glassIsReady = () => glass.evaluate(element => element.dataset.tahoeGlassMeasured === 'true')
    await expect.poll(glassIsReady).toBe(true)
    await glass.scrollIntoViewIfNeeded()
    await page.setViewportSize({ width: page.viewportSize().width, height: page.viewportSize().height - 72 })
    await expect(glass).toBeVisible()
    await expect.poll(glassIsReady).toBe(true)
    await page.evaluate(() => scrollTo(0, 0))
    await expectBlueBackground(page)
    // Grain must survive the actual CSS cover scaling, not merely appear in a
    // source-file assertion or be replaced by an equivalent flat blue swatch.
    const patch = await sharp(await page.screenshot()).extract({ left: 4, top: 40, width: 32, height: 32 }).raw().toBuffer({ resolveWithObject: true })
    const blue = Array.from({ length: 32 * 32 }, (_, index) => patch.data[index * patch.info.channels + 2])
    const mean = blue.reduce((sum, value) => sum + value, 0) / blue.length
    const deviation = Math.sqrt(blue.reduce((sum, value) => sum + (value - mean) ** 2, 0) / blue.length)
    expect(deviation).toBeGreaterThan(0.2)
    const frames = await page.evaluate(async () => {
        const samples = []
        for (let i = 0; i < 30; i++) {
            await new Promise(requestAnimationFrame)
            samples.push(getComputedStyle(document.querySelector('[data-tahoe-glass-viewport] > div')).backgroundColor)
        }
        return { backgrounds: [...new Set(samples)], vantaSchedules: window.fixtureFrameMetrics.vantaScheduled, vantaPending: window.fixtureFrameMetrics.vantaPending() }
    })
    expect(frames).toEqual({ backgrounds: ['rgb(67, 98, 140)'], vantaSchedules: 0, vantaPending: 0 })
    expect(requests.filter(path => /\/vendor\/(?:three|vanta)/.test(path))).toEqual([])
    expect(requests.some(path => path.includes('siri-gradient'))).toBe(false)
    measurements.checkpoints.push({ stage: 'cold-static-normal-motion', ...decoded, renderedBlueGrainDeviation: deviation, ...frames })
    await testInfo.attach('static-background-performance', { body: Buffer.from(JSON.stringify(measurements.checkpoints)), contentType: 'application/json' })
    await page.screenshot({ path: testInfo.outputPath('deck-blue-static-glass.png') })
    expect(errors).toEqual([])
    expect(unexpected).toEqual([])
})

test('homepage, authentication and preview or public profile routes retain their existing cloud source', async ({ page }) => {
    const { errors, unexpected, requests } = await mount(page)
    for (const path of ['/', '/sign-in', '/sign-up', '/preview', '/fixture-seller']) {
        await page.evaluate(path => window.fixtureNavigate(path), path)
        await expect(page.locator('[data-nsso-deck-background="true"]')).toHaveCount(0)
        await expect(page.locator('#vanta-bg canvas')).toHaveCount(1)
        await expect(page.locator('[data-tahoe-glass-provider]')).toHaveAttribute('data-tahoe-glass-source', /vanta-clouds/)
        await expect(page.locator('[data-tahoe-glass-provider]')).toHaveAttribute('data-tahoe-material-family', 'supplied')
        expect(await page.evaluate(() => window.fixtureCanvas === document.querySelector('#vanta-bg canvas'))).toBe(true)
    }
    expect(requests.filter(path => path === '/assets/backgrounds/nsso-deck-blue.webp')).toEqual([])
    expect(errors).toEqual([])
    expect(unexpected).toEqual([])
})

test('profile-to-product transition releases the cloud renderer for deck blue and restores preview safely', async ({ page, browserName }, testInfo) => {
    // Two moving-cloud mounts and two real-renderer disposals need a finite
    // graphics budget beyond one page load; per-assert deadlines stay bounded.
    test.setTimeout(60_000)
    const paintDeadline = browserName === 'chromium' && needsSoftwareWebGL ? 15_000 : 5_000
    const { errors, unexpected, requests, measurements } = await test.step('Mount the real moving profile scene', () => mount(page, { reducedMotion: 'no-preference' }))
    const softwareCompletion = browserName === 'chromium' && needsSoftwareWebGL
    let normalMotionDraws, completedCloudWork
    if (softwareCompletion) {
        // Three completed full-resolution cloud draws are stronger evidence of
        // real software-rendered motion than twelve arbitrary RAF submissions.
        // Keep normal motion and the vendor loop running until the actual click.
        completedCloudWork = measurements.completedSourceWork
        normalMotionDraws = completedCloudWork.rendererFrames
        expect(completedCloudWork.completed).toBeGreaterThanOrEqual(3)
        expect(completedCloudWork.submitted).toBeGreaterThanOrEqual(completedCloudWork.completed)
        expect(completedCloudWork.submitted).toBeLessThanOrEqual(completedCloudWork.completed + 1)
        expect(completedCloudWork.maxInFlight).toBe(1)
        expect(completedCloudWork.lost).toBe(0)
        expect([...new Set(completedCloudWork.errors)]).toEqual([0])
        expect(completedCloudWork.media).toBe(false)
        expect(completedCloudWork.pendingRAF).toBe(1)
        expect(completedCloudWork.devicePixelRatio).toBe(1)
        expect(completedCloudWork.shaderScale).toBe(1)
        expect(completedCloudWork.drawingBuffer).toEqual({ width: Math.max(200, completedCloudWork.host.width), height: Math.max(200, completedCloudWork.host.height) })
        expect([...new Set(completedCloudWork.widths)]).toEqual([completedCloudWork.drawingBuffer.width])
        expect([...new Set(completedCloudWork.heights)]).toEqual([completedCloudWork.drawingBuffer.height])
        expect(completedCloudWork.pixels.every(pixel => pixel[3] === 255)).toBe(true)
        await testInfo.attach('software-source-completed-work', { body: Buffer.from(JSON.stringify({ renderer: measurements.renderer, ...completedCloudWork })), contentType: 'application/json' })
    } else {
        normalMotionDraws = await page.evaluate(async () => {
            const initial = window.VANTA.current.renderer.info.render.frame
            for (let i = 0; i < 12; i++) await new Promise(requestAnimationFrame)
            return window.VANTA.current.renderer.info.render.frame - initial
        })
    }
    expect(normalMotionDraws).toBeGreaterThanOrEqual(3)
    expect(softwareCompletion ? completedCloudWork.vantaScheduled : await page.evaluate(() => window.fixtureFrameMetrics.vantaScheduled)).toBeGreaterThanOrEqual(3)
    measurements.checkpoints.push({ stage: 'excluded-preview-normal-motion', observedAnimationTicks: softwareCompletion ? undefined : 12,
        cloudDraws: normalMotionDraws, completedCloudWork })
    await test.step('Navigate from the moving profile to the first product', async () => {
        await page.getByRole('button', { name: 'Open fixture offering', exact: true }).click()
        await expect(page.getByRole('heading', { name: 'Your next chapter starts here', exact: true })).toBeVisible({ timeout: paintDeadline })
    })
    const support = page.locator('[data-product-purchase-support]:visible')
    await expect(support).toHaveCount(1)
    await support.scrollIntoViewIfNeeded()
    const textColor = await support.evaluate(element => {
        const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1
        const context = canvas.getContext('2d'), style = getComputedStyle(element)
        const paint = color => { context.clearRect(0, 0, 1, 1); context.fillStyle = color; context.fillRect(0, 0, 1, 1); return [...context.getImageData(0, 0, 1, 1).data] }
        return { actual: paint(style.color), expected: paint(style.getPropertyValue('--color-slate-950')) }
    })
    expect(textColor.actual).toEqual(textColor.expected)
    expect(textColor.actual[3]).toBe(255)
    expect(await minimumTextContrast(support)).toBeGreaterThanOrEqual(4.5)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await expect(page.locator('[data-product-purchase-card^="primary-"] form:visible')).toHaveCount(1)
    await expect(page.locator('form:visible')).toHaveCount(page.viewportSize().width < 1024 ? 2 : 1)
    await expect(page.locator('#vanta-bg canvas')).toHaveCount(0)
    await expect(page.locator('[data-nsso-deck-background="true"]')).toHaveCount(1)
    await expect.poll(() => page.evaluate(() => window.fixtureFrameMetrics.vantaPending())).toBe(0)
    expect(await page.evaluate(() => window.fixtureInitialEffect.renderer === null)).toBe(true)
    // The test deliberately retains this renderer for inspection, preventing
    // normal garbage collection. Verify resource disposal, not a synchronous
    // driver context loss which production navigation must not force.
    expect(await page.evaluate(() => ({ calls: window.fixtureInitialDisposeCalls, attached: window.fixtureCanvas.isConnected, ...window.fixtureInitialRenderer.info.memory, programs: window.fixtureInitialRenderer.info.programs.length }))).toEqual({ calls: 1, attached: false, geometries: 0, textures: 0, programs: 0 })
    if (softwareCompletion) {
        const released = await page.evaluate(() => { const record = window.fixtureCloudCompletions.get(window.fixtureInitialRenderer); return { disposed: record.disposed, createdBuffers: record.createdBuffers, deletedBuffers: record.deletedBuffers, createdSyncs: record.createdSyncs, deletedSyncs: record.deletedSyncs } })
        expect(released).toMatchObject({ disposed: true, createdBuffers: 1, deletedBuffers: 1 })
        expect(released.deletedSyncs).toBe(released.createdSyncs)
    }
    const framesAfterNavigation = await page.evaluate(() => window.fixtureInitialRenderer.info.render.frame)
    measurements.checkpoints.push({ stage: 'first-product-static', frames: framesAfterNavigation })

    const frames = await page.evaluate(async () => {
        const samples = []
        for (let i = 0; i < 20; i++) {
            await new Promise(requestAnimationFrame)
            const scene = document.querySelector('[data-tahoe-glass-viewport] > div')
            samples.push(getComputedStyle(scene).backgroundColor)
        }
        return samples
    })
    expect([...new Set(frames)]).toEqual(['rgb(67, 98, 140)'])
    // Sampling real animation ticks must not advance the released cloud scene.
    expect(await page.evaluate(() => window.fixtureInitialRenderer.info.render.frame)).toBe(framesAfterNavigation)
    expect(requests.some(path => path.includes('siri-gradient'))).toBe(false)
    await page.screenshot({ path: testInfo.outputPath('product-blue-background.png') })
    await expectBlueBackground(page)
    await test.step('Return to the profile and paint a fresh moving cloud scene', async () => {
        await page.getByRole('button', { name: 'Back to Profile', exact: true }).click()
        await expect(page.locator('[data-nsso-deck-background="true"]')).toHaveCount(0)
        await expect(page.locator('#vanta-bg canvas')).toHaveCount(1, { timeout: paintDeadline })
        await page.waitForFunction(() => window.VANTA.current?.renderer?.info.render.calls > 0 && (!window.fixtureFenceSoftwareCloudFrames || window.fixtureCloudCompletions.get(window.VANTA.current.renderer)?.completed >= 1), null, { timeout: paintDeadline })
    })
    expect(await page.evaluate(() => window.fixtureCanvas !== document.querySelector('#vanta-bg canvas'))).toBe(true)
    await page.evaluate(() => {
        window.fixtureReturnedRenderer = window.VANTA.current.renderer
        window.fixtureReturnedContext = window.fixtureReturnedRenderer.getContext()
        window.fixtureReturnedDisposeCalls = 0
        const dispose = window.fixtureReturnedRenderer.dispose.bind(window.fixtureReturnedRenderer)
        window.fixtureReturnedRenderer.dispose = () => { window.fixtureReturnedDisposeCalls++; return dispose() }
    })
    expect(await page.evaluate(() => window.fixtureReturnedContext !== window.fixtureInitialContext && !window.fixtureReturnedContext.isContextLost())).toBe(true)
    await test.step('Reopen the product, verify deck blue and release the returned renderer', async () => {
        await page.getByRole('button', { name: 'Open fixture offering', exact: true }).click()
        await expect(page.getByRole('heading', { name: 'Your next chapter starts here', exact: true })).toBeVisible({ timeout: paintDeadline })
        await expect(page.locator('#vanta-bg canvas')).toHaveCount(0)
        await expect(page.locator('[data-nsso-deck-background="true"]')).toHaveCount(1)
        await expect.poll(() => page.evaluate(() => window.fixtureFrameMetrics.vantaPending())).toBe(0)
        expect(await page.evaluate(() => ({ calls: window.fixtureReturnedDisposeCalls, attached: window.fixtureReturnedRenderer.domElement.isConnected, ...window.fixtureReturnedRenderer.info.memory, programs: window.fixtureReturnedRenderer.info.programs.length }))).toEqual({ calls: 1, attached: false, geometries: 0, textures: 0, programs: 0 })
    })
    if (softwareCompletion) {
        const released = await page.evaluate(() => { const record = window.fixtureCloudCompletions.get(window.fixtureReturnedRenderer); return { disposed: record.disposed, createdBuffers: record.createdBuffers, deletedBuffers: record.deletedBuffers, createdSyncs: record.createdSyncs, deletedSyncs: record.deletedSyncs } })
        expect(released).toMatchObject({ disposed: true, createdBuffers: 1, deletedBuffers: 1 })
        expect(released.deletedSyncs).toBe(released.createdSyncs)
    }
    expect(errors).toEqual([])
    expect(unexpected).toEqual([])
    await testInfo.attach('cloud-renderer-release-performance', { body: Buffer.from(JSON.stringify(measurements.checkpoints)), contentType: 'application/json' })
})

test('source frame demand, native resize and real context recovery preserve the blue scene', async ({ page, browserName }) => {
    const paintDeadline = browserName === 'chromium' && needsSoftwareWebGL ? 15_000 : 5_000
    const { errors, unexpected } = await mount(page)
    const framesBeforeResize = await sourceFrames(page)
    // A real native viewport resize clears Vanta's buffer. A paused source must
    // repaint afterwards, even when no WebGL lens currently reads that buffer.
    const viewport = page.viewportSize()
    await page.setViewportSize({ width: viewport.width, height: viewport.height - 64 })
    await expect.poll(() => sourceFrames(page), { timeout: paintDeadline }).toBeGreaterThan(framesBeforeResize)
    await expectBlueBackground(page)

    if (browserName === 'chromium') {
        await page.evaluate(() => {
            window.fixtureOwnedCopies = 0
            window.stopFixtureOwnedReader = window.fixtureSourceControls.subscribeOwnedSceneAfterRender(() => window.fixtureOwnedCopies++)
            window.fixtureSourceControls.requestRender('fixture-owned-reader')
        })
        await expect.poll(() => page.evaluate(() => window.fixtureOwnedCopies), { timeout: paintDeadline }).toBeGreaterThan(0)
        await page.evaluate(async () => { window.stopFixtureOwnedReader(); await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame) })
        const beforeLayoutOnlyWork = await sourceFrames(page)
        await page.evaluate(async () => {
            for (let i = 0; i < 10; i++) window.fixtureSourceControls.requestRender('fixture-layout-only')
            await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame)
        })
        expect(await sourceFrames(page)).toBe(beforeLayoutOnlyWork)

        // Exercise a real GPU context restoration, not a synthetic DOM event.
        await page.evaluate(() => {
            const canvas = window.fixtureCanvas
            window.fixtureContextRestored = false
            window.fixtureRestoredDraws = 0
            const effect = window.VANTA.current, afterRender = effect.afterRender
            effect.afterRender = (...args) => { afterRender?.(...args); if (window.fixtureContextRestored) window.fixtureRestoredDraws++ }
            canvas.addEventListener('webglcontextrestored', () => { window.fixtureContextRestored = true }, { once: true })
            window.fixtureContextExtension = window.VANTA.current.renderer.getContext().getExtension('WEBGL_lose_context')
            if (!window.fixtureContextExtension) throw new Error('The test renderer must support context-loss recovery')
            window.fixtureContextExtension.loseContext()
        })
        await page.waitForFunction(() => window.VANTA.current.renderer.getContext().isContextLost(), null, { timeout: paintDeadline })
        await page.evaluate(() => window.fixtureContextExtension.restoreContext())
        await page.waitForFunction(() => window.fixtureContextRestored && window.fixtureRestoredDraws > 0 && window.VANTA.current.renderer.info.render.calls > 0, null, { timeout: paintDeadline })
        await expectBlueBackground(page)
        expect(await page.evaluate(() => window.fixtureCanvas === document.querySelector('#vanta-bg canvas'))).toBe(true)
        // Switching back to normal motion must restart the real animation,
        // independently of layout notifications or framebuffer subscribers.
        await page.evaluate(() => {
            window.fixtureNormalMotionDraws = 0
            const unsubscribe = window.fixtureSourceControls.subscribeOwnedSceneAfterRender(() => {
                const renderer = window.VANTA.current?.renderer
                if (renderer?.domElement === window.fixtureCanvas || !(renderer?.info.render.frame >= 3)) return
                window.fixtureNormalMotionDraws = renderer.info.render.frame
                // The vendor schedules its next frame after this callback.
                // Unmount in a microtask after that stack completes so React's
                // real effect cleanup can cancel the newly scheduled frame.
                queueMicrotask(() => { unsubscribe(); window.fixtureUnmount() })
            })
        })
        await page.emulateMedia({ reducedMotion: 'no-preference' })
        await page.waitForFunction(() => window.fixtureNormalMotionDraws >= 3 && document.getElementById('root').childElementCount === 0, null, { timeout: paintDeadline })
        await expect(page.locator('#vanta-bg canvas')).toHaveCount(0)
    }
    expect(errors).toEqual([])
    expect(unexpected).toEqual([])
})

test('styled preview explains a keyboard checkout attempt without starting a payment or showing a top banner', async ({ page, browserName }, testInfo) => {
    const paintDeadline = browserName === 'chromium' && needsSoftwareWebGL ? 15_000 : 5_000
    const { errors, unexpected, requests } = await mount(page)
    await page.evaluate(id => window.fixtureNavigate('/products/' + id, true), productId)
    await expect(page.getByRole('heading', { name: 'Your next chapter starts here', exact: true })).toBeVisible({ timeout: paintDeadline })
    await expect(page.getByRole('status')).toHaveCount(0)
    await expect(page.getByText('Draft preview — checkout is disabled.', { exact: true })).toHaveCount(0)
    const primary = page.locator('[data-product-purchase-card^="primary-"]').filter({ visible: true })
    const paypal = primary.getByRole('button', { name: 'Buy via PayPal', exact: true })
    const purchase = primary.getByRole('button', { name: 'View purchase page', exact: true })
    const [paypalBox, purchaseBox] = await Promise.all([paypal.boundingBox(), purchase.boundingBox()])
    expect(Math.abs(paypalBox.width - 240)).toBeLessThanOrEqual(.05)
    expect(Math.abs(purchaseBox.width - paypalBox.width)).toBeLessThanOrEqual(.05)
    expect(Math.abs(purchaseBox.x - paypalBox.x)).toBeLessThanOrEqual(.05)
    await expect(paypal).toHaveCSS('white-space', 'nowrap')
    await paypal.press('Enter')
    const notice = page.getByRole('status')
    await expect(notice).toHaveText('Checkout is disabled during profile preview')
    await expectOpaqueLightPanel(page, notice)
    expect(await minimumTextContrast(notice.locator('span'))).toBeGreaterThanOrEqual(4.5)
    await expect(paypal).toHaveAttribute('aria-describedby', await notice.getAttribute('id'))
    await expect(page.locator('form')).toHaveCount(0)
    await expect(page.locator('a[href="https://seller.example.test/pay"]')).toHaveCount(0)
    await expect(purchase).toBeEnabled()
    expect(requests.some(path => path.includes('/sdk/js'))).toBe(false)
    await page.screenshot({ path: testInfo.outputPath('product-preview-checkout-notice.png') })
    if (page.viewportSize().width < 1024) {
        const closing = page.locator('[data-product-purchase-card="closing-mobile"]')
        await expect(closing).toBeVisible()
        await closing.getByRole('button', { name: 'Buy via PayPal', exact: true }).press('Enter')
        await expect(closing.getByRole('status')).toHaveText('Checkout is disabled during profile preview')
        await expect(page.locator('form')).toHaveCount(0)
        await expect(page.locator('a[href="https://seller.example.test/pay"]')).toHaveCount(0)
    }
    expect(errors).toEqual([])
    expect(unexpected).toEqual([])
})
