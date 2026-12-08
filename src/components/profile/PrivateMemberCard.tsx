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
            className="nsso-private-card relative mx-auto w-full max-w-[380px] overflow-hidden rounded-[20px] px-6 py-5 sm:mx-0 sm:flex-1"
        >
            <div aria-hidden="true" className="relative z-10 flex min-h-[176px] flex-col justify-between gap-6">
                <div className="flex items-start justify-between gap-4">
                    <div className="flex items-baseline gap-2">
                        <span className="text-[19px] font-semibold leading-none tracking-tight text-[#F5EFE3]">nsso</span>
                        <span className="nsso-private-gold-text text-[10px] font-semibold leading-none tracking-[0.3em]">PRIVATE</span>
                    </div>
                    <span className="nsso-private-chip block h-6 w-9 rounded-[5px]" />
                </div>
                <div>
                    <div className="nsso-private-card-name truncate text-[24px] leading-[1.1] text-[#F5EFE3]">{fullName}</div>
                    <div className="mt-2.5 flex items-center justify-between gap-4 text-[10px] font-semibold leading-none tracking-[0.2em] text-[#B9B1A1]">
                        <span className="nsso-private-gold-text uppercase">{membership.tierLabel}</span>
                        {membership.memberNumber !== null && <span>{formatMemberNumber(membership.memberNumber)}</span>}
                    </div>
                </div>
            </div>
        </div>
    )
}
