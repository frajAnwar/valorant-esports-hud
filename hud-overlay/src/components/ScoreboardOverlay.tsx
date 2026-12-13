import type { MatchState, PlayerState, TeamState } from '@val-hud/shared';
import { getAgentAsset, getWeaponAsset } from '../data/valorantAssets';
import { CredsIcon, EliminationIcon, ShieldIcon, SpikeIcon } from './ValorantIcons';

interface ScoreboardOverlayProps {
  state: MatchState;
}

function ScoreboardRow({
  player,
  team,
}: {
  player: PlayerState;
  team: TeamState;
}) {
  const agentAsset = getAgentAsset(player.agent);
  const weaponAsset = getWeaponAsset(player.weapon);

  return (
    <div
      className="grid h-10 grid-cols-[230px_90px_110px_170px_110px_70px] items-center border-b border-white/10 px-3 text-sm"
      style={{
        background: `linear-gradient(90deg, ${team.color}38 0%, ${team.color}22 50%, ${team.color}18 100%)`,
      }}
    >
      {/* Agent Portrait + Player Name */}
      <div className="flex items-center gap-2.5 min-w-0">
        {agentAsset ? (
          <img
            src={agentAsset.portraitUrl}
            alt={player.agent}
            className={`h-8 w-8 shrink-0 object-cover ${!player.alive ? 'grayscale opacity-50' : ''}`}
          />
        ) : (
          <div className="h-8 w-8 shrink-0 bg-slate-800" />
        )}
        <span className="truncate font-hud text-[13px] font-semibold text-white">
          {player.name}
        </span>
      </div>

      {/* Ultimate */}
      <div className="text-center font-mono-tabular text-xs font-bold tracking-wider">
        {player.ultReady ? (
          <span className="text-amber-300">READY</span>
        ) : (
          <span className="text-slate-200">
            {player.ultPoints} / {player.ultMax}
          </span>
        )}
      </div>

      {/* K / D / A */}
      <div className="grid grid-cols-3 text-center font-mono-tabular text-xs font-bold text-slate-100">
        <span>{player.kills}</span>
        <span>{player.deaths}</span>
        <span>{player.assists}</span>
      </div>

      {/* Loadout: Weapon Silhouette + Shield */}
      <div className="flex items-center justify-center gap-3">
        {weaponAsset ? (
          <img
            src={weaponAsset.killStreamIcon}
            alt={weaponAsset.displayName}
            className="h-5 max-w-[92px] object-contain brightness-0 invert"
          />
        ) : (
          <span className="text-[10px] font-bold text-slate-500 uppercase">
            {player.weapon === '??' ? 'HIDDEN' : player.weapon}
          </span>
        )}
        {player.alive && player.shieldTier !== 'none' && (
          <ShieldIcon tier={player.shieldTier} className="h-4 w-4 text-slate-200" />
        )}
      </div>

      {/* Creds */}
      <div className="flex items-center justify-center gap-1 font-mono-tabular text-xs font-bold text-slate-100">
        <CredsIcon className="h-3 w-3 text-slate-300" />
        <span>{player.credits.toLocaleString()}</span>
      </div>

      {/* Source Status */}
      <div className="text-right font-mono-tabular text-[11px] text-slate-300">
        {player.hasCompanion && player.hp !== null ? `${player.hp}HP` : 'OBS'}
      </div>
    </div>
  );
}

export function ScoreboardOverlay({ state }: ScoreboardOverlayProps) {
  const teamAPlayers = state.players.filter((p) => p.team === 'teamA').slice(0, 5);
  const teamBPlayers = state.players.filter((p) => p.team === 'teamB').slice(0, 5);

  return (
    <section
      aria-label="Match Scoreboard"
      className="pointer-events-none absolute left-1/2 top-[220px] z-30 w-[810px] -translate-x-1/2 border border-white/20 bg-[#0b0f18]/92 shadow-[0_24px_60px_rgba(0,0,0,0.85)] backdrop-blur-md"
    >
      {/* Header Columns */}
      <div className="grid grid-cols-[230px_90px_110px_170px_110px_70px] border-b border-white/15 bg-black/55 px-3 py-2 text-[10px] font-bold tracking-[0.14em] text-slate-400 uppercase">
        <span>NAME</span>
        <span className="text-center">ULTIMATE</span>
        <span className="text-center">KDA</span>
        <span className="text-center">LOADOUT</span>
        <span className="text-center">CREDS</span>
        <span className="text-right">FEED</span>
      </div>

      {/* Team A Rows */}
      <div>
        {teamAPlayers.map((p) => (
          <ScoreboardRow key={p.playerId} player={p} team={state.teams.teamA} />
        ))}
      </div>

      {/* Center Round Win History Strip (matching Screenshots 1 & 4) */}
      <div className="flex flex-col border-y border-white/20 bg-[#070a10]/95 px-4 py-2">
        <div className="flex items-center gap-3">
          <div className="flex w-16 items-center justify-between text-xs font-bold uppercase">
            <span className="text-slate-400">
              {state.teams.teamA.side === 'attack' ? 'ATK' : 'DEF'}
            </span>
            <span className="font-mono-tabular text-base text-white">
              {state.teams.teamA.roundsWon}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {state.roundHistory.map((r) => (
              <div
                key={`a-${r.roundNumber}`}
                className="flex h-5 w-5 items-center justify-center"
                title={`Round ${r.roundNumber}: ${r.reason}`}
              >
                {r.winner === 'teamA' ? (
                  r.reason === 'detonation' || r.reason === 'defuse' ? (
                    <SpikeIcon className="h-3.5 w-3.5 text-[#38BDF8]" />
                  ) : (
                    <EliminationIcon className="h-3.5 w-3.5 text-[#38BDF8]" />
                  )
                ) : (
                  <span className="h-1 w-1 rounded-full bg-slate-700" />
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="mt-1 flex items-center gap-3">
          <div className="flex w-16 items-center justify-between text-xs font-bold uppercase">
            <span className="text-slate-400">
              {state.teams.teamB.side === 'attack' ? 'ATK' : 'DEF'}
            </span>
            <span className="font-mono-tabular text-base text-white">
              {state.teams.teamB.roundsWon}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {state.roundHistory.map((r) => (
              <div
                key={`b-${r.roundNumber}`}
                className="flex h-5 w-5 items-center justify-center"
                title={`Round ${r.roundNumber}: ${r.reason}`}
              >
                {r.winner === 'teamB' ? (
                  r.reason === 'detonation' || r.reason === 'defuse' ? (
                    <SpikeIcon className="h-3.5 w-3.5 text-[#FF4655]" />
                  ) : (
                    <EliminationIcon className="h-3.5 w-3.5 text-[#FF4655]" />
                  )
                ) : (
                  <span className="h-1 w-1 rounded-full bg-slate-700" />
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Team B Rows */}
      <div>
        {teamBPlayers.map((p) => (
          <ScoreboardRow key={p.playerId} player={p} team={state.teams.teamB} />
        ))}
      </div>
    </section>
  );
}
