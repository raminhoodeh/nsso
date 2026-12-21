'use client'

import HomeVisionPlayer from '@/components/home/HomeVisionPlayer'

/* The nsso film (the "All of you. All in one place." trailer) on the sky home page. */
export function HomeFilm() {
  return (
    <section data-home-vision="true" aria-label="The nsso film" className="flex w-full flex-col items-center justify-center px-5 py-16 sm:px-8 lg:py-24">
      <div className="h-full w-full max-w-[1470px] lg:max-w-6xl lg:px-8">
        <HomeVisionPlayer />
      </div>
    </section>
  )
}
