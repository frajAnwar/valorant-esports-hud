import type { MatchState, TeamEconomySummary, TeamState } from '@val-hud/shared';
import { CredsIcon } from './ValorantIcons';

interface BuyPhaseEconomyBarProps {
  state: MatchState;
}

function BuyTypeBadge({ buyType }: { buyType: TeamEconomySummary['buyType'] }) {
  const tone =
    buyType === 'FULL BUY'
      ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
      : buyType === 'ECO'
        ? 'border-rose-400/50 bg-rose-500/20 text-rose-200'
        : buyType === 'PISTOL'
          ? 'border-sky-400/50 bg-sky-500/20 text-sky-200'
          : 'border-amber-400/50 bg-amber-500/20 text-amber-200';

  return (
    <span className={`border px-2 py-0.5 text-[10px] font-extrabold tracking-[0.14em] uppercase ${tone}`}>
      {buyType}
    </span>
  );
}

function TeamEcoSide({
  team,
  eco,
  align,
}: {
  team: TeamState;
  eco: TeamEconomySummary;
  align: 'left' | 'right';
}) {
  const isLeft = align === 'left';

  return (
    <div
      className={`flex flex-1 items-center justify-between gap-4 px-5 py-2 ${
        isLeft ? 'flex-row' : 'flex-row-reverse text-right'
      }`}
      style={{
        background: isLeft
          ? `linear-gradient(90deg, ${team.color}24 0%, rgba(11,15,24,0.92) 85%)`
          : `linear-gradient(270deg, ${team.color}24 0%, rgba(11,15,24,0.92) 85%)`,
      }}
    >
      <div className={`flex items-center gap-2.5 ${isLeft ? 'flex-row' : 'flex-row-reverse'}`}>
        <BuyTypeBadge buyType={eco.buyType} />
        <div className="flex flex-col">
          <span className="text-[9px] font-bold tracking-[0.14em] text-slate-400 uppercase">
            LOSS BONUS
          </span>
          <span className="font-mono-tabular text-xs font-bold text-slate-200">
            +¤{eco.nextLossBonus.toLocaleString()}
          </span>
        </div>
      </div>

      <div className={`flex items-center gap-5 ${isLeft ? 'flex-row' : 'flex-row-reverse'}`}>
        <div className="flex flex-col">
          <span className="text-[9px] font-bold tracking-[0.14em] text-slate-400 uppercase">
            LOADOUT
          </span>
          <span className="inline-flex items-center gap-1 font-mono-tabular text-sm font-extrabold text-white">
            <CredsIcon className="h-3 w-3 text-slate-300" />
            {eco.loadoutValue.toLocaleString()}
          </span>
        </div>

        <div className="flex flex-col">
          <span className="text-[9px] font-bold tracking-[0.14em] text-slate-400 uppercase">
            BANK
          </span>
          <span className="inline-flex items-center gap-1 font-mono-tabular text-sm font-extrabold text-emerald-300">
            <CredsIcon className="h-3 w-3 text-emerald-300" />
            {eco.totalCredits.toLocaleString()}
          </span>
        </div>
      </div>
    </div>
  );
}

export function BuyPhaseEconomyBar({ state }: BuyPhaseEconomyBarProps) {
  if (state.roundPhase !== 'shopping') return null;

  return (
    <section
      aria-label="Buy Phase Team Economy Comparison"
      className="pointer-events-none absolute left-1/2 top-[96px] z-20 flex w-[920px] -translate-x-1/2 items-stretch border border-white/15 bg-[#0b0f18]/92 shadow-[0_14px_34px_rgba(0,0,0,0.65)] backdrop-blur-md"
    >
      <TeamEcoSide
        team={state.teams.teamA}
        eco={state.economy.teamA}
        align="left"
      />
      <div className="flex w-[112px] shrink-0 flex-col items-center justify-center border-x border-white/15 bg-black/60 px-2 text-center">
        <span className="text-[9px] font-extrabold tracking-[0.18em] text-[#18E2B4] uppercase">
          BUY PHASE
        </span>
        <span className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
          ECONOMY
        </span>
      </div>
      <TeamEcoSide
        team={state.teams.teamB}
        eco={state.economy.teamB}
        align="right"
      />
    </section>
  );
}
