'use client'

import { useEffect, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import Header from '@/components/layout/Header'
import HomeHero from '@/components/home/HomeHero'
import HomeMintCard from '@/components/home/HomeMintCard'
import { HomeCircle, HomeConcierge, HomeDeityDemo, HomeFinale, HomeLayers } from '@/components/home/HomeShowcase'
import { HomeAbout, HomeFilm } from '@/components/home/HomeProfessional'
import { NSSO_SITE_THEME } from '@/lib/site-theme'
import { useUser } from '@/components/providers/UserProvider'
import { createClient } from '@/lib/supabase/client'
import { boundedClientRead } from '@/lib/client-read'

// The blue-white sky theme brings back the professional story and the film.
const professional = NSSO_SITE_THEME === 'sky'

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

      <HomeHero signedIn={!!user} />
      {professional && <HomeAbout />}
      <HomeLayers />
      {professional ? <HomeFilm /> : <HomeConcierge />}
      <HomeDeityDemo />
      <HomeCircle />
      {professional && <HomeConcierge />}
      <HomeMintCard />
      <HomeFinale signedIn={!!user} />
    </main>
  )
}
