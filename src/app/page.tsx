'use client'

import { useEffect, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import Header from '@/components/layout/Header'
import HomeMintCard from '@/components/home/HomeMintCard'
import { HomeCircle, HomeDeityDemo, HomeFinale, HomeLayers } from '@/components/home/HomeShowcase'
import { useUser } from '@/components/providers/UserProvider'
import { createClient } from '@/lib/supabase/client'
import { boundedClientRead } from '@/lib/client-read'

export default function HomePage() {
  const router = useRouter()
  const { user } = useUser()
  const supabase = useMemo(() => createClient(), [])

  // Redirect authenticated users to dashboard (unless they clicked the logo)
  useEffect(() => {
    let cancelled = false
    const checkAuthAndRedirect = async () => {
      const hashParams = new URLSearchParams(window.location.hash.slice(1))
      const accessToken = hashParams.get('access_token')
      const refreshToken = hashParams.get('refresh_token')
      const authType = hashParams.get('type')

      if (
        accessToken
        && refreshToken
        && (authType === 'invite' || authType === 'recovery')
      ) {
        try {
          const { error } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          })
          if (cancelled) return
          window.history.replaceState(null, '', window.location.pathname)
          router.replace(error ? '/sign-in?error=password-link' : '/set-password')
        } catch {
          if (!cancelled) {
            window.history.replaceState(null, '', window.location.pathname)
            router.replace('/sign-in?error=password-link')
          }
        }
        return
      }

      // Check if user came via logo click (view=home parameter)
      const params = new URLSearchParams(window.location.search)
      const viewHome = params.get('view') === 'home'

      // Only redirect if NOT a logo click
      if (!viewHome) {
        try {
          const { data: { session }, error } = await boundedClientRead(() => supabase.auth.getSession())
          // A later explicit homepage navigation must also win over an Auth
          // read that started before its query parameter changed.
          const stillDefaultLanding = new URLSearchParams(window.location.search).get('view') !== 'home'
          if (!cancelled && !error && session && stillDefaultLanding) router.replace('/dashboard')
        } catch {
          // Public discovery remains usable during an Auth network outage.
        }
      }
    }
    void checkAuthAndRedirect()
    return () => { cancelled = true }
  }, [router, supabase])

  return (
    <main className="min-h-screen overflow-x-clip">
      {!user && <Header />}

      <section
        data-home-hero="true"
        aria-label="Future-proof your identity"
        className="relative mx-auto flex min-h-[100svh] max-w-6xl flex-col items-center justify-center gap-[clamp(1rem,2.5svh,1.5rem)] px-5 pb-16 pt-[calc(88px+env(safe-area-inset-top)+2rem)] text-center font-bold tracking-tight text-white [text-shadow:0_2px_12px_rgba(15,23,42,0.55)] lg:min-h-[min(820px,100svh)] lg:gap-6 lg:px-8 lg:pb-24 lg:pt-[calc(88px+4rem)]"
        style={{ fontFamily: 'var(--font-sf-pro-display)' }}
      >
        <div className="flex flex-col items-center gap-[clamp(0.5rem,1.5svh,0.875rem)] lg:gap-2">
          <p data-home-hero-word="clarify" className="text-[clamp(1.5rem,6.75vw,3rem)] leading-tight text-slate-200/75 lg:text-[1.625rem]">Clarify</p>
          <p data-home-hero-word="organise" className="text-[clamp(1.75rem,7.5vw,3.5rem)] leading-tight text-slate-200/75 lg:text-3xl">Organise</p>
        </div>
        <h1 className="w-full text-[clamp(2.5rem,12vw,7.5rem)] leading-[1.03] tracking-[-0.04em] lg:whitespace-nowrap lg:text-[clamp(3.25rem,7vw,6.25rem)]">
          <span className="block lg:inline">Future-Proof</span>{' '}
          <span className="block lg:inline">Yourself</span>
        </h1>
        <div className="flex flex-col items-center gap-[clamp(0.5rem,1.5svh,0.875rem)] lg:gap-2">
          <p data-home-hero-word="present" className="text-[clamp(1.75rem,7.5vw,3.5rem)] leading-tight text-slate-200/75 lg:order-2 lg:text-[1.625rem]">Present</p>
          <p data-home-hero-word="discover" className="text-[clamp(1.5rem,6.75vw,3rem)] leading-tight text-slate-200/75 lg:order-1 lg:text-3xl">Discover</p>
        </div>
        <a href="#mint-your-card" aria-label="Mint your card" className="nsso-scroll-cue absolute bottom-[max(1.5rem,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2">
          <span aria-hidden="true" />
        </a>
      </section>

      <HomeMintCard />
      <HomeLayers />
      <HomeDeityDemo />
      <HomeCircle />
      <HomeFinale signedIn={!!user} />
    </main>
  )
}
