'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, type ReactNode } from 'react'

/* -------------------------------------------------------------------------- */
/* One link, every side of you: a phone that changes as you tap or swipe.      */
/* -------------------------------------------------------------------------- */

const LAYERS = [
    { key: 'home', label: 'Homepage', line: 'A home on the internet that looks like you made it on purpose.' },
    { key: 'links', label: 'Link in bio', line: 'Every account, one tap away, as quiet gold icons.' },
    { key: 'resume', label: 'Résumé', line: 'Roles and qualifications you can swipe through, not scroll past.' },
    { key: 'shop', label: 'Shop', line: 'Sell your book, your time or your table, straight from your profile.' },
] as const
type LayerKey = typeof LAYERS[number]['key']

function PhoneScreen({ layer }: { layer: LayerKey }) {
    return (
        <div className="nsso-phone-screen" data-layer={layer}>
            <div className="nsso-phone-top">
                <span className="nsso-phone-avatar" />
                <div className="min-w-0">
                    <p className="nsso-phone-name">Alexandra Reyes</p>
                    <p className="nsso-phone-sub">Founder · New York</p>
                </div>
            </div>
            <div className="nsso-phone-layer" data-for="home">
                <div className="nsso-phone-card"><span className="nsso-phone-chip" /><span>Founding member</span><span>No. 007</span></div>
                <p className="nsso-phone-bio">Investor in hospitality brands. Previously built two restaurant groups.</p>
            </div>
            <div className="nsso-phone-layer" data-for="links">
                <div className="nsso-phone-icons">{Array.from({ length: 6 }, (_, i) => <span key={i} />)}</div>
                <div className="nsso-phone-row">Reyes Capital <b>→</b></div>
                <div className="nsso-phone-row">The Long Table <b>→</b></div>
            </div>
            <div className="nsso-phone-layer" data-for="resume">
                <div className="nsso-phone-swipe">
                    <div><b>Founder</b><span>Reyes Capital</span><span>2019 to now</span></div>
                    <div><b>Co-founder</b><span>Table Group</span><span>2012 to 2019</span></div>
                </div>
            </div>
            <div className="nsso-phone-layer" data-for="shop">
                <div className="nsso-phone-swipe">
                    <div><span className="nsso-phone-art" /><b>The Long Table</b><span className="nsso-phone-price">$48</span></div>
                    <div><span className="nsso-phone-art" /><b>Private dinner</b><span className="nsso-phone-price">$2,500</span></div>
                </div>
            </div>
            <span className="nsso-phone-url">NSSO.ME/ALEXANDRA</span>
        </div>
    )
}

