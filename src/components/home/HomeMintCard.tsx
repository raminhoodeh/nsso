'use client'

import { useEffect, useId, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { NSSO_SITE_THEME } from '@/lib/site-theme'
import { useRouter } from 'next/navigation'
import { useUser } from '@/components/providers/UserProvider'
import { validateProfileUsername } from '@/lib/profile-username'

const DRAFT_KEY = 'nsso-profile-name-draft'

/** "Troy Cooke" -> "troycooke": the profile address a typed name suggests. */
export function slugFromName(name: string): string {
    // Drop accents by code point (a regex range here would hold raw combining marks).
    const plain = Array.from(name.normalize('NFKD')).filter(char => { const code = char.charCodeAt(0); return code < 0x300 || code > 0x36f }).join('')
    return plain.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 30)
}

type Status =
    | { kind: 'idle' }
    | { kind: 'invalid'; message: string }
    | { kind: 'checking' }
    | { kind: 'available' }
    | { kind: 'taken'; message: string }
    | { kind: 'error' }

/**
 * Home page "Mint your card": type your name and watch your own black and gold
 * nsso card appear, tilt it in the light, see if nsso.me/yourname is free, then
 * carry the name into sign-up.
 */
export default function HomeMintCard() {
    const router = useRouter()
    const { user } = useUser()
    const id = useId()
    const [name, setName] = useState('')
    const [status, setStatus] = useState<Status>({ kind: 'idle' })
    const stageRef = useRef<HTMLDivElement | null>(null)
    const slug = slugFromName(name)

    useEffect(() => {
        if (!slug) { setStatus({ kind: 'idle' }); return }
        const validated = validateProfileUsername(slug)
        if ('error' in validated) {
            setStatus(slug.length < 3 ? { kind: 'idle' } : { kind: 'invalid', message: validated.error })
            return
        }
        setStatus({ kind: 'checking' })
        const controller = new AbortController()
        const timer = window.setTimeout(() => {
            fetch(`/api/check-username?username=${encodeURIComponent(validated.username)}`, { cache: 'no-store', signal: controller.signal })
                .then(async response => {
                    const result = await response.json().catch(() => null)
                    if (!response.ok || !result) throw new Error('availability')
                    setStatus(result.available === true
                        ? { kind: 'available' }
                        : { kind: 'taken', message: result.reason || 'Taken. Try adding a middle name or initial.' })
                })
                .catch(error => { if (error?.name !== 'AbortError') setStatus({ kind: 'error' }) })
        }, 450)
        return () => { window.clearTimeout(timer); controller.abort() }
    }, [slug])

    const tilt = (event: ReactPointerEvent<HTMLDivElement>) => {
        const stage = stageRef.current
        if (!stage || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
        const box = stage.getBoundingClientRect()
        const x = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width))
        const y = Math.min(1, Math.max(0, (event.clientY - box.top) / box.height))
        stage.style.setProperty('--mint-ry', `${(x - 0.5) * 18}deg`)
        stage.style.setProperty('--mint-rx', `${(0.5 - y) * 14}deg`)
        stage.style.setProperty('--mint-mx', `${x * 100}%`)
        stage.style.setProperty('--mint-my', `${y * 100}%`)
        stage.dataset.tilting = 'true'
    }
    const settle = () => {
        const stage = stageRef.current
        if (!stage) return
        stage.style.removeProperty('--mint-ry')
        stage.style.removeProperty('--mint-rx')
        delete stage.dataset.tilting
    }

    const makeItReal = (event: React.FormEvent) => {
        event.preventDefault()
        if (status.kind !== 'available') return
        try { sessionStorage.setItem(DRAFT_KEY, slug) } catch { /* Optional draft persistence. */ }
        router.push(user ? `/dashboard?claim=${encodeURIComponent(slug)}` : `/sign-up?name=${encodeURIComponent(slug)}`)
    }

    const displayName = name.trim()
    const statusText = status.kind === 'checking' ? `Checking nsso.me/${slug}…`
        : status.kind === 'available' ? `nsso.me/${slug} is yours to claim`
            : status.kind === 'taken' ? status.message
                : status.kind === 'invalid' ? status.message
                    : status.kind === 'error' ? 'We could not check that name just now. Try again in a moment.'
                        : 'Type your name to mint your card'

    return (
        <section id="mint-your-card" data-home-mint="true" aria-labelledby={`${id}-title`} className={`nsso-mint mx-auto w-full max-w-5xl scroll-mt-24 px-5 pb-16 pt-8 sm:px-8 lg:pb-24 lg:pt-12`}>
            <div aria-hidden="true" className="nsso-mint-divider mx-auto mb-16 lg:mb-20" />
            <div className="nsso-mint-grid grid items-center gap-8 lg:gap-x-16 lg:gap-y-0">
                <div
                    ref={stageRef}
                    onPointerMove={tilt}
                    onPointerLeave={settle}
                    onPointerUp={settle}
                    className="nsso-mint-stage mx-auto w-full max-w-[420px] [grid-area:card]"
                >
                    <div
                        role="img"
                        aria-label={displayName ? `Your nsso card for ${displayName}, nsso.me/${slug}` : 'Your nsso card, waiting for your name'}
                        className="nsso-private-card nsso-mint-card relative w-full overflow-hidden rounded-[22px] px-6 py-5 sm:px-7 sm:py-6"
                    >
                        <span aria-hidden="true" className="nsso-mint-glare" />
                        <div aria-hidden="true" className="relative z-10 flex aspect-[1.586] flex-col justify-between">
                            <div className="flex items-start justify-between gap-4">
                                <div className="flex items-baseline gap-2">
                                    <span className="text-[20px] font-semibold leading-none tracking-tight text-[#F5EFE3]">nsso</span>
                                    <span className="nsso-private-gold-text text-[10px] font-semibold leading-none tracking-[0.3em]">MEMBER</span>
                                </div>
                                <span className="nsso-private-chip block h-7 w-10 rounded-[6px]" />
                            </div>
                            <div>
                                <div data-mint-name={displayName ? 'typed' : 'placeholder'} className="nsso-private-card-name nsso-mint-name truncate text-[30px] leading-[1.1] sm:text-[34px]">
                                    {displayName || 'Your Name'}
                                </div>
                                <div className="mt-3 flex items-center justify-between gap-4 text-[10.5px] font-semibold leading-none tracking-[0.18em]">
                                    <span className="nsso-private-gold-text truncate">NSSO.ME/{(slug || 'yourname').toUpperCase()}</span>
                                    <span className="nsso-mint-state shrink-0 text-[#B9B1A1]" data-state={status.kind}>
                                        {status.kind === 'available' ? 'AVAILABLE' : status.kind === 'taken' ? 'TAKEN' : status.kind === 'checking' ? '\u00b7\u00b7\u00b7' : 'EST. 2026'}
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="mx-auto w-full max-w-md self-end text-center [grid-area:head] lg:text-left">
                    <p className="nsso-private-gold-text text-[11px] font-semibold tracking-[0.32em]">{NSSO_SITE_THEME === 'gold' ? 'MINT YOUR CARD' : 'CLAIM YOUR NAME'}</p>
                    <h2 id={`${id}-title`} className="nsso-mint-title mt-3 text-[2.4rem] leading-[1.05] text-[#F6F0E4] sm:text-5xl">{NSSO_SITE_THEME === 'gold' ? 'Your name, in gold.' : 'Your name, your address.'}</h2>
                    <p className="mt-4 text-base leading-relaxed text-[#B9B1A1]">Type it and watch your card appear. Tilt it in the light, then claim your nsso.me address before someone else does.</p>
                </div>
                <form onSubmit={makeItReal} className="mx-auto w-full max-w-md self-start text-center [grid-area:form] lg:text-left" aria-label="Mint your card">
                    <label htmlFor={`${id}-name`} className="sr-only">Your name</label>
                    <input
                        id={`${id}-name`}
                        value={name}
                        onChange={event => setName(event.target.value)}
                        maxLength={40}
                        autoComplete="name"
                        autoCapitalize="words"
                        spellCheck={false}
                        placeholder="Your name"
                        aria-describedby={`${id}-status`}
                        className="nsso-mint-input w-full lg:mt-7"
                    />
                    <p id={`${id}-status`} role="status" aria-live="polite" data-state={status.kind} className="nsso-mint-status mt-3 min-h-5 text-sm">{statusText}</p>
                    <button type="submit" disabled={status.kind !== 'available'} className="nsso-mint-cta mt-5 w-full sm:w-auto">
                        Make it real
                    </button>
                </form>
            </div>
        </section>
    )
}
