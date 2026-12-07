'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { authCallbackUrl } from '@/lib/auth-journey'
import GlassButton from '@/components/ui/GlassButton'
import Input from '@/components/ui/Input'
import { useToast } from '@/components/ui/Toast'

interface EmailCodeFormProps {
    nextPath: string
    /** Draft profile name carried from the homepage name picker. */
    reservedName?: string
    submitLabel?: string
}

/** Passwordless email sign-in and sign-up: one form, a 6-digit code (or the
 * email's link), and phones can autofill the code from the email. */
export default function EmailCodeForm({ nextPath, reservedName = '', submitLabel = 'Email me a sign-in code' }: EmailCodeFormProps) {
    const router = useRouter()
    const supabase = createClient()
    const { showToast } = useToast()
    const pending = useRef(false)
    const [email, setEmail] = useState('')
    const [code, setCode] = useState('')
    const [sentTo, setSentTo] = useState('')
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState('')

    const run = async (work: () => Promise<void>) => {
        if (pending.current) return
        pending.current = true; setLoading(true); setError('')
        try { await work() } catch { setError('Sign-in is temporarily unavailable. Please try again.') }
        finally { pending.current = false; setLoading(false) }
    }

    const sendCode = (e?: React.FormEvent) => {
        e?.preventDefault()
        return run(async () => {
            const address = email.trim()
            const { error } = await supabase.auth.signInWithOtp({
                email: address,
                options: {
                    shouldCreateUser: true,
                    emailRedirectTo: authCallbackUrl(window.location.origin, nextPath),
                    data: reservedName ? { reserved_name: reservedName } : undefined,
                },
            })
            if (error) { setError(error.status === 429 ? 'Too many codes requested. Please wait a minute and try again.' : error.message); return }
            setSentTo(address); setCode('')
        })
    }

    const verifyCode = (e: React.FormEvent) => {
        e.preventDefault()
        return run(async () => {
            const { data, error } = await supabase.auth.verifyOtp({ email: sentTo, token: code.replace(/\s/g, ''), type: 'email' })
            if (error || !data.session) { setError('That code is wrong or has expired. Check the latest email, or send a new code.'); return }
            const { error: setupError } = await supabase.rpc('ensure_current_account')
            if (setupError) { setError('You signed in, but your profile could not be prepared. Please try again.'); return }
            showToast('You’re in!', 'success')
            router.replace(nextPath); router.refresh()
        })
    }

    if (!sentTo) return (
        <form onSubmit={sendCode} className="space-y-4">
            <Input type="email" name="email" label="Email address" autoComplete="email" inputMode="email"
                placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} tone="dark" required />
            {error && <p role="alert" className="text-rose-950 font-medium text-sm text-center">{error}</p>}
            <GlassButton type="submit" variant="shiny" fullWidth disabled={loading} tone="dark">
                {loading ? 'Sending…' : submitLabel}
            </GlassButton>
        </form>
    )

    return (
        <form onSubmit={verifyCode} className="space-y-4">
            <p className="text-sm text-slate-950/80 text-center">We sent a code to <strong>{sentTo}</strong>. Enter it below, or tap the link in the email.</p>
            <Input type="text" name="code" label="Sign-in code" autoComplete="one-time-code" inputMode="numeric"
                pattern="[0-9 ]{6,12}" maxLength={12} placeholder="123456" value={code}
                onChange={(e) => setCode(e.target.value)} tone="dark" required autoFocus />
            {error && <p role="alert" className="text-rose-950 font-medium text-sm text-center">{error}</p>}
            <GlassButton type="submit" variant="shiny" fullWidth disabled={loading} tone="dark">
                {loading ? 'Checking…' : 'Sign in'}
            </GlassButton>
            <div className="flex justify-between text-sm">
                <button type="button" className="text-slate-950/80 hover:text-slate-950" onClick={() => { setSentTo(''); setError('') }}>Use a different email</button>
                <button type="button" className="text-slate-950/80 hover:text-slate-950" disabled={loading} onClick={() => sendCode()}>Send a new code</button>
            </div>
        </form>
    )
}
