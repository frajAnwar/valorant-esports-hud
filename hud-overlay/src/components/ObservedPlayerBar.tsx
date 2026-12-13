import type { MatchState } from '@val-hud/shared';
import { getAgentAsset, getWeaponAsset } from '../data/valorantAssets';
import { CredsIcon, ShieldIcon } from './ValorantIcons';

interface ObservedPlayerBarProps {
  state: MatchState;
}

export function ObservedPlayerBar({ state }: ObservedPlayerBarProps) {
  const player = state.players.find(
    (p) => p.playerId === state.observingPlayerId || p.isObserved
  );
  if (!player) return null;

  const team = state.teams[player.team];
  const agentAsset = getAgentAsset(player.agent);
  const weaponAsset = getWeaponAsset(player.weapon);

  return (
    <aside
      aria-label="Observed Player HUD"
      className="pointer-events-none absolute bottom-[20px] left-1/2 z-20 flex h-[74px] -translate-x-1/2 items-stretch border border-white/20 bg-[#0b0f18]/92 shadow-[0_14px_40px_rgba(0,0,0,0.75)] backdrop-blur-md"
      style={{ borderTop: `2px solid ${team.color}` }}
    >
      {/* Agent Portrait + Player Name */}
      <div className="flex items-center gap-3 border-r border-white/15 px-3 pr-4">
        {agentAsset && (
          <img
            src={agentAsset.portraitUrl}
            alt={player.agent}
            className="h-14 w-14 object-cover"
          />
        )}
        <div>
          <div className="text-[10px] font-bold tracking-[0.14em] uppercase" style={{ color: team.color }}>
            SPECTATING // {team.tricode}
          </div>
          <div className="font-display text-2xl font-extrabold tracking-wide text-white uppercase leading-tight">
            {player.name}
          </div>
        </div>
      </div>

      {/* Shield + HP */}
      <div className="flex items-center gap-3 border-r border-white/15 px-5">
        {player.shieldTier !== 'none' && (
          <div className="flex flex-col items-center">
            <ShieldIcon tier={player.shieldTier} className="h-5 w-5 text-sky-300" />
            <span className="font-mono-tabular text-[11px] font-bold text-sky-200">
              {player.hasCompanion && player.shield !== null
                ? player.shield
                : player.shieldTier.toUpperCase()}
            </span>
          </div>
        )}
        <span className="font-display font-mono-tabular text-[40px] font-extrabold leading-none text-white">
          {!player.alive
            ? '0'
            : player.hasCompanion && player.hp !== null
              ? player.hp
              : 'ALIVE'}
        </span>
      </div>

      {/* Official Ability Icons (C, Q, E, X) */}
      <div className="flex items-center gap-3 border-r border-white/15 px-5">
        {(['c', 'q', 'e', 'x'] as const).map((slotKey) => {
          const abAsset = agentAsset?.abilities[slotKey];
          const slotState =
            slotKey === 'x'
              ? { available: player.ultReady }
              : player.abilities?.[slotKey] ?? { available: true };
          const dimmed = !player.alive || !slotState.available;

          return (
            <div key={slotKey} className="flex flex-col items-center gap-1">
              {abAsset?.iconUrl ? (
                <img
                  src={abAsset.iconUrl}
                  alt={abAsset.displayName}
                  className={`h-7 w-7 object-contain brightness-0 invert transition-opacity ${
                    dimmed ? 'opacity-25' : 'opacity-95'
                  }`}
                />
              ) : (
                <div className="flex h-7 w-7 items-center justify-center border border-white/20 text-xs font-bold uppercase">
                  {slotKey}
                </div>
              )}
              <span className="border border-white/25 bg-black/60 px-1.5 text-[9px] font-bold uppercase text-slate-300">
                {slotKey.toUpperCase()}
              </span>
            </div>
          );
        })}
      </div>

      {/* Weapon + Creds */}
      <div className="flex items-center gap-4 px-5">
        {weaponAsset ? (
          <img
            src={weaponAsset.killStreamIcon}
            alt={weaponAsset.displayName}
            className="h-8 max-w-[110px] object-contain brightness-0 invert"
          />
        ) : (
          <span className="text-xs font-bold uppercase text-slate-400">
            {player.weapon}
          </span>
        )}
        <div className="flex items-center gap-1 font-mono-tabular text-sm font-bold text-slate-200">
          <CredsIcon className="h-3.5 w-3.5 text-slate-300" />
          <span>{player.credits.toLocaleString()}</span>
        </div>
      </div>
    </aside>
  );
}
