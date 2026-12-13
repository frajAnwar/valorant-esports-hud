import { useEffect, useState } from 'react';
import type { BroadcastScene } from '@val-hud/shared';
import { useMatchState } from '../hooks/useMatchState';
import { TopScoreHeader } from './TopScoreHeader';
import { PlayerSidebar } from './PlayerSidebar';
import { KillFeed } from './KillFeed';
import { SponsorSlot } from './SponsorSlot';
import { ScoreboardOverlay } from './ScoreboardOverlay';
import { MvpSpotlightCard } from './MvpSpotlightCard';
import { ObservedPlayerBar } from './ObservedPlayerBar';
import { BuyPhaseEconomyBar } from './BuyPhaseEconomyBar';
import { ClutchBanner } from './ClutchBanner';
import { UltHistoryScene } from './UltHistoryScene';
import { MatchSummaryScene } from './MatchSummaryScene';

interface HudOverlayProps {
  roomId: string;
  forcedScene?: BroadcastScene;
}

export function HudOverlay({ roomId, forcedScene }: HudOverlayProps) {
  const { matchState, status } = useMatchState({
    roomId,
    clientType: 'hud',
  });

  const [scale, setScale] = useState(1);
  const showPreviewBg =
    new URLSearchParams(window.location.search).get('preview') === 'bg';

  useEffect(() => {
    document.body.classList.remove('admin-mode');
    document.title = `VALORANT HUD (${roomId})`;

    const updateScale = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      if (vw === 1920 && vh === 1080) {
        setScale(1);
      } else {
        setScale(Math.min(vw / 1920, vh / 1080));
      }
    };
    updateScale();
    window.addEventListener('resize', updateScale);
    return () => window.removeEventListener('resize', updateScale);
  }, [roomId]);

  const activeScene: BroadcastScene =
    forcedScene ?? matchState?.broadcast.activeScene ?? 'live';

  const teamAPlayers =
    matchState?.players.filter((p) => p.team === 'teamA').slice(0, 5) ?? [];
  const teamBPlayers =
    matchState?.players.filter((p) => p.team === 'teamB').slice(0, 5) ?? [];

  const isTopBarOnly = Boolean(matchState?.broadcast.topBarOnlyMode);
  const hasCenterModal = Boolean(
    matchState?.broadcast.showScoreboardModal || matchState?.broadcast.mvpSpotlight
  );

  return (
    <main
      className="relative h-screen w-screen overflow-hidden"
      style={{
        backgroundColor: showPreviewBg ? '#0d1118' : 'transparent',
        backgroundImage: showPreviewBg
          ? 'radial-gradient(rgba(255,255,255,0.06) 1px, transparent 1px)'
          : undefined,
        backgroundSize: showPreviewBg ? '24px 24px' : undefined,
      }}
    >
      {/* Fixed 1920x1080 OBS Broadcast Canvas */}
      <div
        className="relative h-[1080px] w-[1920px] origin-top-left"
        style={{
          transform: scale !== 1 ? `scale(${scale})` : undefined,
        }}
      >
        {status !== 'connected' && (
          <div
            role="status"
            aria-live="polite"
            className="absolute bottom-4 left-1/2 z-50 -translate-x-1/2 border border-amber-400/50 bg-[#0a0e16]/90 px-4 py-1.5 text-xs font-bold tracking-widest text-amber-300 uppercase"
          >
            {status === 'connecting'
              ? `Connecting to HUD Server (room: ${roomId})...`
              : `Disconnected from HUD Server — Retrying...`}
          </div>
        )}

        {matchState && activeScene === 'ult_history' && (
          <UltHistoryScene state={matchState} />
        )}

        {matchState && activeScene === 'match_summary' && (
          <MatchSummaryScene state={matchState} />
        )}

        {matchState && activeScene === 'live' && (
          <>
            <TopScoreHeader state={matchState} />

            {!isTopBarOnly && (
              <>
                <KillFeed
                  entries={matchState.killFeed}
                  teams={matchState.teams}
                />

                {matchState.broadcast.showSponsors && (
                  <>
                    <SponsorSlot
                      sponsor={matchState.broadcast.sponsors.left}
                      align="left"
                    />
                    <SponsorSlot
                      sponsor={matchState.broadcast.sponsors.right}
                      align="right"
                    />
                  </>
                )}

                <PlayerSidebar
                  team={matchState.teams.teamA}
                  players={teamAPlayers}
                  align="left"
                  roundPhase={matchState.roundPhase}
                />
                <PlayerSidebar
                  team={matchState.teams.teamB}
                  players={teamBPlayers}
                  align="right"
                  roundPhase={matchState.roundPhase}
                />

                {!hasCenterModal && !matchState.eventBanner && (
                  <>
                    <BuyPhaseEconomyBar state={matchState} />
                    <ClutchBanner state={matchState} />
                  </>
                )}

                {matchState.broadcast.showScoreboardModal &&
                  !matchState.broadcast.mvpSpotlight && (
                    <ScoreboardOverlay state={matchState} />
                  )}

                {matchState.broadcast.mvpSpotlight && (
                  <MvpSpotlightCard
                    mvp={matchState.broadcast.mvpSpotlight}
                    teams={matchState.teams}
                  />
                )}

                {matchState.broadcast.showObservedHud && (
                  <ObservedPlayerBar state={matchState} />
                )}
              </>
            )}
          </>
        )}
      </div>
    </main>
  );
}
