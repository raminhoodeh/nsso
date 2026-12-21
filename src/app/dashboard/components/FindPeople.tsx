'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Search, UserPlus, Check, Clock } from 'lucide-react'
import { TahoeGlassField, TahoeGlassSurface } from '@/components/ui/tahoe-glass'
import { LightButton } from '@/components/ui/LightButton'
import { useToast } from '@/components/ui/Toast'

type Relation = 'connected' | 'requested' | 'incoming' | 'none'
export interface PersonResult { userId: string; username: string; fullName: string; headline: string; profilePicUrl: string | null; relation: Relation }
interface IncomingRequest { userId: string; username: string; fullName: string | null; headline: string | null; profilePicUrl: string | null }
type RequestAction = 'send' | 'accept' | 'decline' | 'withdraw'

async function postRequest(body: Record<string, unknown>) {
    const response = await fetch('/api/my-nsso/requests', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' })
    const result = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(typeof result.error === 'string' ? result.error : 'That could not be saved. Please retry.')
    return result
}

function Avatar({ name, url }: { name: string; url: string | null }) {
    return <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white/15 font-semibold text-slate-950 ring-1 ring-slate-500/20">
        {url ? <img src={url} alt="" className="h-full w-full object-cover" /> : name.slice(0, 2).toUpperCase()}
    </span>
}

export default function FindPeople({ onConnected }: { onConnected: () => void }) {
    const { showToast } = useToast()
    const [query, setQuery] = useState('')
    const [results, setResults] = useState<PersonResult[]>([])
    const [searching, setSearching] = useState(false)
    const [searchError, setSearchError] = useState('')
    const [incoming, setIncoming] = useState<IncomingRequest[]>([])
    const [discoverable, setDiscoverable] = useState<boolean | null>(null)
    const [pending, setPending] = useState<string | null>(null)
    const searchRead = useRef<AbortController | null>(null)
    const searchInput = useRef<HTMLInputElement | null>(null)
    const sectionRef = useRef<HTMLElement | null>(null)

    // "Discover" in the app dock opens My nsso with ?discover=1: bring search into view, ready to type.
    useEffect(() => {
        if (new URLSearchParams(window.location.search).get('discover') !== '1') return
        sectionRef.current?.scrollIntoView({ block: 'start' })
        searchInput.current?.focus({ preventScroll: true })
    }, [])

    useEffect(() => {
        const controller = new AbortController()
        fetch('/api/my-nsso/requests', { signal: controller.signal, cache: 'no-store' })
            .then(response => response.ok ? response.json() : null)
            .then(data => { if (data && Array.isArray(data.incoming)) { setIncoming(data.incoming); setDiscoverable(data.discoverable !== false) } })
            .catch(() => { /* Requests stay hidden until they load. */ })
        return () => controller.abort()
    }, [])

    useEffect(() => {
        const term = query.trim()
        searchRead.current?.abort()
        if (term.replace(/^@/, '').length < 2) { setResults([]); setSearching(false); setSearchError(''); return }
        const controller = new AbortController()
        searchRead.current = controller
        setSearching(true)
        const timer = setTimeout(async () => {
            try {
                const response = await fetch(`/api/my-nsso/discover?q=${encodeURIComponent(term)}`, { signal: controller.signal, cache: 'no-store' })
                const data = await response.json().catch(() => ({}))
                if (controller.signal.aborted) return
                if (!response.ok || !Array.isArray(data.people)) { setSearchError(typeof data.error === 'string' ? data.error : 'Search is temporarily unavailable. Please retry.'); setResults([]) }
                else { setSearchError(''); setResults(data.people) }
            } catch {
                if (!controller.signal.aborted) setSearchError('Search is temporarily unavailable. Please retry.')
            } finally {
                if (!controller.signal.aborted) setSearching(false)
            }
        }, 300)
        return () => { clearTimeout(timer); controller.abort() }
    }, [query])

    async function act(userId: string, action: RequestAction, name: string) {
        if (pending) return
        setPending(userId)
        try {
            const { status } = await postRequest({ action, userId })
            const relation: Relation = status === 'connected' ? 'connected' : status === 'requested' ? 'requested' : 'none'
            setResults(previous => previous.map(person => person.userId === userId ? { ...person, relation } : person))
            setIncoming(previous => action === 'send' && status !== 'connected' ? previous : previous.filter(request => request.userId !== userId))
            if (status === 'connected') { showToast(`${name} is now in your My nsso`, 'success'); onConnected() }
            else if (status === 'requested') showToast(`Request sent to ${name}`, 'success')
        } catch (error) {
            showToast(error instanceof Error ? error.message : 'That could not be saved. Please retry.', 'error')
        } finally {
            setPending(null)
        }
    }

    async function toggleDiscoverable() {
        if (discoverable === null || pending) return
        setPending('visibility')
        try {
            const result = await postRequest({ action: 'visibility', discoverable: !discoverable })
            setDiscoverable(result.discoverable)
            showToast(result.discoverable ? 'People can now find you in nsso search' : 'You are hidden from nsso search', 'success')
        } catch (error) {
            showToast(error instanceof Error ? error.message : 'Your setting could not be saved.', 'error')
        } finally {
            setPending(null)
        }
    }

    function actionButton(person: PersonResult) {
        const busy = pending === person.userId
        if (person.relation === 'connected') return <span className="inline-flex min-h-11 items-center gap-2 px-3 text-sm font-medium text-slate-900"><Check aria-hidden="true" size={16} />In My nsso</span>
        if (person.relation === 'requested') return <LightButton type="button" disabled={!!pending} onClick={() => { void act(person.userId, 'withdraw', person.fullName) }} aria-label={`Withdraw request to ${person.fullName}`} className="min-h-11 px-3 py-2" contentClassName="gap-2 text-sm text-slate-900"><Clock aria-hidden="true" size={16} />{busy ? 'Withdrawing…' : 'Requested'}</LightButton>
        if (person.relation === 'incoming') return <LightButton type="button" disabled={!!pending} onClick={() => { void act(person.userId, 'accept', person.fullName) }} className="min-h-11 px-3 py-2" contentClassName="gap-2 text-sm font-semibold text-slate-950"><Check aria-hidden="true" size={16} />{busy ? 'Accepting…' : 'Accept'}</LightButton>
        return <LightButton type="button" disabled={!!pending} onClick={() => { void act(person.userId, 'send', person.fullName) }} aria-label={`Add ${person.fullName} to My nsso`} className="min-h-11 px-3 py-2" contentClassName="gap-2 text-sm font-semibold text-slate-950"><UserPlus aria-hidden="true" size={16} />{busy ? 'Sending…' : 'Add'}</LightButton>
    }

    const term = query.trim().replace(/^@/, '')
    return <section ref={sectionRef} id="find-people" aria-labelledby="find-people-title" className="mb-8 scroll-mt-28 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
                <h3 id="find-people-title" className="text-lg font-semibold text-slate-950">Find people on nsso</h3>
                <p className="text-sm text-slate-900">Search by name, job title or company, then add them. They join your My nsso when they accept.</p>
            </div>
            {discoverable !== null && <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm text-slate-900">
                <input type="checkbox" checked={discoverable} disabled={pending === 'visibility'} onChange={() => { void toggleDiscoverable() }} className="h-4 w-4 accent-slate-800" />
                Show me in nsso search
            </label>}
        </div>

        {incoming.length > 0 && <div className="space-y-2" aria-label="Requests waiting for you">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-900">Requests waiting for you</p>
            <ul className="space-y-2">
                {incoming.map(request => { const name = request.fullName || request.username; return <li key={request.userId}>
                    <TahoeGlassSurface chromiumAppearance="light" materialFinish="satin" className="nsso-crystal-panel" variant="card" semanticTint="light" semanticTintOpacity={0.18} radius={16} tone="dark" contentClassName="flex flex-wrap items-center gap-3 p-3">
                        <Link href={`/${request.username}`} className="flex min-w-0 flex-1 items-center gap-3 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-slate-700">
                            <Avatar name={name} url={request.profilePicUrl} />
                            <span className="min-w-0"><span className="block break-words font-semibold text-slate-950">{name}</span>{request.headline && <span className="block break-words text-sm text-slate-950">{request.headline}</span>}</span>
                        </Link>
                        <div className="flex gap-2">
                            <LightButton type="button" disabled={!!pending} onClick={() => { void act(request.userId, 'accept', name) }} className="min-h-11 px-3 py-2" contentClassName="text-sm font-semibold text-slate-950">{pending === request.userId ? 'Saving…' : 'Accept'}</LightButton>
                            <LightButton type="button" disabled={!!pending} onClick={() => { void act(request.userId, 'decline', name) }} className="min-h-11 px-3 py-2" contentClassName="text-sm text-slate-900">Decline</LightButton>
                        </div>
                    </TahoeGlassSurface>
                </li> })}
            </ul>
        </div>}

        <div className="relative">
            <Search aria-hidden="true" size={18} className="pointer-events-none absolute left-3 top-1/2 z-30 -translate-y-1/2 text-slate-900" />
            <TahoeGlassField label="Find people on nsso" visuallyHideLabel tone="dark" surfaceClassName="min-h-11 py-2.5 pl-10 pr-4">
                <input ref={searchInput} type="search" placeholder="Search everyone on nsso" value={query} maxLength={100} onChange={event => setQuery(event.target.value)} className="text-base text-slate-950 placeholder:text-slate-900" />
            </TahoeGlassField>
        </div>
        {searchError && <p role="alert" className="text-sm text-rose-800">{searchError}</p>}
        {term.length >= 2 && !searchError && <p role="status" className="text-sm text-slate-900">{searching ? 'Searching…' : `${results.length} ${results.length === 1 ? 'person' : 'people'} found`}</p>}
        {results.length > 0 && <ul className="space-y-2" aria-label="People on nsso">
            {results.map(person => <li key={person.userId}>
                <TahoeGlassSurface chromiumAppearance="light" materialFinish="satin" className="nsso-crystal-panel" variant="card" semanticTint="light" semanticTintOpacity={0.18} radius={16} tone="dark" contentClassName="flex flex-wrap items-center gap-3 p-3">
                    <Link href={`/${person.username}`} className="flex min-w-0 flex-1 items-center gap-3 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-slate-700">
                        <Avatar name={person.fullName} url={person.profilePicUrl} />
                        <span className="min-w-0"><span className="block break-words font-semibold text-slate-950">{person.fullName}</span>{person.headline && <span className="block break-words text-sm text-slate-950">{person.headline}</span>}<span className="block break-all text-sm text-slate-900">nsso.me/{person.username}</span></span>
                    </Link>
                    {actionButton(person)}
                </TahoeGlassSurface>
            </li>)}
        </ul>}
    </section>
}
