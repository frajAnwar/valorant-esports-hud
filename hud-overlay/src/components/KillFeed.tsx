import type { KillFeedEntry, MatchState } from '@val-hud/shared';
import { getAgentAsset, getWeaponAsset } from '../data/valorantAssets';
import { HeadshotIcon } from './ValorantIcons';

interface KillFeedProps {
  entries: KillFeedEntry[];
  teams: MatchState['teams'];
}

export function KillFeed({ entries, teams }: KillFeedProps) {
  if (entries.length === 0) return null;

  return (
    <aside
      aria-label="Kill Feed"
      className="pointer-events-none absolute right-4 top-[96px] z-20 flex flex-col items-end gap-1.5"
    >
      {entries.map((entry) => {
        const attackerColor = entry.attackerTeam
          ? teams[entry.attackerTeam].color
          : '#E2E8F0';
        const victimColor = entry.victimTeam
          ? teams[entry.victimTeam].color
          : '#E2E8F0';
        const attackerAgent = getAgentAsset(entry.attackerAgent);
        const victimAgent = getAgentAsset(entry.victimAgent);
        const weaponAsset = getWeaponAsset(entry.weapon);

        return (
          <div
            key={entry.id}
            className="flex h-8 items-center gap-2 border border-white/15 bg-[#0a0e16]/90 px-2.5 text-xs font-bold tracking-wide shadow-lg backdrop-blur-md"
            style={{
              borderLeft: `3px solid ${attackerColor}`,
              borderRight: `3px solid ${victimColor}`,
            }}
          >
            {attackerAgent && (
              <img
                src={attackerAgent.portraitUrl}
                alt={attackerAgent.displayName}
                className="h-6 w-6 object-cover"
              />
            )}
            <span className="font-display text-sm uppercase" style={{ color: attackerColor }}>
              {entry.attackerName}
            </span>

            <div className="flex items-center gap-1 px-1.5">
              {weaponAsset ? (
                <img
                  src={weaponAsset.killStreamIcon}
                  alt={weaponAsset.displayName}
                  className="h-4 max-w-[60px] object-contain brightness-0 invert"
                />
              ) : (
                <span className="text-[10px] uppercase text-slate-300">
                  {entry.weapon}
                </span>
              )}
              {entry.headshot && (
                <HeadshotIcon className="h-3.5 w-3.5 text-[#FF4655]" />
              )}
            </div>

            <span className="font-display text-sm uppercase" style={{ color: victimColor }}>
              {entry.victimName}
            </span>
            {victimAgent && (
              <img
                src={victimAgent.portraitUrl}
                alt={victimAgent.displayName}
                className="h-6 w-6 -scale-x-100 object-cover"
              />
            )}
          </div>
        );
      })}
    </aside>
  );
}
