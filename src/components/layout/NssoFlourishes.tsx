'use client'

import { useEffect } from 'react'

/** Gold controls that answer a tap with a small burst of light. */
export const SPARKLE_TARGETS = [
    '.nsso-mint-cta',
    '.nsso-layer-tab',
    '.nsso-access-tile',
    '.nsso-private-cta',
    '.nsso-private-icon',
    '.nsso-app-dock-item',
    '[data-auth-card="true"] form button[type="submit"]',
].join(',')

/** Sections that rise gently into place the first time they scroll into view. */
export const REVEAL_TARGETS = [
    '[data-home-mint]',
    '[data-home-layers]',
    '[data-home-concierge]',
    '[data-home-deity]',
    '[data-home-circle]',
    '[data-home-finale]',
    '#profile-projects',
    '#profile-products',
    '.nsso-private-timeline',
].join(',')

function reducedMotion() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function sparkle(x: number, y: number) {
    const burst = document.createElement('span')
    burst.className = 'nsso-sparkle'
    burst.setAttribute('aria-hidden', 'true')
    burst.style.left = `${x}px`
    burst.style.top = `${y}px`
    for (let i = 0; i < 7; i++) {
        const spark = document.createElement('i')
        const angle = (i / 7) * Math.PI * 2 + Math.random() * 0.5
        const distance = 18 + Math.random() * 16
        spark.style.setProperty('--dx', `${Math.cos(angle) * distance}px`)
        spark.style.setProperty('--dy', `${Math.sin(angle) * distance}px`)
        burst.appendChild(spark)
    }
    document.body.appendChild(burst)
    window.setTimeout(() => burst.remove(), 750)
}

/**
 * Small, occasional touches that make nsso feel crafted: a gold spark when you
 * tap a gold control, sections that rise into view once, and a light sweep
 * across a card when a swipe row settles on it. All off with reduced motion.
 */
export default function NssoFlourishes() {
    useEffect(() => {
        if (reducedMotion()) return
        const root = document.documentElement
        root.dataset.flourishes = 'on'

        const onPointerDown = (event: PointerEvent) => {
            const target = event.target instanceof Element ? event.target.closest(SPARKLE_TARGETS) : null
            if (!target || (target as HTMLButtonElement).disabled) return
            sparkle(event.clientX, event.clientY)
            if (event.pointerType === 'touch' && 'vibrate' in navigator) navigator.vibrate?.(8)
        }
        document.addEventListener('pointerdown', onPointerDown, { passive: true })

        const revealed = new WeakSet<Element>()
        const watched = new Set<Element>()
        const observer = new IntersectionObserver(entries => {
            for (const entry of entries) {
                if (!entry.isIntersecting) continue
                entry.target.setAttribute('data-revealed', 'true')
                revealed.add(entry.target)
                watched.delete(entry.target)
                observer.unobserve(entry.target)
            }
        }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 })
        const watch = () => {
            document.querySelectorAll(REVEAL_TARGETS).forEach(element => {
                if (revealed.has(element) || watched.has(element) || element.hasAttribute('data-revealed')) return
                const box = element.getBoundingClientRect()
                // Anything already on screen stays put; only what is below the fold rises.
                if (box.top < window.innerHeight) { revealed.add(element); return }
                element.setAttribute('data-reveal', 'true')
                watched.add(element)
                observer.observe(element)
            })
        }
        watch()
        let queued = 0
        const mutations = new MutationObserver(() => {
            if (queued) return
            queued = window.requestAnimationFrame(() => { queued = 0; watch() })
        })
        mutations.observe(document.body, { childList: true, subtree: true })

        const settleTimers = new WeakMap<Element, number>()
        const onScroll = (event: Event) => {
            const row = event.target
            if (!(row instanceof HTMLElement) || !row.matches('.nsso-private-carousel')) return
            window.clearTimeout(settleTimers.get(row))
            settleTimers.set(row, window.setTimeout(() => {
                const rowLeft = row.getBoundingClientRect().left
                let nearest: Element | null = null
                let best = Infinity
                for (const card of Array.from(row.children)) {
                    const distance = Math.abs(card.getBoundingClientRect().left - rowLeft - 24)
                    if (distance < best) { best = distance; nearest = card }
                }
                if (!nearest) return
                nearest.removeAttribute('data-shine')
                void (nearest as HTMLElement).offsetWidth
                nearest.setAttribute('data-shine', 'true')
                const card = nearest
                window.setTimeout(() => card.removeAttribute('data-shine'), 1000)
            }, 140))
        }
        document.addEventListener('scroll', onScroll, { capture: true, passive: true })

        return () => {
            document.removeEventListener('pointerdown', onPointerDown)
            document.removeEventListener('scroll', onScroll, { capture: true })
            observer.disconnect()
            // Never leave content hidden once these touches are switched off.
            watched.forEach(element => element.setAttribute('data-revealed', 'true'))
            mutations.disconnect()
            window.cancelAnimationFrame(queued)
            delete root.dataset.flourishes
        }
    }, [])

    return null
}
