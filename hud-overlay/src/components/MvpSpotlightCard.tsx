import type { MatchState, MvpSpotlight } from '@val-hud/shared';
import { getAgentAsset } from '../data/valorantAssets';

interface MvpSpotlightCardProps {
  mvp: MvpSpotlight;
  teams: MatchState['teams'];
}

export function MvpSpotlightCard({ mvp, teams }: MvpSpotlightCardProps) {
  const team = teams[mvp.teamKey];
  const agentAsset = getAgentAsset(mvp.agent);

  return (
    <section
      aria-label="Player MVP Spotlight"
      className="pointer-events-none absolute left-1/2 top-[340px] z-30 w-[660px] -translate-x-1/2 border border-white/25 shadow-[0_24px_70px_rgba(0,0,0,0.85)]"
      style={{
        background: `linear-gradient(135deg, rgba(16,20,30,0.96) 0%, ${team.color}B8 100%)`,
      }}
    >
      {/* 4 Crisp White Square Corner Anchors (matching Screenshot 3) */}
      <span className="absolute -left-1.5 -top-1.5 h-3 w-3 bg-white" />
      <span className="absolute -right-1.5 -top-1.5 h-3 w-3 bg-white" />
      <span className="absolute -bottom-1.5 -left-1.5 h-3 w-3 bg-white" />
      <span className="absolute -bottom-1.5 -right-1.5 h-3 w-3 bg-white" />

      {/* Top Section: Large Agent Portrait + Player Name + MVP Headline */}
      <div className="flex items-stretch border-b border-white/15">
        <div className="h-[156px] w-[156px] shrink-0 overflow-hidden bg-black/35">
          {agentAsset ? (
            <img
              src={agentAsset.portraitUrl}
              alt={mvp.agent}
              className="h-full w-full object-cover object-top"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center font-display text-3xl font-extrabold text-white/60">
              {mvp.agent.slice(0, 3).toUpperCase()}
            </div>
          )}
        </div>

        <div className="flex flex-1 flex-col justify-center px-7 py-4">
          <span className="font-hud text-sm font-semibold tracking-[0.14em] text-slate-200 uppercase">
            {mvp.teamName}&apos;S
          </span>
          <h2 className="mt-0.5 font-display text-[54px] font-extrabold tracking-wide text-white uppercase leading-none">
            {mvp.playerName}
          </h2>
          <span className="mt-1.5 font-hud text-base font-medium tracking-[0.14em] text-slate-200 uppercase">
            {mvp.headline}
          </span>
        </div>
      </div>

      {/* Bottom Stats Strip: KILLS / DEATHS / ASSISTS */}
      <div className="grid grid-cols-3 py-5 text-center">
        <div>
          <div className="text-[11px] font-bold tracking-[0.2em] text-slate-300 uppercase">
            KILLS
          </div>
          <div className="mt-1 font-display font-mono-tabular text-4xl font-extrabold text-white">
            {mvp.kills}
          </div>
        </div>
        <div>
          <div className="text-[11px] font-bold tracking-[0.2em] text-slate-300 uppercase">
            DEATHS
          </div>
          <div className="mt-1 font-display font-mono-tabular text-4xl font-extrabold text-white">
            {mvp.deaths}
          </div>
        </div>
        <div>
          <div className="text-[11px] font-bold tracking-[0.2em] text-slate-300 uppercase">
            ASSISTS
          </div>
          <div className="mt-1 font-display font-mono-tabular text-4xl font-extrabold text-white">
            {mvp.assists}
          </div>
        </div>
      </div>
    </section>
  );
}
