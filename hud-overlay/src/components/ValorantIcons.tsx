import type { ShieldTier } from '@val-hud/shared';
import { GEAR_ASSETS } from '../data/valorantAssets';

interface IconProps {
  className?: string;
}

export function SpikeIcon({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M12 2L14.8 7.5L12 10L9.2 7.5L12 2Z"
        fill="currentColor"
      />
      <path
        d="M4.2 18.5L9.5 9.2L11.2 12.2L7.5 18.5H4.2Z"
        fill="currentColor"
      />
      <path
        d="M19.8 18.5L14.5 9.2L12.8 12.2L16.5 18.5H19.8Z"
        fill="currentColor"
      />
      <circle cx="12" cy="15.5" r="2.2" fill="currentColor" />
      <path
        d="M8.5 21H15.5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="square"
      />
    </svg>
  );
}

export function CredsIcon({ className = 'h-3 w-3' }: IconProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M8 1.2L13.8 4.6V11.4L8 14.8L2.2 11.4V4.6L8 1.2Z"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <path
        d="M8 4.2V11.8M5.4 5.7L10.6 10.3M10.6 5.7L5.4 10.3"
        stroke="currentColor"
        strokeWidth="1.2"
      />
    </svg>
  );
}

export function HeadshotIcon({ className = 'h-3.5 w-3.5' }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="7" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="12" cy="12" r="2.2" fill="currentColor" />
      <path
        d="M12 2V6M12 18V22M2 12H6M18 12H22"
        stroke="currentColor"
        strokeWidth="1.8"
      />
    </svg>
  );
}

export function EliminationIcon({ className = 'h-3.5 w-3.5' }: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M10 2.5C6.4 2.5 4 5.1 4 8.3C4 10.4 5.1 12.1 6.5 13V15.5H13.5V13C14.9 12.1 16 10.4 16 8.3C16 5.1 13.6 2.5 10 2.5Z"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <circle cx="7.8" cy="8.6" r="1.1" fill="currentColor" />
      <circle cx="12.2" cy="8.6" r="1.1" fill="currentColor" />
      <path d="M8.5 15.5V17.5M11.5 15.5V17.5" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

export function ShieldIcon({
  tier,
  className = 'h-3.5 w-3.5',
}: {
  tier: ShieldTier;
  className?: string;
}) {
  if (tier === 'none') return null;

  const asset =
    tier === 'heavy'
      ? GEAR_ASSETS['heavy armor']
      : tier === 'light'
        ? GEAR_ASSETS['light armor']
        : tier === 'regen'
          ? GEAR_ASSETS['regen shield']
          : GEAR_ASSETS['light armor'];

  if (asset?.displayIcon) {
    return (
      <img
        src={asset.displayIcon}
        alt={asset.displayName}
        className={`${className} object-contain brightness-0 invert`}
      />
    );
  }

  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M10 2L16.5 4.8V9.8C16.5 13.9 13.7 16.9 10 18.2C6.3 16.9 3.5 13.9 3.5 9.8V4.8L10 2Z"
        stroke="currentColor"
        strokeWidth="1.6"
        fill={tier === 'heavy' ? 'currentColor' : 'none'}
        fillOpacity={tier === 'heavy' ? 0.35 : 0}
      />
    </svg>
  );
}
