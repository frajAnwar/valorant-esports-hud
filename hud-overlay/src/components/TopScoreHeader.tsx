import type { MatchState, TeamState } from '@val-hud/shared';
import { SpikeIcon } from './ValorantIcons';
import { TeamCrest } from './TeamCrest';

interface TopScoreHeaderProps {
  state: MatchState;
  compact?: boolean;
}

function getSeriesWinsNeeded(format: MatchState['seriesFormat']): number {
  if (format === 'BO1') return 1;
  if (format === 'BO3') return 2;
  return 3;
}

function formatClock(ms: number | null): string {
  if (ms === null) return '0:00';
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function TeamWingContent({
  team,
  align,
  seriesWinsNeeded,
  isMatchPoint,
}: {
  team: TeamState;
  align: 'left' | 'right';
  seriesWinsNeeded: number;
  isMatchPoint: boolean;
}) {
  const isLeft = align === 'left';

  return (
    <div
      className={`relative flex h-full flex-1 items-center justify-between overflow-hidden px-5 ${
        isLeft ? 'flex-row pl-7' : 'flex-row-reverse pr-7'
      }`}
      style={{
        background: isLeft
          ? `linear-gradient(90deg, ${team.color}99 0%, ${team.color}55 42%, rgba(12,16,26,0.94) 100%)`
          : `linear-gradient(270deg, ${team.color}99 0%, ${team.color}55 42%, rgba(12,16,26,0.94) 100%)`,
      }}
    >
      {/* Watermarked faint tricode behind team name */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute top-1/2 -translate-y-1/2 select-none font-display text-[68px] font-extrabold tracking-tighter text-white/[0.06] ${
          isLeft ? 'left-20' : 'right-20'
        }`}
      >
        {team.tricode}
      </span>

      {/* Logo/Crest + Name + Optional Match Point badge */}
      <div
        className={`relative z-10 flex min-w-0 items-center gap-3.5 ${
          isLeft ? 'flex-row' : 'flex-row-reverse text-right'
        }`}
      >
        <TeamCrest team={team} sizeClass="h-9 w-9" />
        <div className="min-w-0">
          <div className="truncate font-display text-[22px] font-bold tracking-[0.06em] text-white uppercase drop-shadow-sm leading-none">
            {team.name}
          </div>
          {isMatchPoint && (
            <div className="mt-0.5 text-[9px] font-extrabold tracking-[0.2em] text-amber-300 uppercase">
              MATCH POINT
            </div>
          )}
        </div>
      </div>

      {/* Slanted Series Score Bars + Round Score */}
      <div
        className={`relative z-10 flex items-center gap-4 ${
          isLeft ? 'flex-row' : 'flex-row-reverse'
        }`}
      >
        <div className="flex items-center gap-1" title="Series Score">
          {Array.from({ length: seriesWinsNeeded }).map((_, i) => {
            const filled = i < team.seriesScore;
            return (
              <span
                key={i}
                className="clip-ult-pip h-4 w-1.5"
                style={{
                  backgroundColor: filled ? '#FFFFFF' : 'rgba(255,255,255,0.22)',
                }}
              />
            );
          })}
        </div>

        <span className="font-display font-mono-tabular text-[34px] font-extrabold leading-none text-white">
          {team.roundsWon}
        </span>
      </div>
    </div>
  );
}

export function TopScoreHeader({ state, compact = false }: TopScoreHeaderProps) {
  const seriesWinsNeeded = getSeriesWinsNeeded(state.seriesFormat);
  const { spike, eventBanner, roundPhase, roundNumber, roundTimeRemainingMs, broadcast } =
    state;

  const teamAAlive = state.players.filter((p) => p.team === 'teamA' && p.alive).length;
  const teamBAlive = state.players.filter((p) => p.team === 'teamB' && p.alive).length;

  const attackingTeamKey =
    state.teams.teamA.side === 'attack' ? 'teamA' : 'teamB';

  const spikeRemainingSec =
    spike.planted && spike.timeRemainingMs !== null
      ? spike.timeRemainingMs / 1000
      : null;

  const spikePct =
    spike.planted && spike.timeRemainingMs !== null
      ? Math.max(0, Math.min(100, (spike.timeRemainingMs / spike.detonateDurationMs) * 100))
      : 0;

  // Critical defuse thresholds: <=7.0s (no full defuse), <=3.5s (no half defuse)
  const spikeBarColor =
    spikeRemainingSec !== null && spikeRemainingSec <= 3.5
      ? '#FF2A40'
      : spikeRemainingSec !== null && spikeRemainingSec <= 7.0
        ? '#F59E0B'
        : '#FF4655';

  if (broadcast.useNativeTimerGap && !compact) {
    return (
      <header className="pointer-events-none absolute inset-x-0 top-0 z-20">
        <div className="absolute left-[376px] top-0 h-[60px] w-[372px] border-b border-white/15 shadow-2xl">
          <TeamWingContent
            team={state.teams.teamA}
            align="left"
            seriesWinsNeeded={seriesWinsNeeded}
            isMatchPoint={broadcast.matchPointTeam === 'teamA'}
          />
        </div>
        <div className="absolute left-[1172px] top-0 h-[60px] w-[372px] border-b border-white/15 shadow-2xl">
          <TeamWingContent
            team={state.teams.teamB}
            align="right"
            seriesWinsNeeded={seriesWinsNeeded}
            isMatchPoint={broadcast.matchPointTeam === 'teamB'}
          />
        </div>
      </header>
    );
  }

  // Avoid redundant floating banner for spike_planted since topbar integrates spike clock + progress bar
  const visibleBanner =
    eventBanner && eventBanner.type !== 'spike_planted' ? eventBanner : null;

  return (
    <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-col items-center">
      {/* Main Trapezoid Broadcast Topbar */}
      <div className="relative flex h-[62px] w-[1140px] items-stretch">
        <span className="absolute top-0 left-0 z-30 h-[2px] w-14 bg-white" />
        <span className="absolute top-0 right-0 z-30 h-[2px] w-14 bg-white" />

        <div className="clip-top-bar relative flex h-full w-full items-stretch border-b border-white/20 bg-[#0b0f18]/92 shadow-[0_10px_32px_rgba(0,0,0,0.6)] backdrop-blur-md">
          <TeamWingContent
            team={state.teams.teamA}
            align="left"
            seriesWinsNeeded={seriesWinsNeeded}
            isMatchPoint={broadcast.matchPointTeam === 'teamA'}
          />

          {/* Center Clock / Spike / Round Block */}
          <div className="flex w-[148px] shrink-0 flex-col items-center justify-center border-x border-white/15 bg-[#090d16]/95 px-2">
            {spike.planted ? (
              <div
                className="animate-spike-pulse flex flex-col items-center"
                style={{ color: spikeBarColor }}
              >
                <SpikeIcon className="h-6 w-6" />
                <span className="font-mono-tabular text-[13px] font-extrabold leading-none text-white">
                  {spikeRemainingSec?.toFixed(1)}s
                </span>
              </div>
            ) : (
              <>
                <span
                  className={`font-display font-mono-tabular text-[26px] font-extrabold leading-none ${
                    roundPhase === 'combat' &&
                    roundTimeRemainingMs !== null &&
                    roundTimeRemainingMs <= 15_000
                      ? 'text-[#FF4655]'
                      : 'text-white'
                  }`}
                >
                  {formatClock(roundTimeRemainingMs)}
                </span>
                <span className="mt-1 text-[10px] font-bold tracking-[0.14em] text-slate-300 uppercase">
                  ROUND {roundNumber || 1}/24
                </span>
              </>
            )}
          </div>

          <TeamWingContent
            team={state.teams.teamB}
            align="right"
            seriesWinsNeeded={seriesWinsNeeded}
            isMatchPoint={broadcast.matchPointTeam === 'teamB'}
          />

          {/* Integrated Spike Detonation Progress Bar along bottom edge of Topbar */}
          {spike.planted && (
            <div className="absolute inset-x-7 bottom-0 z-30 h-[4px] bg-black/50">
              <div
                className="mx-auto h-full transition-[width,background-color] duration-100 ease-linear"
                style={{
                  width: `${spikePct}%`,
                  backgroundColor: spikeBarColor,
                  boxShadow: `0 0 10px ${spikeBarColor}`,
                }}
              />
            </div>
          )}
        </div>

        {/* Hanging Attacking Team Spike Badge */}
        {!compact && (
          <div
            className={`absolute top-[60px] z-20 flex h-8 w-10 items-center justify-center border border-white/25 bg-[#0b0f18]/92 text-white shadow-lg ${
              attackingTeamKey === 'teamA' ? 'left-[72px]' : 'right-[72px]'
            }`}
            style={{
              clipPath: 'polygon(0 0, 100% 0, 50% 100%)',
            }}
            title="Attacking Side"
          >
            <SpikeIcon className="-mt-1.5 h-3.5 w-3.5 text-white" />
          </div>
        )}
      </div>

      {/* Bottom Center Players-Left Alive Notch */}
      {!compact && (
        <div className="clip-center-notch -mt-[1px] flex h-[22px] w-[260px] items-center justify-between border-x border-b border-white/20 bg-[#0b0f18]/92 px-6 shadow-md">
          <div className="flex items-center gap-1">
            {Array.from({ length: 5 }).map((_, i) => (
              <span
                key={i}
                className="clip-ult-pip h-2 w-1.5 transition-opacity"
                style={{
                  backgroundColor: state.teams.teamA.color,
                  opacity: i < teamAAlive ? 1 : 0.18,
                }}
              />
            ))}
            <span className="ml-1 font-mono-tabular text-[11px] font-bold text-white">
              {teamAAlive}
            </span>
          </div>

          <span className="text-[9px] font-bold tracking-[0.14em] text-slate-300 uppercase">
            PLAYERS LEFT
          </span>

          <div className="flex items-center gap-1">
            <span className="mr-1 font-mono-tabular text-[11px] font-bold text-white">
              {teamBAlive}
            </span>
            {Array.from({ length: 5 }).map((_, i) => (
              <span
                key={i}
                className="clip-ult-pip h-2 w-1.5 transition-opacity"
                style={{
                  backgroundColor: state.teams.teamB.color,
                  opacity: i < teamBAlive ? 1 : 0.18,
                }}
              />
            ))}
          </div>
        </div>
      )}

      {/* Event Stage Pill in Top-Bar-Only Mode */}
      {!compact && broadcast.topBarOnlyMode && broadcast.eventStage && !visibleBanner && (
        <div className="mt-1.5 border border-white/15 bg-[#0b0f18]/85 px-4 py-0.5 text-[10px] font-bold tracking-[0.2em] text-slate-300 uppercase">
          {broadcast.eventStage}
        </div>
      )}

      {/* Event Banner (TECH PAUSE / MATCH POINT / TIMEOUT / FLAWLESS / CLUTCH / THRIFTY / ACE) */}
      {!compact && visibleBanner && (
        <div
          className="clip-banner mt-3 flex min-w-[360px] flex-col items-center justify-center border-y px-10 py-1.5 text-center shadow-xl backdrop-blur-md"
          style={{
            backgroundColor: 'rgba(10, 14, 22, 0.95)',
            borderColor:
              visibleBanner.type === 'tech_pause'
                ? '#F59E0B'
                : visibleBanner.type === 'ace' || visibleBanner.type === 'flawless'
                  ? '#FDE047'
                  : visibleBanner.team
                    ? state.teams[visibleBanner.team].color
                    : '#FF4655',
          }}
        >
          <span className="font-display text-2xl font-extrabold tracking-[0.14em] text-white uppercase leading-tight">
            {visibleBanner.title}
          </span>
          {(visibleBanner.subtitle ||
            (visibleBanner.type === 'timeout' &&
              visibleBanner.team &&
              state.teams[visibleBanner.team].coach)) && (
            <span className="text-[11px] font-bold tracking-[0.18em] text-slate-300 uppercase">
              {visibleBanner.subtitle}
              {visibleBanner.type === 'timeout' &&
              visibleBanner.team &&
              state.teams[visibleBanner.team].coach
                ? ` · COACH ${state.teams[visibleBanner.team].coach}`
                : ''}
            </span>
          )}
        </div>
      )}
    </header>
  );
}
