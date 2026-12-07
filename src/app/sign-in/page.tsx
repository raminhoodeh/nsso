'use client'

import { Suspense, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { authCallbackUrl, authDestination, authErrorMessage } from '@/lib/auth-journey'
import { createClient } from '@/lib/supabase/client'
import GlassButton from '@/components/ui/GlassButton'
import Input from '@/components/ui/Input'
import { useToast } from '@/components/ui/Toast'
import WalletLogin from '@/components/auth/WalletLogin'
import AuthPageShell from '@/components/auth/AuthPageShell'
import EmailCodeForm from '@/components/auth/EmailCodeForm'
import InAppBrowserNotice from '@/components/auth/InAppBrowserNotice'

const providers = [
    { name: 'google', label: 'Google' },
    { name: 'github', label: 'GitHub' },
] as const

type Provider = typeof providers[number]['name']

function SignInForm() {
    const router = useRouter()
    const searchParams = useSearchParams()
    const pending = useRef(false)
    const supabase = createClient()
    const { showToast } = useToast()

    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState('')
    const [usePassword, setUsePassword] = useState(false)
    const nextPath = authDestination(new URLSearchParams(searchParams.toString()), 'https://nsso.me')

    const handleEmailSignIn = async (e: React.FormEvent) => {
        e.preventDefault()
        if (pending.current) return
        pending.current = true
        setLoading(true); setError('')
        try {
            const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
            if (error) { setError(error.message); return }
            if (!data.user) { setError('Sign-in could not be confirmed. Please try again.'); return }
            const { error: setupError } = await supabase.rpc('ensure_current_account')
            if (setupError) { setError('Your account could not be prepared. Please try signing in again.'); return }
            showToast('Welcome back!', 'success')
            router.replace(nextPath); router.refresh()
        } catch { setError('Sign-in is temporarily unavailable. Your details are kept; please try again.') }
        finally { pending.current = false; setLoading(false) }
    }

    const handleSSOSignIn = async (provider: Provider) => {
        if (pending.current) return
        pending.current = true; setLoading(true); setError('')
        try {
            const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: authCallbackUrl(window.location.origin, nextPath) } })
            if (error) setError(error.message)
        } catch { setError('Sign-in is temporarily unavailable. Please try again.') }
        finally { pending.current = false; setLoading(false) }
    }

    return (
        <AuthPageShell title="Welcome back" description="Continue your journey of self-discovery.">

                <InAppBrowserNotice />

                {/* SSO Buttons */}
                <div className="space-y-3 mb-6">
                    {providers.map((provider) => (
                        <GlassButton
                            key={provider.name}
                            variant="secondary"
                            fullWidth
                            disabled={loading}
                            onClick={() => handleSSOSignIn(provider.name)}
                            tone="dark"
                            className="justify-center"
                        >
                            Continue with {provider.label}
                        </GlassButton>
                    ))}

                    {/* Wallet Login */}
                    <WalletLogin tone="dark" />
                </div>

                {/* Separator */}
                <div className="flex items-center gap-4 my-6">
                    <div className="flex-1 h-px bg-black/15" />
                    <span className="text-slate-950/80 text-sm">or</span>
                    <div className="flex-1 h-px bg-black/15" />
                </div>

                {/* Email: a one-time code by default, password as a fallback */}
                {!usePassword && <EmailCodeForm nextPath={nextPath} />}
                {!usePassword && authErrorMessage(searchParams.get('error')) && (
                    <p role="alert" className="mt-4 text-rose-950 font-medium text-sm text-center">{authErrorMessage(searchParams.get('error'))}</p>
                )}
                {usePassword && <form onSubmit={handleEmailSignIn} className="space-y-4">
                    <Input
                        type="email"
                        label="Email address"
                        autoComplete="email"
                        placeholder="you@example.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        tone="dark"
                        required
                    />

                    <Input
                        type="password"
                        label="Password"
                        autoComplete="current-password"
                        placeholder="Password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        tone="dark"
                        required
                    />

                    {(error || authErrorMessage(searchParams.get('error'))) && (
                        <p role="alert" className="text-rose-950 font-medium text-sm text-center">{error || authErrorMessage(searchParams.get('error'))}</p>
                    )}

                    <GlassButton
                        type="submit"
                        variant="shiny"
                        fullWidth
                        disabled={loading}
                        tone="dark"
                    >
                        {loading ? 'Signing in...' : 'Sign In'}
                    </GlassButton>
                </form>}

                {/* Switch method / forgot password */}
                <div className="text-center mt-4 flex flex-col gap-2">
                    <button type="button" onClick={() => { setUsePassword(!usePassword); setError('') }} className="text-slate-950/80 text-sm hover:text-slate-950 transition-colors">
                        {usePassword ? 'Email me a code instead' : 'Use my password instead'}
                    </button>
                    {usePassword && <Link
                        href="/reset-password"
                        className="text-slate-950/80 text-sm hover:text-slate-950 transition-colors"
                    >
                        Forgot password?
                    </Link>}
                </div>

                {/* Sign Up Link */}
                <div className="text-center mt-6 pt-6 border-t border-black/10">
                    <span className="text-slate-950/80">Don't have an account? </span>
                    <Link
                        href={`/sign-up?next=${encodeURIComponent(nextPath)}`}
                        className="text-slate-950 font-semibold hover:underline"
                    >
                        Sign Up
                    </Link>
                </div>
        </AuthPageShell>
    )
}

export default function SignInPage() {
    return <Suspense fallback={<main className="min-h-screen flex items-center justify-center"><p>Loading sign-in…</p></main>}><SignInForm /></Suspense>
}
