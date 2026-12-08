import { formatMemberNumber, type PrivateMembership } from '@/lib/private-membership'

interface PrivateMemberCardProps {
    fullName: string
    membership: PrivateMembership
}

/** The nsso Private membership card: black metal, gold lettering. */
export default function PrivateMemberCard({ fullName, membership }: PrivateMemberCardProps) {
    return (
        <div
            data-private-member-card="true"
            role="img"
            aria-label={`nsso Private ${membership.tierLabel.toLowerCase()} card for ${fullName}${membership.memberNumber ? `, ${formatMemberNumber(membership.memberNumber)}` : ''}`}
            className="nsso-private-card relative mx-auto w-full max-w-[420px] overflow-hidden rounded-[22px] p-6 sm:mx-0 sm:max-w-[400px] sm:flex-1"
        >
            <div aria-hidden="true" className="relative z-10 flex h-full flex-col justify-between gap-10">
                <div className="flex items-start justify-between gap-4">
                    <div className="flex items-baseline gap-2">
                        <span className="text-[22px] font-semibold tracking-tight text-[#F5EFE3]">nsso</span>
                        <span className="nsso-private-gold-text text-[11px] font-semibold tracking-[0.32em]">PRIVATE</span>
                    </div>
                    <span className="nsso-private-chip block h-7 w-10 rounded-md" />
                </div>
                <div>
                    <p className="nsso-private-card-name text-[28px] font-medium leading-tight text-[#F5EFE3] lg:text-[32px]">{fullName}</p>
                    <div className="mt-3 flex items-center justify-between gap-4 text-xs font-medium tracking-[0.14em] text-[#B9B1A1]">
                        <span className="nsso-private-gold-text uppercase">{membership.tierLabel}</span>
                        {membership.memberNumber !== null && <span>{formatMemberNumber(membership.memberNumber)}</span>}
                    </div>
                </div>
            </div>
        </div>
    )
}
