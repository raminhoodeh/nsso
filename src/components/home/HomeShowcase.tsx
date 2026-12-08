'use client'

import Link from 'next/link'
import { CalendarDays, Instagram, Linkedin, Mail, MessageCircle, Music2 } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'

/* -------------------------------------------------------------------------- */
/* One link, every side of you: a phone that changes as you tap or swipe.      */
/* -------------------------------------------------------------------------- */

const LAYERS = [
    { key: 'home', label: 'Home', line: 'A home on the internet that looks like you made it on purpose.' },
    { key: 'links', label: 'Links', line: 'Every account, one tap away, as quiet gold icons.' },
    { key: 'resume', label: 'Résumé', line: 'Roles and qualifications you can swipe through, not scroll past.' },
    { key: 'shop', label: 'Shop', line: 'Sell your book, your time or your table, straight from your profile.' },
    { key: 'concierge', label: 'Concierge', line: 'Ask for the table, the suite or the car. Deity and our concierge team handle the rest.' },
] as const
type LayerKey = typeof LAYERS[number]['key']

// Ramin's real profile (nsso.me/ramin) is the homepage example: his own photo,
// links, roles, projects and shop, as they appear on his page.
const STORAGE = 'https://ymckairbwictbfsfpqzt.supabase.co/storage/v1/object/public'
const RAMIN_PHOTO = `${STORAGE}/avatars/43b7d922-a559-4432-9eaa-89241fac64d1/avatar/c44c6153-1202-402f-be59-316f2f24e82f.jpg`
const RAMIN = {
    projects: [
        { name: 'Pay Rent via Credit Card', meta: 'Bayut · dubizzle', image: `${STORAGE}/portfolio-assets/43b7d922-a559-4432-9eaa-89241fac64d1/project/68e65309-9bf4-4365-8190-7672aa1fc69a.jpg` },
        { name: 'Qadam', meta: 'AI hedge fund team', image: `${STORAGE}/portfolio-assets/43b7d922-a559-4432-9eaa-89241fac64d1/project/30936f92-3017-487e-b1ae-97906e01e0fe.jpg` },
        { name: 'Dreamsea', meta: 'Dream journal app', image: `${STORAGE}/portfolio-assets/projects/1776445931778-i8q1j8.jpg` },
    ],
    links: ['Portfolio', 'Book', 'AI Product Course', 'TEDx Talk', 'Book a call'],
    roles: [
        { role: 'AI Product Manager', org: 'Bayut', when: '2026 to now' },
        { role: 'Product Manager', org: 'Side.inc', when: '2025' },
        { role: 'Product Manager', org: 'Perkbox Vivup', when: '2023 to 2024' },
        { role: 'MSc Environmental Technology', org: 'Imperial College London', when: '2017' },
    ],
    shop: [
        { name: 'The Proposition', price: '£11.99', image: `${STORAGE}/portfolio-assets/products/1767046831320-4bg79i.jpg` },
        { name: 'AI Product Course', price: '£14', image: `${STORAGE}/portfolio-assets/products/1767049194808-e6m2yn.jpg` },
        { name: 'LLM Context Database', price: '£27', image: `${STORAGE}/portfolio-assets/products/1776275561169-n72uqe.jpg` },
        { name: 'The Meaning of Life', price: '£12', image: `${STORAGE}/portfolio-assets/products/1767047862617-347t9k.jpg` },
    ],
}

function LayerIcon({ layer }: { layer: LayerKey }) {
    const paths: Record<LayerKey, ReactNode> = {
        home: <><path d="M4 11.5 12 5l8 6.5" /><path d="M6.5 10v9h11v-9" /></>,
        links: <><path d="M10 14a4 4 0 0 0 5.7 0l2.6-2.6a4 4 0 0 0-5.7-5.7L11.5 6.8" /><path d="M14 10a4 4 0 0 0-5.7 0l-2.6 2.6a4 4 0 0 0 5.7 5.7l1.1-1.1" /></>,
        resume: <><rect x="6" y="4" width="12" height="16" rx="2" /><path d="M9 9h6M9 12.5h6M9 16h3.5" /></>,
        shop: <><path d="M6 8h12l-1 12H7L6 8Z" /><path d="M9.5 8a2.5 2.5 0 0 1 5 0" /></>,
        concierge: <><path d="M4.5 17h15" /><path d="M6 17a6 6 0 0 1 12 0" /><path d="M12 9V7.5M10.5 7.5h3" /></>,
    }
    return <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[layer]}</svg>
}

