import Link from 'next/link'

/* -------------------------------------------------------------------------- */
/* Home hero: a private members' club, not a slogan wheel.                     */
/* -------------------------------------------------------------------------- */

const PERKS = ['Private dining', 'Hotel suites', 'Chauffeurs', 'Front row', 'Members’ events', 'Supercars', 'Late tables', 'Upgrades']

export default function HomeHero({ signedIn }: { signedIn: boolean }) {
    return (
        <section
            data-home-hero="true"
            aria-labelledby="home-hero-title"
            className="nsso-hero relative mx-auto flex min-h-[100svh] w-full max-w-6xl flex-col items-center px-5 pb-24 pt-[calc(88px+env(safe-area-inset-top)+2.25rem)] text-center lg:grid lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:gap-10 lg:px-8 lg:pb-28 lg:pt-[calc(88px+3rem)] lg:text-left"
        >
            <div className="nsso-hero-aura" aria-hidden="true" />

            <div className="relative flex flex-col items-center lg:items-start">
                <p className="nsso-hero-badge">
                    <span className="nsso-hero-dot" aria-hidden="true" />
                    Founding membership · By invitation
                </p>
                <h1 id="home-hero-title" className="nsso-display nsso-hero-title mt-7">
                    <span className="block">One name.</span>{' '}
                    <span className="nsso-hero-gold block">Every door.</span>
                </h1>
                <p className="mt-6 max-w-[30rem] text-[15.5px] leading-relaxed text-[#B9B1A1] sm:text-lg">
                    Your profile, a personal AI concierge and members-only access, all behind one address: nsso.me/you.
                </p>
                <div className="mt-9 flex w-full flex-col items-center gap-3 sm:w-auto sm:flex-row lg:items-start">
                    <a href={signedIn ? '/dashboard' : '#mint-your-card'} data-home-hero-cta="true" className="nsso-mint-cta inline-flex w-full items-center justify-center sm:w-auto">
                        {signedIn ? 'Open my nsso' : 'Request access'}
                    </a>
                    <Link href="/ramin" className="nsso-ghost-cta inline-flex w-full items-center justify-center sm:w-auto">See a member</Link>
                </div>
            </div>

            <div className="nsso-hero-cards relative mt-14 lg:mt-0" aria-hidden="true">
                <div className="nsso-hero-card nsso-hero-card-back">
                    <span className="nsso-hero-card-mark">nsso</span>
                </div>
                <div className="nsso-hero-card nsso-hero-card-front">
                    <div className="flex items-start justify-between">
                        <span className="nsso-hero-card-mark">nsso <em>PRIVATE</em></span>
                        <span className="nsso-hero-chip" />
                    </div>
                    <div>
                        <p className="nsso-hero-card-no">No. 001</p>
                        <div className="mt-2 flex items-end justify-between">
                            <span className="nsso-hero-card-meta">FOUNDING MEMBER</span>
                            <span className="nsso-hero-card-meta">EST. 2026</span>
                        </div>
                    </div>
                </div>
            </div>

            <div className="nsso-hero-marquee lg:col-span-2" aria-hidden="true">
                <div className="nsso-hero-marquee-track">
                    {[...PERKS, ...PERKS].map((perk, index) => <span key={`${perk}-${index}`}>{perk}</span>)}
                </div>
            </div>

            <a href="#home-layers-title" aria-label="Explore nsso" className="nsso-scroll-cue absolute bottom-[max(1.25rem,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2">
                <span aria-hidden="true" />
            </a>
        </section>
    )
}
