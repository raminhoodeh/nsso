import type { MetadataRoute } from 'next'

/** Lets people add nsso to their home screen and open it full-screen like an app. */
export default function manifest(): MetadataRoute.Manifest {
    return {
        id: '/',
        name: 'nsso',
        short_name: 'nsso',
        description: 'Your profile, link in bio, CV and shop in one place.',
        start_url: '/dashboard?source=app',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#f4f6fa',
        theme_color: '#000000',
        categories: ['business', 'productivity', 'social'],
        icons: [
            { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
            { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
            { name: 'Edit my profile', url: '/dashboard?source=app' },
            { name: 'My nsso', url: '/dashboard?view=my-nsso&source=app' },
        ],
    }
}
