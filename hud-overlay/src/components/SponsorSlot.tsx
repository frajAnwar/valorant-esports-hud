import type { SponsorSlotConfig } from '@val-hud/shared';

interface SponsorSlotProps {
  sponsor: SponsorSlotConfig;
  align: 'left' | 'right';
}

export function SponsorSlot({ sponsor, align }: SponsorSlotProps) {
  if (!sponsor.enabled) return null;
  const isLeft = align === 'left';

  return (
    <div
      className={`pointer-events-none absolute bottom-[504px] z-20 flex h-[76px] w-[344px] items-center justify-center border-y border-white/15 bg-[#0e1420]/85 px-6 backdrop-blur-md ${
        isLeft ? 'left-0 clip-sponsor-left' : 'right-0 clip-sponsor-right'
      }`}
    >
      {sponsor.logoUrl ? (
        <img
          src={sponsor.logoUrl}
          alt={sponsor.label}
          className="max-h-12 max-w-[260px] object-contain"
        />
      ) : (
        <span className="text-center font-display text-xl font-bold tracking-[0.14em] text-slate-200 uppercase">
          {sponsor.label}
        </span>
      )}
    </div>
  );
}