export function HomeLayers() {
    const [active, setActive] = useState<LayerKey>('home')
    const [paused, setPaused] = useState(false)
    const touchX = useRef<number | null>(null)
    const index = LAYERS.findIndex(layer => layer.key === active)

    useEffect(() => {
        if (paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
        const timer = window.setInterval(() => {
            setActive(current => LAYERS[(LAYERS.findIndex(layer => layer.key === current) + 1) % LAYERS.length].key)
        }, 3600)
        return () => window.clearInterval(timer)
    }, [paused])

    const choose = (key: LayerKey) => { setPaused(true); setActive(key) }
    const step = (direction: 1 | -1) => choose(LAYERS[(index + direction + LAYERS.length) % LAYERS.length].key)

    return (
        <section data-home-layers="true" aria-labelledby="home-layers-title" className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-8 lg:py-28">
            <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-20">
                <div className="text-center lg:text-left">
                    <p className="nsso-eyebrow">ONE LINK</p>
                    <h2 id="home-layers-title" className="nsso-display mt-3 text-[2.5rem] leading-[1.05] sm:text-6xl">Every side of you.</h2>
                    <p className="mx-auto mt-5 max-w-md text-base leading-relaxed text-[#B9B1A1] lg:mx-0 lg:text-lg">Your homepage, link in bio, résumé and shop, in one beautiful profile at nsso.me/you.</p>
                    <div role="tablist" aria-label="What your profile does" className="mt-8 flex flex-wrap justify-center gap-2 lg:justify-start">
                        {LAYERS.map(layer => (
                            <button
                                key={layer.key}
                                type="button"
                                role="tab"
                                id={`home-layer-${layer.key}`}
                                aria-selected={active === layer.key}
                                aria-controls="home-layer-panel"
                                onClick={() => choose(layer.key)}
                                className="nsso-layer-tab"
                            >
                                {layer.label}
                            </button>
                        ))}
                    </div>
                    <p id="home-layer-panel" role="tabpanel" aria-labelledby={`home-layer-${active}`} aria-live="polite" className="mx-auto mt-6 min-h-[3.5rem] max-w-md text-[15px] leading-relaxed text-[#ECE5D6] lg:mx-0">
                        {LAYERS[index].line}
                    </p>
                </div>
                <div
                    className="nsso-phone mx-auto"
                    onPointerEnter={() => setPaused(true)}
                    onTouchStart={event => { touchX.current = event.touches[0]?.clientX ?? null; setPaused(true) }}
                    onTouchEnd={event => {
                        const start = touchX.current
                        const end = event.changedTouches[0]?.clientX
                        touchX.current = null
                        if (start === null || end === undefined || Math.abs(end - start) < 40) return
                        step(end < start ? 1 : -1)
                    }}
                    aria-hidden="true"
                >
                    <span className="nsso-phone-notch" />
                    <PhoneScreen layer={active} />
                    <div className="nsso-phone-dots">{LAYERS.map(layer => <span key={layer.key} data-on={layer.key === active || undefined} />)}</div>
                </div>
            </div>
        </section>
    )
}

/* -------------------------------------------------------------------------- */
/* Deity builds it while you watch: a short conversation that plays once.      */
/* -------------------------------------------------------------------------- */

function useSeenOnce<T extends Element>() {
    const ref = useRef<T | null>(null)
    const [seen, setSeen] = useState(false)
    useEffect(() => {
        const element = ref.current
        if (!element) return
        if (!('IntersectionObserver' in window)) { setSeen(true); return }
        const observer = new IntersectionObserver(entries => {
            if (entries.some(entry => entry.isIntersecting)) { setSeen(true); observer.disconnect() }
        }, { threshold: 0.35 })
        observer.observe(element)
        return () => observer.disconnect()
    }, [])
    return [ref, seen] as const
}

const DEITY_LINES: { from: 'you' | 'deity'; text: ReactNode }[] = [
    { from: 'you', text: 'Here’s my CV. Make me look good.' },
    { from: 'deity', text: <>Done. Added <b>6 roles</b>, <b>3 projects</b> and your MBA. Want your book in the shop?</> },
    { from: 'you', text: 'Yes, and link my Instagram.' },
    { from: 'deity', text: <>Your book is live at <b>$48</b> and Instagram is on your profile. You’re at <b>92%</b>.</> },
]

export function HomeDeityDemo() {
    const [ref, seen] = useSeenOnce<HTMLDivElement>()
    return (
        <section data-home-deity="true" aria-labelledby="home-deity-title" className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-8 lg:py-28">
            <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-20">
                <div ref={ref} data-playing={seen || undefined} className="nsso-deity-demo order-2 lg:order-1">
                    <ol className="space-y-3" aria-label="Example conversation with Deity">
                        {DEITY_LINES.map((line, i) => (
                            <li key={i} data-from={line.from} style={{ animationDelay: `${300 + i * 900}ms` }} className="nsso-deity-bubble">
                                {line.from === 'deity' && <span className="nsso-deity-mark" aria-hidden="true">D</span>}
                                <span>{line.text}</span>
                            </li>
                        ))}
                    </ol>
                    <div className="nsso-deity-meter" aria-hidden="true">
                        <svg viewBox="0 0 44 44" className="h-11 w-11 -rotate-90">
                            <circle cx="22" cy="22" r="19" className="nsso-deity-track" />
                            <circle cx="22" cy="22" r="19" pathLength={100} className="nsso-deity-fill" />
                        </svg>
                        <div><b>Profile strength</b><span>92% · Almost legendary</span></div>
                    </div>
                </div>
                <div className="order-1 text-center lg:order-2 lg:text-left">
                    <p className="nsso-eyebrow">MEET DEITY</p>
                    <h2 id="home-deity-title" className="nsso-display mt-3 text-[2.5rem] leading-[1.05] sm:text-6xl">It builds while you watch.</h2>
                    <p className="mx-auto mt-5 max-w-md text-base leading-relaxed text-[#B9B1A1] lg:mx-0 lg:text-lg">Drop in a CV or a LinkedIn PDF and talk to Deity, your profile assistant. Every change lands on your page as you speak, and you can undo any of it.</p>
                </div>
            </div>
        </section>
    )
}

/* -------------------------------------------------------------------------- */
/* Your circle: a card that turns over to show the QR you share in person.     */
/* -------------------------------------------------------------------------- */

// A decorative, deterministic QR-like pattern (not a scannable code).
const QR_CELLS: Array<[number, number]> = (() => {
    const out: Array<[number, number]> = []
    let seed = 7
    for (let y = 0; y < 21; y++) {
        for (let x = 0; x < 21; x++) {
            const finder = (x < 7 && y < 7) || (x > 13 && y < 7) || (x < 7 && y > 13)
            if (finder) continue
            seed = (seed * 9301 + 49297) % 233280
            if (seed / 233280 > 0.52) out.push([x, y])
        }
    }
    return out
})()

function QrPattern() {
    const cells: ReactNode[] = QR_CELLS.map(([x, y]) => <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" />)
    const finder = (fx: number, fy: number) => (
        <g key={`${fx}-${fy}`}>
            <rect x={fx} y={fy} width="7" height="7" />
            <rect x={fx + 1} y={fy + 1} width="5" height="5" className="nsso-qr-gap" />
            <rect x={fx + 2} y={fy + 2} width="3" height="3" />
        </g>
    )
    return <svg viewBox="-1 -1 23 23" className="h-full w-full" aria-hidden="true">{cells}{finder(0, 0)}{finder(14, 0)}{finder(0, 14)}</svg>
}

export function HomeCircle() {
    const [flipped, setFlipped] = useState(false)
    return (
        <section data-home-circle="true" aria-labelledby="home-circle-title" className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-8 lg:py-28">
            <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-20">
                <div className="text-center lg:text-left">
                    <p className="nsso-eyebrow">MY NSSO</p>
                    <h2 id="home-circle-title" className="nsso-display mt-3 text-[2.5rem] leading-[1.05] sm:text-6xl">Your circle, kept close.</h2>
                    <p className="mx-auto mt-5 max-w-md text-base leading-relaxed text-[#B9B1A1] lg:mx-0 lg:text-lg">Meet someone worth remembering? Turn your card over, they scan it, and you both remember where and when you met. Search everyone on nsso by name, role or company.</p>
                </div>
                <button
                    type="button"
                    onClick={() => setFlipped(value => !value)}
                    aria-pressed={flipped}
                    aria-label={flipped ? 'Turn the card back to the front' : 'Turn the card over to see its QR code'}
                    className="nsso-flip mx-auto w-full max-w-[380px]"
                    data-flipped={flipped || undefined}
                >
                    <span className="nsso-flip-inner">
                        <span className="nsso-flip-face nsso-private-card">
                            <span className="flex items-baseline gap-2"><span className="text-[19px] font-semibold text-[#F5EFE3]">nsso</span><span className="nsso-private-gold-text text-[10px] font-semibold tracking-[0.3em]">MEMBER</span></span>
                            <span className="nsso-private-card-name block text-[28px] text-[#F5EFE3]">Ramin Hoodeh</span>
                            <span className="nsso-flip-hint">Tap to turn over</span>
                        </span>
                        <span className="nsso-flip-face nsso-flip-back nsso-private-card">
                            <span className="nsso-flip-qr"><QrPattern /></span>
                            <span className="nsso-private-gold-text text-[10.5px] font-semibold tracking-[0.2em]">NSSO.ME/RAMIN</span>
                        </span>
                    </span>
                </button>
            </div>
        </section>
    )
}

/* -------------------------------------------------------------------------- */
/* Closing call to action.                                                     */
/* -------------------------------------------------------------------------- */

export function HomeFinale({ signedIn }: { signedIn: boolean }) {
    return (
        <section data-home-finale="true" aria-labelledby="home-finale-title" className="mx-auto w-full max-w-4xl px-5 pb-10 pt-16 text-center sm:px-8 lg:pt-24">
            <div className="nsso-finale-rule mx-auto" aria-hidden="true" />
            <h2 id="home-finale-title" className="nsso-display mt-10 text-[2.6rem] leading-[1.05] sm:text-6xl">Claim your name<br />before someone else does.</h2>
            <div className="mt-10 flex flex-col items-center justify-center gap-4 sm:flex-row">
                <a href={signedIn ? '/dashboard' : '#mint-your-card'} data-home-create-profile="true" className="nsso-mint-cta inline-flex items-center justify-center">
                    {signedIn ? 'Open my nsso' : 'Mint your card'}
                </a>
                <Link href="/ramin" className="nsso-ghost-cta inline-flex items-center justify-center">See a real profile</Link>
            </div>
            <footer data-home-contact="true" className="mt-20 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[13px] text-[#8F8778]">
                <span>© {new Date().getFullYear()} nsso</span>
                <span aria-hidden="true">·</span>
                <a href="https://www.instagram.com/ramin.nsso" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center hover:text-[#D9B46A]">Instagram</a>
                <span aria-hidden="true">·</span>
                <a href="https://wa.link/gh1dhy" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center hover:text-[#D9B46A]">WhatsApp</a>
            </footer>
        </section>
    )
}
