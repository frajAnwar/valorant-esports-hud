import { AGENT_META, type MatchState } from '@val-hud/shared';
import { getAgentAsset } from '../data/valorantAssets';
import { TopScoreHeader } from './TopScoreHeader';

interface UltHistorySceneProps {
  state: MatchState;
}

function buildSmoothPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1];
    const curr = points[i];
    const midX = (prev.x + curr.x) / 2;
    d += ` C ${midX.toFixed(1)} ${prev.y.toFixed(1)}, ${midX.toFixed(1)} ${curr.y.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
  }
  return d;
}

export function UltHistoryScene({ state }: UltHistorySceneProps) {
  const samples = state.ultHistory;
  const players = state.players;

  // Chart coordinates inside SVG viewBox 0 0 1120 430
  const padLeft = 64;
  const padRight = 40;
  const padTop = 28;
  const padBottom = 44;
  const plotW = 1120 - padLeft - padRight;
  const plotH = 430 - padTop - padBottom;

  const xForIdx = (idx: number, total: number) => {
    if (total <= 1) return padLeft + plotW;
    return padLeft + (idx / (total - 1)) * plotW;
  };
  const yForPct = (pct: number) => {
    const clamped = Math.max(0, Math.min(100, pct));
    return padTop + plotH - (clamped / 100) * plotH;
  };

  // Compute non-overlapping portrait stack positions along the right axis
  const rightEndpoints = players
    .map((p, idx) => {
      const latestSample = samples[samples.length - 1];
      const pct =
        latestSample?.values[p.playerId] ??
        (p.ultMax > 0 ? Math.min(100, Math.round((p.ultPoints / p.ultMax) * 100)) : 0);
      const color = AGENT_META[p.agent]?.accentColor ?? state.teams[p.team].color;
      return {
        player: p,
        pct,
        rawY: yForPct(pct),
        color,
        idx,
      };
    })
    .sort((a, b) => a.rawY - b.rawY);

  // De-overlap circular portraits vertically within 2 columns (minGap = 54px)
  const colBuckets: [typeof rightEndpoints, typeof rightEndpoints] = [[], []];
  rightEndpoints.forEach((item, idx) => {
    colBuckets[idx % 2].push(item);
  });

  const resolveColumnPositions = (
    items: typeof rightEndpoints,
    colOffset: number
  ) => {
    const minY = padTop + 22;
    const maxY = padTop + plotH - 22;
    const minGap = 54;
    const ys = items.map((it) => Math.max(minY, Math.min(maxY, it.rawY)));
    for (let i = 1; i < ys.length; i += 1) {
      if (ys[i] - ys[i - 1] < minGap) {
        ys[i] = ys[i - 1] + minGap;
      }
    }
    if (ys.length > 0 && ys[ys.length - 1] > maxY) {
      const overflow = ys[ys.length - 1] - maxY;
      for (let i = 0; i < ys.length; i += 1) ys[i] -= overflow;
      for (let i = ys.length - 2; i >= 0; i -= 1) {
        if (ys[i + 1] - ys[i] < minGap) {
          ys[i] = Math.max(minY, ys[i + 1] - minGap);
        }
      }
    }
    return items.map((it, idx) => ({
      ...it,
      colOffset,
      adjustedY: ys[idx],
    }));
  };

  const positionedEndpoints = [
    ...resolveColumnPositions(colBuckets[0], 0),
    ...resolveColumnPositions(colBuckets[1], 88),
  ];

  return (
    <div
      className="relative h-full w-full overflow-hidden"
      style={{
        background: `radial-gradient(circle at 12% 35%, ${state.teams.teamA.color}48 0%, transparent 45%), radial-gradient(circle at 88% 35%, ${state.teams.teamB.color}48 0%, transparent 45%), #090e1a`,
      }}
    >
      <TopScoreHeader state={state} compact />

      {/* Main Centered Dark Glass Panel */}
      <div className="absolute left-1/2 top-[195px] flex h-[620px] w-[1480px] -translate-x-1/2 flex-col border border-white/10 bg-[#121928]/88 px-12 py-8 shadow-[0_30px_90px_rgba(0,0,0,0.75)] backdrop-blur-md">
        <h2 className="text-center font-hud text-sm font-bold tracking-[0.22em] text-slate-200 uppercase">
          ULT HISTORY
        </h2>

        <div className="relative mt-5 flex flex-1 items-center">
          <svg
            viewBox="0 0 1120 430"
            className="h-[430px] w-[1120px] shrink-0 overflow-visible"
          >
            {/* Horizontal grid lines 0% - 100% */}
            {[0, 20, 40, 60, 80, 100].map((pct) => {
              const y = yForPct(pct);
              return (
                <g key={pct}>
                  <line
                    x1={padLeft}
                    y1={y}
                    x2={padLeft + plotW}
                    y2={y}
                    stroke="rgba(255,255,255,0.08)"
                    strokeWidth="1"
                  />
                  <text
                    x={padLeft - 14}
                    y={y + 4}
                    textAnchor="end"
                    className="fill-slate-300 font-mono-tabular text-[13px] font-bold"
                  >
                    {pct}%
                  </text>
                </g>
              );
            })}

            {/* Vertical grid lines & X-axis labels */}
            {samples.map((sample, idx) => {
              const x = xForIdx(idx, samples.length);
              const isLast = idx === samples.length - 1;
              return (
                <g key={`${sample.label}-${idx}`}>
                  <line
                    x1={x}
                    y1={padTop}
                    x2={x}
                    y2={padTop + plotH}
                    stroke={isLast ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.06)'}
                    strokeWidth={isLast ? '1.5' : '1'}
                  />
                  <text
                    x={x}
                    y={padTop + plotH + 26}
                    textAnchor="middle"
                    className="fill-slate-300 font-mono-tabular text-[13px] font-bold"
                  >
                    {sample.label}
                  </text>
                </g>
              );
            })}

            {/* Player Smooth Ultimate Curves */}
            {players.map((player) => {
              if (samples.length === 0) return null;
              const pts = samples.map((s, idx) => ({
                x: xForIdx(idx, samples.length),
                y: yForPct(s.values[player.playerId] ?? 0),
              }));
              const color =
                AGENT_META[player.agent]?.accentColor ??
                state.teams[player.team].color;

              return (
                <path
                  key={player.playerId}
                  d={buildSmoothPath(pts)}
                  fill="none"
                  stroke={color}
                  strokeWidth="2.5"
                  strokeOpacity="0.9"
                />
              );
            })}
          </svg>

          {/* Circular Agent Portraits + Percentage Pills on Right Edge */}
          <div className="relative h-[430px] flex-1">
            {positionedEndpoints.map(({ player, pct, adjustedY, color, colOffset }) => {
              const agentAsset = getAgentAsset(player.agent);
              return (
                <div
                  key={player.playerId}
                  className="absolute flex items-center"
                  style={{
                    left: `${12 + colOffset}px`,
                    top: `${adjustedY - 22}px`,
                  }}
                >
                  <div
                    className="relative h-11 w-11 overflow-hidden rounded-full border-2 bg-[#0b101b] shadow-lg"
                    style={{ borderColor: color }}
                    title={`${player.name} (${player.agent}): ${pct}%`}
                  >
                    {agentAsset && (
                      <img
                        src={agentAsset.portraitUrl}
                        alt={player.agent}
                        className="h-full w-full object-cover"
                      />
                    )}
                  </div>
                  <span
                    className=" -ml-2 rounded px-1.5 py-0.5 font-mono-tabular text-[10px] font-extrabold text-slate-950 shadow"
                    style={{ backgroundColor: color }}
                  >
                    {pct}%
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 3-Column Bottom Sponsor Strip (matching Screenshot 2) */}
      {state.broadcast.showSponsors && (
        <div className="absolute inset-x-0 bottom-[110px] flex justify-center gap-48">
          {state.broadcast.sponsors.bottom.slice(0, 3).map((sp, i) => (
            <div key={i} className="flex w-44 flex-col items-center text-center">
              {sp.logoUrl ? (
                <img
                  src={sp.logoUrl}
                  alt={sp.label}
                  className="max-h-12 object-contain"
                />
              ) : (
                <span className="font-display text-2xl font-bold tracking-[0.14em] text-slate-200 uppercase">
                  {sp.label}
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
