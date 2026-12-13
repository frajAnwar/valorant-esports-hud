import { useEffect, useRef, useState } from 'react';
import type { PlayerState, RoundPhase } from '@val-hud/shared';
import { getAgentAsset, getWeaponAsset } from '../data/valorantAssets';
import { CredsIcon, ShieldIcon, SpikeIcon } from './ValorantIcons';

interface PlayerCardProps {
  player: PlayerState;
  teamColor: string;
  align: 'left' | 'right';
  roundPhase: RoundPhase;
}

export function PlayerCard({
  player,
  teamColor,
  align,
  roundPhase,
}: PlayerCardProps) {
  const isLeft = align === 'left';
  const isBuyPhase = roundPhase === 'shopping';
  const agentAsset = getAgentAsset(player.agent);
  const weaponAsset = getWeaponAsset(player.weapon);

  // Smooth delayed white damage trail
  const currentHp =
    player.hasCompanion && player.hp !== null
      ? player.hp
      : player.alive
        ? 100
        : 0;
  const [trailHp, setTrailHp] = useState(currentHp);
  const prevHpRef = useRef(currentHp);

  useEffect(() => {
    if (currentHp < prevHpRef.current) {
      const timer = window.setTimeout(() => setTrailHp(currentHp), 320);
      prevHpRef.current = currentHp;
      return () => window.clearTimeout(timer);
    }
    prevHpRef.current = currentHp;
    setTrailHp(currentHp);
  }, [currentHp]);

  const hpPercent = Math.max(0, Math.min(100, currentHp));
  const trailPercent = Math.max(hpPercent, Math.min(100, trailHp));
  const ultPipsTotal = Math.max(1, Math.min(9, player.ultMax || 7));
  const ultFilled = Math.min(ultPipsTotal, player.ultPoints);

  return (
    <article
      className={`relative flex h-[86px] w-full overflow-hidden transition-all duration-200 ${
        isLeft ? 'clip-card-left flex-row' : 'clip-card-right flex-row-reverse'
      } ${player.alive ? 'bg-[#0b0f18]/92' : 'bg-[#090c13]/82'}`}
      style={{
        boxShadow: player.isObserved
          ? `0 0 0 1px #FFFFFF, 0 0 18px ${teamColor}66`
          : '0 6px 20px rgba(0, 0, 0, 0.55)',
      }}
    >
      {/* Full-bleed Official VALORANT Agent Portrait */}
      <div
        className="relative h-full w-[82px] shrink-0 overflow-hidden bg-[#121826]"
        style={{
          borderBottom: `2px solid ${player.alive ? teamColor : '#334155'}`,
        }}
      >
        {agentAsset ? (
          <img
            src={agentAsset.portraitUrl}
            alt={player.agent}
            className={`h-full w-full object-cover object-top transition-all duration-200 ${
              !isLeft ? '-scale-x-100' : ''
            } ${!player.alive ? 'grayscale brightness-45 opacity-60' : ''}`}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center font-display text-lg font-bold text-slate-400">
            {player.agent.slice(0, 3).toUpperCase()}
          </div>
        )}

        {player.isObserved && (
          <span
            className="absolute inset-x-0 top-0 h-[3px] bg-white"
            title="Currently Observed"
          />
        )}

        {player.hasSpike && player.alive && (
          <div
            className={`absolute bottom-1 flex h-5 w-5 items-center justify-center border border-amber-400/60 bg-[#090d14]/90 text-amber-300 ${
              isLeft ? 'right-1' : 'left-1'
            }`}
            title="Spike Carrier"
          >
            <SpikeIcon className="h-3.5 w-3.5" />
          </div>
        )}
      </div>

      {/* Player Telemetry Body */}
      <div
        className="relative flex min-w-0 flex-1 flex-col justify-between px-3 py-1.5"
        style={{
          background: isLeft
            ? `linear-gradient(90deg, ${teamColor}${player.alive ? '26' : '12'} 0%, rgba(11,15,24,0.94) 55%)`
            : `linear-gradient(270deg, ${teamColor}${player.alive ? '26' : '12'} 0%, rgba(11,15,24,0.94) 55%)`,
        }}
      >
        {/* Top Row: Name | Ult Slanted Pips (always bright!) | HP / ALIVE */}
        <div
          className={`flex items-center justify-between gap-2 ${
            isLeft ? 'flex-row' : 'flex-row-reverse'
          }`}
        >
          <span
            className={`truncate font-display text-[17px] font-bold tracking-wide uppercase leading-none ${
              player.alive ? 'text-white' : 'text-slate-400'
            }`}
          >
            {player.name}
          </span>

          {/* Slanted Parallelogram Ultimate Pips (kept high-contrast even when eliminated) */}
          <div
            className="flex shrink-0 items-center gap-[3px]"
            title={`Ultimate: ${player.ultPoints}/${player.ultMax}`}
          >
            {Array.from({ length: ultPipsTotal }).map((_, idx) => {
              const filled = idx < ultFilled;
              return (
                <span
                  key={idx}
                  className="clip-ult-pip h-2.5 w-[5px] transition-colors"
                  style={{
                    backgroundColor: player.ultReady
                      ? '#FDE047'
                      : filled
                        ? '#FFFFFF'
                        : 'rgba(255,255,255,0.2)',
                  }}
                />
              );
            })}
          </div>

          {/* HP Readout */}
          {!player.alive ? (
            <span className="font-display font-mono-tabular text-[18px] font-bold leading-none text-slate-600">
              0
            </span>
          ) : player.hasCompanion && player.hp !== null ? (
            <span
              className={`font-display font-mono-tabular text-[21px] font-extrabold leading-none ${
                player.hp <= 25 ? 'text-[#FF4655]' : 'text-white'
              }`}
            >
              {player.hp}
            </span>
          ) : (
            <span className="font-mono-tabular text-[10px] font-bold tracking-widest text-emerald-300">
              ALIVE
            </span>
          )}
        </div>

        {/* Middle: Glowing Team-Colored Health Bar */}
        <div className="relative h-[4px] w-full overflow-hidden bg-white/12">
          {player.alive && player.hasCompanion && player.hp !== null ? (
            <>
              <div
                className={`absolute top-0 bottom-0 bg-white/85 transition-[width] duration-300 ease-out ${
                  isLeft ? 'left-0' : 'right-0'
                }`}
                style={{ width: `${trailPercent}%` }}
              />
              <div
                className={`absolute top-0 bottom-0 transition-[width] duration-200 ease-out ${
                  isLeft ? 'left-0' : 'right-0'
                }`}
                style={{
                  width: `${hpPercent}%`,
                  backgroundColor: player.hp <= 25 ? '#FF4655' : teamColor,
                }}
              />
            </>
          ) : player.alive ? (
            <div
              className="observer-alive-pattern h-full w-full"
              style={{ backgroundColor: `${teamColor}88` }}
            />
          ) : null}
        </div>

        {/* Bottom Row: Dynamic Buy Phase (Weapon + Shield + Creds) vs Combat Phase (Weapon + Abilities + Shield) */}
        <div
          className={`flex items-center justify-between gap-2 pt-0.5 ${
            isLeft ? 'flex-row' : 'flex-row-reverse'
          } ${!player.alive ? 'opacity-50' : ''}`}
        >
          {/* White Gun Silhouette */}
          <div className="flex h-7 min-w-[78px] items-center">
            {weaponAsset ? (
              <img
                src={weaponAsset.killStreamIcon}
                alt={weaponAsset.displayName}
                className={`h-6 max-w-[92px] object-contain brightness-0 invert drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] ${
                  !isLeft ? '-scale-x-100' : ''
                }`}
              />
            ) : (
              <span className="text-[10px] font-bold tracking-widest text-slate-500 uppercase">
                {player.weapon === '??' ? 'HIDDEN' : player.weapon}
              </span>
            )}
          </div>

          {/* Center Slot: Abilities in Combat (or always if no buy clutter), Creds in Buy Phase */}
          {!isBuyPhase ? (
            <div className="flex items-center gap-2">
              {player.abilities && agentAsset ? (
                (['c', 'q', 'e'] as const).map((slotKey) => {
                  const slot = player.abilities![slotKey];
                  const abAsset = agentAsset.abilities[slotKey];
                  if (!abAsset?.iconUrl) return null;
                  return (
                    <img
                      key={slotKey}
                      src={abAsset.iconUrl}
                      alt={abAsset.displayName}
                      title={abAsset.displayName}
                      className={`h-4 w-4 object-contain brightness-0 invert transition-opacity ${
                        slot.available && player.alive ? 'opacity-95' : 'opacity-20'
                      }`}
                    />
                  );
                })
              ) : (
                <span className="text-[9px] font-semibold tracking-wider text-slate-500 uppercase">
                  OBS
                </span>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-1 border border-white/25 bg-black/55 px-2 py-0.5 font-mono-tabular text-[11px] font-bold text-slate-100">
              <CredsIcon className="h-2.5 w-2.5 text-slate-300" />
              <span>{player.credits.toLocaleString()}</span>
            </div>
          )}

          {/* Right Slot: Shield Icon (+ Armor value when Companion active, or Creds fallback when dead in buy phase) */}
          <div
            className={`flex min-w-[46px] items-center justify-end gap-1 ${
              isLeft ? 'flex-row' : 'flex-row-reverse'
            }`}
          >
            {player.alive && player.shieldTier !== 'none' ? (
              <div
                className="flex items-center gap-1 text-slate-200"
                title={
                  player.hasCompanion && player.shield !== null
                    ? `Shield: ${player.shield}`
                    : `Shield: ${player.shieldTier}`
                }
              >
                <ShieldIcon tier={player.shieldTier} className="h-3.5 w-3.5" />
                {player.hasCompanion && player.shield !== null && player.shield > 0 && (
                  <span className="font-mono-tabular text-[11px] font-bold text-sky-200">
                    {player.shield}
                  </span>
                )}
              </div>
            ) : !player.alive ? (
              <span className="text-[9px] font-bold tracking-wider text-slate-500 uppercase">
                ELIM
              </span>
            ) : (
              <span className="text-[9px] font-semibold tracking-wider text-slate-600 uppercase">
                —
              </span>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
