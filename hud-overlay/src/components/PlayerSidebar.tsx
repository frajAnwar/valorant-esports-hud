import type { PlayerState, RoundPhase, TeamState } from '@val-hud/shared';
import { PlayerCard } from './PlayerCard';

interface PlayerSidebarProps {
  team: TeamState;
  players: PlayerState[];
  align: 'left' | 'right';
  roundPhase: RoundPhase;
}

export function PlayerSidebar({
  team,
  players,
  align,
  roundPhase,
}: PlayerSidebarProps) {
  const isLeft = align === 'left';

  return (
    <aside
      aria-label={`${team.name} Roster`}
      className={`pointer-events-none absolute bottom-[20px] z-20 flex w-[344px] flex-col gap-2 ${
        isLeft ? 'left-0' : 'right-0'
      }`}
    >
      {players.map((player) => (
        <PlayerCard
          key={player.playerId}
          player={player}
          teamColor={team.color}
          align={align}
          roundPhase={roundPhase}
        />
      ))}
    </aside>
  );
}
