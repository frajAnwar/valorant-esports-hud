import type { MapResultEntry, MatchState, PlayerState, TeamState } from '@val-hud/shared';
import { getAgentAsset, getMapAsset } from '../data/valorantAssets';
import { TeamCrest } from './TeamCrest';

interface MatchSummarySceneProps {
  state: MatchState;
}

function TeamStatsRow({
  player,
  team,
  align,
}: {
  player: PlayerState;
  team: TeamState;
  align: 'left' | 'right';
}) {
  const isLeft = align === 'left';
  const agentAsset = getAgentAsset(player.agent);

  return (
    <div
      className={`flex h-[68px] items-stretch overflow-hidden border border-white/10 bg-[#141a27]/90 shadow-lg ${
        isLeft ? 'flex-row' : 'flex-row-reverse'
      }`}
    >
      {/* Colored KDA Block */}
      <div
        className="flex w-[64px] shrink-0 items-center justify-center font-display text-sm font-extrabold tracking-wider text-white uppercase"
        style={{ backgroundColor: team.color }}
      >
        KDA
      </div>

      {/* Stat + Player Name */}
      <div
        className={`flex flex-1 flex-col justify-center px-4 ${
          isLeft ? 'items-start text-left' : 'items-end text-right'
        }`}
      >
        <div className="font-display font-mono-tabular text-2xl font-extrabold leading-none text-white">
          {player.kills}/{player.deaths}/{player.assists}
        </div>
        <div className="mt-1 text-xs font-semibold text-slate-300">
          {player.name}
        </div>
      </div>

      {/* Agent Portrait */}
      <div className="h-full w-[68px] shrink-0 overflow-hidden bg-black/40">
        {agentAsset && (
          <img
            src={agentAsset.portraitUrl}
            alt={player.agent}
            className={`h-full w-full object-cover object-top ${
              !isLeft ? '-scale-x-100' : ''
            }`}
          />
        )}
      </div>
    </div>
  );
}

