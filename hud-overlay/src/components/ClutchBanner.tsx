import type { MatchState } from '@val-hud/shared';
import { getAgentAsset, getWeaponAsset } from '../data/valorantAssets';

interface ClutchBannerProps {
  state: MatchState;
}

export function ClutchBanner({ state }: ClutchBannerProps) {
  const clutch = state.clutch;
  if (!clutch || !clutch.active) return null;

  const team = state.teams[clutch.team];
  const agentAsset = getAgentAsset(clutch.agent);
  const weaponAsset = getWeaponAsset(clutch.weapon);
  const label = clutch.is1v1
    ? '1v1 DUEL'
    : `1v${clutch.opponentsAlive} CLUTCH`;

  return (
    <aside
      aria-label="Active Clutch Situation"
      className="pointer-events-none absolute left-1/2 top-[98px] z-20 flex h-[62px] -translate-x-1/2 items-stretch border border-white/25 bg-[#0a0e16]/94 shadow-[0_16px_42px_rgba(0,0,0,0.75)] backdrop-blur-md"
      style={{
        borderLeft: `4px solid ${team.color}`,
        borderRight: `4px solid ${team.color}`,
      }}
    >
      {agentAsset && (
        <img
          src={agentAsset.portraitUrl}
          alt={clutch.agent}
          className="h-full w-[62px] shrink-0 object-cover object-top"
        />
      )}

      <div className="flex items-center gap-5 px-5">
        <div>
          <div
            className="text-[10px] font-extrabold tracking-[0.2em] uppercase"
            style={{ color: team.color }}
          >
            {team.tricode} // {label}
          </div>
          <div className="font-display text-2xl font-extrabold tracking-wide text-white uppercase leading-none">
            {clutch.playerName}
          </div>
        </div>

        <div className="flex items-center gap-4 border-l border-white/15 pl-4">
          {clutch.hp !== null && (
            <span
              className={`font-display font-mono-tabular text-2xl font-extrabold leading-none ${
                clutch.hp <= 25 ? 'text-[#FF4655]' : 'text-white'
              }`}
            >
              {clutch.hp} HP
            </span>
          )}
          {weaponAsset && (
            <img
              src={weaponAsset.killStreamIcon}
              alt={weaponAsset.displayName}
              className="h-5 max-w-[84px] object-contain brightness-0 invert"
            />
          )}
        </div>
      </div>
    </aside>
  );
}