function PhoneScreen({ layer }: { layer: LayerKey }) {
    return (
        <div className="nsso-phone-screen" data-layer={layer}>
            <div className="nsso-phone-top">
                <img className="nsso-phone-avatar object-cover" src={RAMIN_PHOTO} alt="" loading="lazy" decoding="async" />
                <div className="min-w-0">
                    <p className="nsso-phone-name">Ramin Hoodeh</p>
                    <p className="nsso-phone-sub">AI Product Manager &amp; Instructor | Fiction Author</p>
                </div>
            </div>
            <div className="nsso-phone-icons">
                <MessageCircle size={12} /><Linkedin size={12} /><Instagram size={12} /><Music2 size={12} /><Mail size={12} /><CalendarDays size={12} />
            </div>
            <div className="nsso-phone-layer" data-for="home">
                <p className="nsso-phone-bio">AI Product Manager in payments, embedded finance and applied AI. Teaches AI product online, and built a dream interpretation app.</p>
                <p className="nsso-phone-label">PROJECTS</p>
                <div className="nsso-phone-swipe">
                    {RAMIN.projects.map(project => (
                        <div key={project.name}><img className="nsso-phone-art" src={project.image} alt="" loading="lazy" decoding="async" /><b>{project.name}</b><span>{project.meta}</span></div>
                    ))}
                </div>
            </div>
            <div className="nsso-phone-layer" data-for="links">
                {RAMIN.links.map(link => <div key={link} className="nsso-phone-row">{link} <b>→</b></div>)}
            </div>
            <div className="nsso-phone-layer" data-for="resume">
                <p className="nsso-phone-label">EXPERIENCE · 10 ROLES</p>
                {RAMIN.roles.map(item => (
                    <div key={item.role + item.org} className="nsso-phone-role"><b>{item.role}</b><span>{item.org} · {item.when}</span></div>
                ))}
            </div>
            <div className="nsso-phone-layer" data-for="shop">
                <div className="nsso-phone-shop">
                    {RAMIN.shop.map(item => (
                        <div key={item.name}><img src={item.image} alt="" loading="lazy" decoding="async" /><b>{item.name}</b><span className="nsso-phone-price">{item.price}</span></div>
                    ))}
                </div>
            </div>
            <div className="nsso-phone-layer" data-for="concierge">
                <p className="nsso-phone-ask">Dinner for four tonight, somewhere quiet.</p>
                <div className="nsso-phone-booked">
                    <span className="nsso-phone-booked-tag">CONFIRMED</span>
                    <b>Private room · 8:30 PM</b>
                    <span>Car collects you at 8:05</span>
                </div>
            </div>
            <span className="nsso-phone-url">NSSO.ME/RAMIN</span>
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
                    <p className="mx-auto mt-5 max-w-md text-base leading-relaxed text-[#B9B1A1] lg:mx-0 lg:text-lg">Your homepage, link in bio, résumé, shop and concierge, in one profile at nsso.me/you.</p>
                    <div role="tablist" aria-label="What your profile does" className="nsso-layer-tabs mx-auto mt-8 lg:mx-0">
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
                                <LayerIcon layer={layer.key} />
                                <span>{layer.label}</span>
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
/* nsso Private teaser: what membership unlocks.                               */
/* -------------------------------------------------------------------------- */

const ACCESS = [
    { key: 'dining', title: 'Restaurants', line: 'The table everyone wants, tonight.', icon: <><path d="M7 3v7a2 2 0 0 0 2 2v9" /><path d="M11 3v7a2 2 0 0 1-2 2" /><path d="M9 3v5" /><path d="M16.5 21V3c-1.9 1.3-3 3.6-3 6.5V13h3" /></> },
    { key: 'hotels', title: 'Hotels', line: 'Suites, upgrades and late checkouts, quietly arranged.', icon: <><path d="M3 18V8" /><path d="M3 14h18v4" /><path d="M21 14v-2a3 3 0 0 0-3-3h-7v5" /><circle cx="7" cy="11" r="1.6" /></> },
    { key: 'cars', title: 'Cars', line: 'Chauffeurs and supercars, waiting at the door.', icon: <><path d="M4 15.5V13l2-4.5h12l2 4.5v2.5" /><path d="M3.5 15.5h17v2.5h-17z" /><circle cx="7.5" cy="18.5" r="1.5" /><circle cx="16.5" cy="18.5" r="1.5" /><path d="M6.5 12.5h11" /></> },
    { key: 'events', title: 'Events', line: 'Front row, backstage and the room after.', icon: <><path d="M4 8.5a2 2 0 0 0 0 4V17h16v-4.5a2 2 0 0 0 0-4V7H4z" /><path d="M14 7v10" strokeDasharray="1.6 2" /></> },
]

export function HomeConcierge() {
    return (
        <section data-home-concierge="true" aria-labelledby="home-concierge-title" className="relative mx-auto w-full max-w-6xl px-5 py-20 sm:px-8 lg:py-28">
            <div className="text-center">
                <p className="nsso-eyebrow">NSSO PRIVATE</p>
                <h2 id="home-concierge-title" className="nsso-display mt-3 text-[2.5rem] leading-[1.05] sm:text-6xl">Doors, quietly opened.</h2>
                <p className="mx-auto mt-5 max-w-lg text-base leading-relaxed text-[#B9B1A1] lg:text-lg">Ask Deity for the reservation. Our concierge team makes it happen. Members only.</p>
            </div>
            <ul className="nsso-access-grid mt-12">
                {ACCESS.map(item => (
                    <li key={item.key} className="nsso-access-tile" data-access={item.key}>
                        <span className="nsso-access-lock">MEMBERS</span>
                        <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="nsso-access-icon">{item.icon}</svg>
                        <h3 className="nsso-display mt-6 text-[1.65rem] leading-none">{item.title}</h3>
                        <p className="mt-2 text-[13.5px] leading-snug text-[#B9B1A1]">{item.line}</p>
                    </li>
                ))}
            </ul>
            <div className="mt-10 flex flex-col items-center gap-3">
                <a href="#mint-your-card" data-home-waitlist="true" className="nsso-ghost-cta inline-flex items-center justify-center">Join the founding waitlist</a>
                <p className="text-[12px] tracking-[0.08em] text-[#8F8778]">Opening to founding members in 2027.</p>
            </div>
        </section>
    )
}

/* -------------------------------------------------------------------------- */
/* Closing footer. Mint your card above it is the last call to action.         */
/* -------------------------------------------------------------------------- */

export function HomeFinale({ signedIn }: { signedIn: boolean }) {
    return (
        <section data-home-finale="true" aria-label="nsso" className="mx-auto w-full max-w-4xl px-5 pb-10 pt-6 text-center sm:px-8">
            <div className="nsso-finale-rule mx-auto" aria-hidden="true" />
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                <Link href={signedIn ? '/dashboard' : '/sign-in'} className="nsso-ghost-cta inline-flex items-center justify-center">{signedIn ? 'Open my nsso' : 'Members sign in'}</Link>
                <Link href="/ramin" className="nsso-ghost-cta inline-flex items-center justify-center">See a member</Link>
            </div>
            <footer data-home-contact="true" className="mt-14 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[13px] text-[#8F8778]">
                <span>© {new Date().getFullYear()} nsso</span>
                <span aria-hidden="true">·</span>
                <a href="https://www.instagram.com/ramin.nsso" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center hover:text-[#D9B46A]">Instagram</a>
                <span aria-hidden="true">·</span>
                <a href="https://wa.link/gh1dhy" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center hover:text-[#D9B46A]">WhatsApp</a>
            </footer>
        </section>
    )
}
