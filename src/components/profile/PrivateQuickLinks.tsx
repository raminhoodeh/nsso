import { CalendarDays, Facebook, Github, Instagram, Linkedin, Mail, MessageCircle, Phone, Send, Youtube, Music2, AtSign } from 'lucide-react'
import type { ReactNode } from 'react'
import type { PlainLink, QuickIcon, QuickIconKind } from '@/lib/private-links'

const XMark = () => (
    <svg viewBox="0 0 24 24" aria-hidden="true" width="18" height="18" fill="currentColor"><path d="M17.5 3h3.1l-6.8 7.8L21.8 21h-6.3l-4.9-6.4L4.9 21H1.8l7.3-8.3L1.5 3h6.4l4.4 5.9L17.5 3zm-1.1 16.2h1.7L7.1 4.7H5.3l11.1 14.5z" /></svg>
)
const TikTokMark = () => (
    <svg viewBox="0 0 24 24" aria-hidden="true" width="18" height="18" fill="currentColor"><path d="M16.6 3c.4 2.2 1.8 3.7 4.1 3.9v3.2c-1.5.1-2.8-.4-4.1-1.2v6.2c0 3.6-2.6 5.9-5.8 5.9-3.3 0-5.8-2.5-5.6-5.8.2-3.1 2.9-5.4 6.2-5v3.3c-1.4-.4-3 .5-3 2 0 1.3 1 2.2 2.3 2.2 1.4 0 2.4-1 2.4-2.6V3h3.5z" /></svg>
)

const ICONS: Record<QuickIconKind, ReactNode> = {
    email: <Mail size={18} aria-hidden="true" />,
    whatsapp: <MessageCircle size={18} aria-hidden="true" />,
    phone: <Phone size={18} aria-hidden="true" />,
    telegram: <Send size={18} aria-hidden="true" />,
    instagram: <Instagram size={18} aria-hidden="true" />,
    tiktok: <TikTokMark />,
    x: <XMark />,
    linkedin: <Linkedin size={18} aria-hidden="true" />,
    youtube: <Youtube size={18} aria-hidden="true" />,
    github: <Github size={18} aria-hidden="true" />,
    facebook: <Facebook size={18} aria-hidden="true" />,
    calendly: <CalendarDays size={18} aria-hidden="true" />,
    threads: <AtSign size={18} aria-hidden="true" />,
    spotify: <Music2 size={18} aria-hidden="true" />,
}

/** nsso Private: contacts and socials as an icon row, other links as a short list. */
export default function PrivateQuickLinks({ icons, plain, className = '' }: { icons: QuickIcon[]; plain: PlainLink[]; className?: string }) {
    if (icons.length === 0 && plain.length === 0) return null
    return (
        <div className={`space-y-5 ${className}`}>
            {icons.length > 0 && (
                <ul aria-label="Contact and social links" className="nsso-private-icons flex flex-wrap justify-center gap-3 lg:justify-start">
                    {icons.map(icon => (
                        <li key={`${icon.kind}:${icon.href}`}>
                            <a
                                href={icon.href}
                                target={icon.external ? '_blank' : undefined}
                                rel={icon.external ? 'noopener noreferrer' : undefined}
                                aria-label={icon.label}
                                title={icon.label}
                                className="nsso-private-icon"
                            >
                                {ICONS[icon.kind]}
                            </a>
                        </li>
                    ))}
                </ul>
            )}
            {plain.length > 0 && (
                <ul aria-label="Links" className="nsso-private-linklist">
                    {plain.map(link => (
                        <li key={link.id}>
                            <a href={link.href} target="_blank" rel="noopener noreferrer" className="nsso-private-linkrow">
                                <span className="min-w-0">
                                    <span className="block truncate text-[15px] font-medium">{link.name}</span>
                                    <span className="block truncate text-xs text-[#B9B1A1]">{link.host}</span>
                                </span>
                                <span aria-hidden="true" className="nsso-profile-arrow">→</span>
                            </a>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    )
}
