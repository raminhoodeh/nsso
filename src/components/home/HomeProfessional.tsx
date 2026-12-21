'use client'

import { useId } from 'react'
import LightGlassPanel from '@/components/ui/LightGlassPanel'
import HomeVisionPlayer from '@/components/home/HomeVisionPlayer'
import HomeProfileDemo from '@/components/home/HomeProfileDemo'
import { TahoeGlassSurface } from '@/components/ui/tahoe-glass'
import { LIGHT_PANEL } from '@/components/ui/light-panel'

/* -------------------------------------------------------------------------- */
/* The professional story from the original home page: what nsso is (a        */
/* professional homepage, link in bio, résumé and shop), the live profile     */
/* demo, the feature list, the nsso film and how to reach the team.           */
/* -------------------------------------------------------------------------- */

interface FeatureTeaserProps {
  label: string
  tooltip: string
  status: 'live' | 'soon'
  stackClassName: string
}

function FeatureTeaser({ label, tooltip, status, stackClassName }: FeatureTeaserProps) {
  const tooltipId = useId()

  return (
    <div className={`group/feature relative h-full ${stackClassName}`}>
      <TahoeGlassSurface
        variant="recessed"
        radius={12}
        tone="dark"
        semanticTint="light"
        semanticTintOpacity={0.12}
        tabIndex={0}
        aria-describedby={tooltipId}
        className="h-full w-full cursor-help text-left outline-none transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-950/60"
        contentClassName="flex w-full flex-col items-start gap-2 px-4 py-3 min-[400px]:flex-row min-[400px]:items-center min-[400px]:justify-between min-[400px]:gap-3"
      >
        <span className="min-w-0 text-[15px] leading-relaxed text-slate-950">{label}</span>
        {status === 'live' ? (
          <span
            className="relative flex shrink-0 select-none items-center justify-center overflow-hidden rounded-full border border-emerald-800/15 bg-emerald-100/80 px-2.5 py-1"
          >
            <span
              className="whitespace-nowrap text-[10px] font-semibold leading-[14px] text-emerald-950"
              style={{ fontFamily: "'SF Pro', -apple-system, BlinkMacSystemFont, sans-serif", fontWeight: 600 }}
            >
              Now live
            </span>
          </span>
        ) : (
          <span className="relative flex shrink-0 select-none items-center justify-center rounded-full border border-slate-950/15 bg-white/20 px-2.5 py-1">
            <span
              className="relative z-10 whitespace-nowrap text-[10px] font-medium leading-[14px] text-slate-950/75"
              style={{ fontFamily: "'SF Pro', -apple-system, BlinkMacSystemFont, sans-serif", fontWeight: 510 }}
            >
              Coming soon
            </span>
          </span>
        )}
      </TahoeGlassSurface>

      <div
        id={tooltipId}
        role="tooltip"
        className={`${LIGHT_PANEL.surface} invisible absolute -bottom-2 left-0 z-[60] w-full translate-y-full rounded-xl border border-white/80 p-3 text-xs leading-relaxed opacity-0 shadow-xl transition-all duration-200 group-hover/feature:visible group-hover/feature:opacity-100 group-focus-within/feature:visible group-focus-within/feature:opacity-100`}
      >
        {tooltip}
      </div>
    </div>
  )
}

export function HomeAbout() {
  return (
    <section className="mx-auto max-w-4xl px-5 pb-16 sm:px-8 lg:max-w-[1600px] lg:pb-16" aria-label="Meet nsso">
      <LightGlassPanel chromiumAppearance="light" materialFinish="satin" data-home-intro="true" className="home-crystal-glass p-6 sm:p-8 lg:p-10 xl:p-12">
        <div className="mx-auto flex max-w-2xl flex-col gap-5 lg:max-w-none lg:gap-10">
          <div className="mx-auto max-w-3xl space-y-5 text-center">
            <h2 className="text-3xl font-bold leading-tight text-slate-950 sm:text-4xl lg:text-5xl">The most beautiful way to present yourself online</h2>
            <p className="text-base font-medium leading-relaxed text-slate-950/80 sm:text-lg">Your professional homepage, link in bio, résumé and shop, together</p>
          </div>

          <div data-home-intro-layout="true" className="grid min-w-0 gap-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-center lg:gap-10 xl:grid-cols-[minmax(0,520px)_minmax(0,1fr)] xl:gap-16">
            <HomeProfileDemo />

            <div data-home-story="true" className="min-w-0 space-y-6 text-base leading-[1.75] text-slate-950/85 sm:text-lg xl:max-w-[68ch]">
              <p>
                <strong className="font-bold">nsso stands for "new sovereign self online".</strong> Your nsso profile acts as a unified professional homepage that triples as a link-in-bio tool, professional Resumé, and personal shop. Here you can showcase all of your skills, experiences, products and services in a cohesive manner, thereby making it easier to turn your followers into customers.
              </p>
              <p>
                nsso embodies a vision to revolutionize how we present our multifaceted identities online. Inspired by the challenge of unifying fragmented digital personas, nsso offers a platform where personal and professional stories intertwine beautifully. At its heart, nsso is about celebrating individuality, empowering users to showcase their entire selves; work, passions, and aspirations - in one holistic place.
              </p>
            </div>
          </div>

          <div className="mx-auto grid w-full max-w-md grid-cols-1 gap-3 lg:max-w-none lg:grid-cols-3">
            <FeatureTeaser label="AI-assisted profile creation" status="live" stackClassName="z-[30] hover:z-30" tooltip="Ask Deity to create your profile for you, gain suggested business and profile ideas based on your profile content" />
            <FeatureTeaser label="Integrate web3 wallet" status="soon" stackClassName="z-[20] hover:z-20" tooltip="Wallet sign-in and crypto payments are planned for a future release." />
            <FeatureTeaser label="Connect Facebook Pixel" status="soon" stackClassName="z-[10] hover:z-10" tooltip="Track conversions and optimize your ads with Facebook Pixel integration." />
          </div>
        </div>
      </LightGlassPanel>
    </section>
  )
}

export function HomeFilm() {
  return (
    <section data-home-vision="true" aria-label="The nsso film" className="flex w-full flex-col items-center justify-center px-0 py-16 lg:py-24">
      <div className="h-full w-full max-w-[1470px] lg:max-w-6xl lg:px-8">
        <HomeVisionPlayer />
      </div>
    </section>
  )
}
