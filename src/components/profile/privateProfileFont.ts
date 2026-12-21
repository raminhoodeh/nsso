import { Cormorant_Garamond } from 'next/font/google'

/** Display serif for nsso Private profiles (names, section titles, the card). */
export const privateProfileSerif = Cormorant_Garamond({
    subsets: ['latin'],
    weight: ['500', '600'],
    variable: '--font-private-serif',
    display: 'swap',
})
