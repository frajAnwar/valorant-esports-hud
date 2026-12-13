import type { TeamState } from '@val-hud/shared';

interface TeamCrestProps {
  team: TeamState;
  sizeClass?: string;
}

function CrestGlyph({
  preset,
  color,
}: {
  preset: string;
  color: string;
}) {
  switch (preset) {
    case 'owl':
      return (
        <svg viewBox="0 0 32 32" fill="none" className="h-4/5 w-4/5" aria-hidden="true">
          <path
            d="M5 7L11 11L16 7L21 11L27 7L24 19L16 27L8 19L5 7Z"
            fill={color}
            fillOpacity="0.24"
            stroke={color}
            strokeWidth="2"
          />
          <circle cx="12" cy="14" r="2" fill="#FFFFFF" />
          <circle cx="20" cy="14" r="2" fill="#FFFFFF" />
          <path d="M16 16L18 19H14L16 16Z" fill="#FFFFFF" />
        </svg>
      );
    case 'triangles':
      return (
        <svg viewBox="0 0 32 32" fill="none" className="h-4/5 w-4/5" aria-hidden="true">
          <polygon
            points="16,4 28,25 4,25"
            fill={color}
            fillOpacity="0.24"
            stroke={color}
            strokeWidth="2"
          />
          <polygon points="16,11 22,22 10,22" fill="#FFFFFF" fillOpacity="0.88" />
        </svg>
      );
    case 'phoenix':
      return (
        <svg viewBox="0 0 32 32" fill="none" className="h-4/5 w-4/5" aria-hidden="true">
          <path
            d="M16 3L20 11L29 9L22 17L26 27L16 21L6 27L10 17L3 9L12 11L16 3Z"
            fill={color}
            fillOpacity="0.28"
            stroke={color}
            strokeWidth="1.8"
          />
        </svg>
      );
    case 'vanguard':
      return (
        <svg viewBox="0 0 32 32" fill="none" className="h-4/5 w-4/5" aria-hidden="true">
          <path
            d="M5 7L16 26L27 7H21L16 17L11 7H5Z"
            fill={color}
            stroke="#FFFFFF"
            strokeWidth="1.4"
          />
        </svg>
      );
    case 'sentinel':
      return (
        <svg viewBox="0 0 32 32" fill="none" className="h-4/5 w-4/5" aria-hidden="true">
          <path
            d="M16 3L26 8V16C26 22.5 21.5 27 16 29C10.5 27 6 22.5 6 16V8L16 3Z"
            fill={color}
            fillOpacity="0.28"
            stroke={color}
            strokeWidth="2"
          />
          <path d="M16 9V23M10 15H22" stroke="#FFFFFF" strokeWidth="2" />
        </svg>
      );
    case 'dragon':
      return (
        <svg viewBox="0 0 32 32" fill="none" className="h-4/5 w-4/5" aria-hidden="true">
          <path
            d="M7 22L10 10L16 5L25 11L20 15L25 22L16 27L7 22Z"
            fill={color}
            fillOpacity="0.28"
            stroke={color}
            strokeWidth="2"
          />
          <circle cx="17" cy="11" r="1.8" fill="#FFFFFF" />
        </svg>
      );
    case 'crown':
      return (
        <svg viewBox="0 0 32 32" fill="none" className="h-4/5 w-4/5" aria-hidden="true">
          <path
            d="M4 22L7 10L13 16L16 8L19 16L25 10L28 22H4Z"
            fill={color}
            fillOpacity="0.32"
            stroke={color}
            strokeWidth="2"
          />
          <path d="M6 25H26" stroke="#FFFFFF" strokeWidth="2" />
        </svg>
      );
    case 'bolt':
      return (
        <svg viewBox="0 0 32 32" fill="none" className="h-4/5 w-4/5" aria-hidden="true">
          <polygon
            points="18,3 7,17 15,17 13,29 25,14 17,14"
            fill={color}
            stroke="#FFFFFF"
            strokeWidth="1.4"
          />
        </svg>
      );
    default:
      return null;
  }
}

export function TeamCrest({ team, sizeClass = 'h-9 w-9' }: TeamCrestProps) {
  if (team.logoUrl) {
    return (
      <img
        src={team.logoUrl}
        alt={`${team.name} logo`}
        className={`${sizeClass} object-contain drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]`}
      />
    );
  }

  if (team.crestPreset) {
    return (
      <div
        className={`${sizeClass} flex shrink-0 items-center justify-center border bg-black/40`}
        style={{ borderColor: `${team.color}88` }}
      >
        <CrestGlyph preset={team.crestPreset} color={team.color} />
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} flex shrink-0 items-center justify-center border bg-black/40 font-display text-sm font-extrabold tracking-wider text-white`}
      style={{ borderColor: `${team.color}99` }}
    >
      {team.tricode}
    </div>
  );
}