function MapResultCard({
  entry,
  teams,
}: {
  entry: MapResultEntry;
  teams: MatchState['teams'];
}) {
  const mapAsset = getMapAsset(entry.map);
  const winnerTeam = entry.winnerKey ? teams[entry.winnerKey] : null;
  const headerText =
    entry.pickType === 'decider'
      ? 'DECIDER'
      : `PICK - ${entry.pickedByTricode ?? 'TBD'}`;

  return (
    <div className="flex w-[285px] flex-col">
      <div className="border border-b-0 border-white/15 bg-[#121825]/95 py-2.5 text-center text-[11px] font-bold tracking-[0.2em] text-slate-200 uppercase">
        {headerText}
      </div>

      <div className="relative flex h-[430px] flex-col items-center justify-between overflow-hidden border border-white/15 bg-[#0e1420] py-8">
        {mapAsset && (
          <img
            src={mapAsset.splash}
            alt={entry.map}
            className="absolute inset-0 h-full w-full object-cover brightness-[0.45] saturate-75"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/30 to-black/85" />

        {/* Winner Emblem / Live Status */}
        <div className="relative z-10 mt-10 flex flex-col items-center text-center">
          {winnerTeam ? (
            <>
              <TeamCrest team={winnerTeam} sizeClass="h-14 w-14" />
              <span className="mt-2 text-xs font-bold tracking-[0.18em] text-white uppercase">
                {winnerTeam.tricode} WIN
              </span>
            </>
          ) : entry.status === 'live' ? (
            <span className="border border-[#FF4655] bg-[#FF4655]/25 px-3 py-1 text-xs font-extrabold tracking-[0.2em] text-white uppercase">
              LIVE NOW
            </span>
          ) : (
            <span className="text-xs font-bold tracking-[0.2em] text-slate-400 uppercase">
              UPCOMING
            </span>
          )}
        </div>

        {/* Score + Map Name */}
        <div className="relative z-10 flex flex-col items-center text-center">
          <div className="font-display font-mono-tabular text-5xl font-extrabold tracking-tight text-white">
            {entry.scoreA} : {entry.scoreB}
          </div>
          <div className="mt-1.5 text-xs font-bold tracking-[0.24em] text-slate-200 uppercase">
            {entry.map}
          </div>
        </div>
      </div>
    </div>
  );
}

export function MatchSummaryScene({ state }: MatchSummarySceneProps) {
  const { teamA, teamB } = state.teams;
  const teamAPlayers = state.players.filter((p) => p.team === 'teamA').slice(0, 5);
  const teamBPlayers = state.players.filter((p) => p.team === 'teamB').slice(0, 5);

  const maps: MapResultEntry[] =
    state.broadcast.mapResults.length > 0
      ? state.broadcast.mapResults
      : [
          {
            map: state.map,
            pickType: 'decider',
            winnerKey: null,
            scoreA: teamA.roundsWon,
            scoreB: teamB.roundsWon,
            status: 'live',
          },
        ];

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#0b1019] px-16 py-10">
      {/* Subtle atmospheric radial sheen */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(circle at 18% 20%, ${teamA.color}22 0%, transparent 45%), radial-gradient(circle at 82% 20%, ${teamB.color}22 0%, transparent 45%)`,
        }}
      />

      {/* Top Left Header (matching Screenshot 5) */}
      <header className="relative z-10 flex items-center gap-4">
        <span className="h-12 w-1.5 bg-[#18E2B4]" />
        <div>
          <h1 className="font-display text-4xl font-extrabold tracking-wider text-white uppercase leading-none">
            MATCH SUMMARY
          </h1>
          <p className="mt-1 text-xs font-semibold tracking-[0.14em] text-slate-400 uppercase">
            {state.broadcast.tournamentName}
          </p>
        </div>
      </header>

      {/* Center Team vs Team Final Score Banner */}
      <div className="relative z-10 mt-6 flex items-center justify-center gap-10">
        <div className="flex items-center gap-5">
          <span className="font-display text-4xl font-extrabold tracking-wide text-white uppercase">
            {teamA.name}
          </span>
          <TeamCrest team={teamA} sizeClass="h-20 w-20" />
        </div>

        <div className="flex flex-col items-center px-6">
          <span className="text-[11px] font-bold tracking-[0.22em] text-slate-400 uppercase">
            FINAL SCORE
          </span>
          <div className="mt-1 font-display font-mono-tabular text-6xl font-extrabold leading-none text-white">
            {teamA.seriesScore} : {teamB.seriesScore}
          </div>
        </div>

        <div className="flex items-center gap-5">
          <TeamCrest team={teamB} sizeClass="h-20 w-20" />
          <span className="font-display text-4xl font-extrabold tracking-wide text-white uppercase">
            {teamB.name}
          </span>
        </div>
      </div>

      {/* Main 3-Column Body: Team A Stats | Map Results | Team B Stats */}
      <div className="relative z-10 mt-14 grid grid-cols-[360px_1fr_360px] items-start gap-10">
        {/* Left Team Stats */}
        <section aria-label={`${teamA.name} Stats`}>
          <div className="mb-3 flex items-center justify-between text-xs font-bold tracking-[0.18em] text-slate-400 uppercase">
            <span>TEAM STATS</span>
            <span className="text-white">{teamA.tricode}</span>
          </div>
          <div className="flex flex-col gap-3">
            {teamAPlayers.map((p) => (
              <TeamStatsRow key={p.playerId} player={p} team={teamA} align="left" />
            ))}
          </div>
        </section>

        {/* Center Map Results */}
        <section aria-label="Map Results" className="flex flex-col items-center">
          <div className="mb-3 text-xs font-bold tracking-[0.2em] text-slate-400 uppercase">
            MAP RESULTS
          </div>
          <div className="flex flex-wrap justify-center gap-5">
            {maps.slice(0, 3).map((m, idx) => (
              <MapResultCard key={`${m.map}-${idx}`} entry={m} teams={state.teams} />
            ))}
          </div>
        </section>

        {/* Right Team Stats */}
        <section aria-label={`${teamB.name} Stats`}>
          <div className="mb-3 flex items-center justify-between text-xs font-bold tracking-[0.18em] text-slate-400 uppercase">
            <span className="text-white">{teamB.tricode}</span>
            <span>TEAM STATS</span>
          </div>
          <div className="flex flex-col gap-3">
            {teamBPlayers.map((p) => (
              <TeamStatsRow key={p.playerId} player={p} team={teamB} align="right" />
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
