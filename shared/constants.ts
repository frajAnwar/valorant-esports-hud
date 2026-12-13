import type { ShieldTier } from './types.js';

export const VALORANT_GAME_ID = 21640;

export const VALORANT_REQUIRED_FEATURES = [
  'gep_internal',
  'match_info',
  'me',
  'kill_feed',
  'scoreboard',
  'roster',
] as const;

export const BROADCAST_INTERVAL_MS = 100;
export const COMPANION_STALE_MS = 15_000;
export const SPIKE_DETONATE_MS = 45_000;
export const KILL_FEED_TTL_MS = 12_000;
export const KILL_FEED_MAX_ITEMS = 5;

export const ROUND_PHASE_DURATIONS_MS = {
  shopping: 30_000,
  shoppingPistol: 45_000,
  combat: 100_000,
  end: 7_000,
} as const;

export const SHIELD_TIER_MAP: Record<
  number,
  { tier: ShieldTier; label: string; maxArmor: number | null }
> = {
  0: { tier: 'none', label: 'NO SHIELD', maxArmor: 0 },
  1: { tier: 'light', label: 'LIGHT', maxArmor: 25 },
  2: { tier: 'heavy', label: 'HEAVY', maxArmor: 50 },
  3: { tier: 'unknown', label: 'SHIELD', maxArmor: null },
  4: { tier: 'regen', label: 'REGEN', maxArmor: 25 },
};

export interface AgentMeta {
  role: 'Duelist' | 'Initiator' | 'Controller' | 'Sentinel';
  accentColor: string;
  ultMax: number;
  shortCode: string;
}

export const AGENT_META: Record<string, AgentMeta> = {
  Jett: { role: 'Duelist', accentColor: '#7CE8FF', ultMax: 8, shortCode: 'JET' },
  Raze: { role: 'Duelist', accentColor: '#FF8A3D', ultMax: 8, shortCode: 'RAZ' },
  Reyna: { role: 'Duelist', accentColor: '#D65DB1', ultMax: 6, shortCode: 'REY' },
  Phoenix: { role: 'Duelist', accentColor: '#FF6B35', ultMax: 6, shortCode: 'PHX' },
  Yoru: { role: 'Duelist', accentColor: '#4D7CFE', ultMax: 7, shortCode: 'YOR' },
  Neon: { role: 'Duelist', accentColor: '#2EE6D6', ultMax: 7, shortCode: 'NEO' },
  Iso: { role: 'Duelist', accentColor: '#8B7BFF', ultMax: 7, shortCode: 'ISO' },
  Waylay: { role: 'Duelist', accentColor: '#A89BFF', ultMax: 7, shortCode: 'WAY' },
  Sova: { role: 'Initiator', accentColor: '#5BA4FF', ultMax: 8, shortCode: 'SOV' },
  Breach: { role: 'Initiator', accentColor: '#E87E45', ultMax: 9, shortCode: 'BRE' },
  Skye: { role: 'Initiator', accentColor: '#6EE7B7', ultMax: 8, shortCode: 'SKY' },
  'KAY/O': { role: 'Initiator', accentColor: '#60A5FA', ultMax: 8, shortCode: 'KAY' },
  Fade: { role: 'Initiator', accentColor: '#818CF8', ultMax: 8, shortCode: 'FAD' },
  Gekko: { role: 'Initiator', accentColor: '#A3E635', ultMax: 7, shortCode: 'GEK' },
  Tejo: { role: 'Initiator', accentColor: '#FBBF24', ultMax: 8, shortCode: 'TEJ' },
  Omen: { role: 'Controller', accentColor: '#7C8CF8', ultMax: 7, shortCode: 'OMN' },
  Brimstone: { role: 'Controller', accentColor: '#F59E0B', ultMax: 8, shortCode: 'BRM' },
  Viper: { role: 'Controller', accentColor: '#34D399', ultMax: 9, shortCode: 'VIP' },
  Astra: { role: 'Controller', accentColor: '#C084FC', ultMax: 7, shortCode: 'AST' },
  Harbor: { role: 'Controller', accentColor: '#38BDF8', ultMax: 7, shortCode: 'HAR' },
  Clove: { role: 'Controller', accentColor: '#F472B6', ultMax: 8, shortCode: 'CLV' },
  Killjoy: { role: 'Sentinel', accentColor: '#FACC15', ultMax: 9, shortCode: 'KLJ' },
  Cypher: { role: 'Sentinel', accentColor: '#E2E8F0', ultMax: 6, shortCode: 'CYP' },
  Sage: { role: 'Sentinel', accentColor: '#5EEAD4', ultMax: 8, shortCode: 'SAG' },
  Chamber: { role: 'Sentinel', accentColor: '#FDE047', ultMax: 8, shortCode: 'CHM' },
  Deadlock: { role: 'Sentinel', accentColor: '#94A3B8', ultMax: 7, shortCode: 'DLK' },
  Vyse: { role: 'Sentinel', accentColor: '#C4B5FD', ultMax: 8, shortCode: 'VYS' },
};

export type WeaponCategory =
  | 'rifle'
  | 'sniper'
  | 'smg'
  | 'shotgun'
  | 'heavy'
  | 'sidearm'
  | 'melee'
  | 'ability'
  | 'unknown';

export interface WeaponMeta {
  displayName: string;
  category: WeaponCategory;
}

export const WEAPON_META: Record<string, WeaponMeta> = {
  vandal: { displayName: 'Vandal', category: 'rifle' },
  phantom: { displayName: 'Phantom', category: 'rifle' },
  bulldog: { displayName: 'Bulldog', category: 'rifle' },
  guardian: { displayName: 'Guardian', category: 'rifle' },
  operator: { displayName: 'Operator', category: 'sniper' },
  marshal: { displayName: 'Marshal', category: 'sniper' },
  outlaw: { displayName: 'Outlaw', category: 'sniper' },
  spectre: { displayName: 'Spectre', category: 'smg' },
  stinger: { displayName: 'Stinger', category: 'smg' },
  judge: { displayName: 'Judge', category: 'shotgun' },
  bucky: { displayName: 'Bucky', category: 'shotgun' },
  odin: { displayName: 'Odin', category: 'heavy' },
  ares: { displayName: 'Ares', category: 'heavy' },
  sheriff: { displayName: 'Sheriff', category: 'sidearm' },
  ghost: { displayName: 'Ghost', category: 'sidearm' },
  frenzy: { displayName: 'Frenzy', category: 'sidearm' },
  shorty: { displayName: 'Shorty', category: 'sidearm' },
  classic: { displayName: 'Classic', category: 'sidearm' },
  knife: { displayName: 'Melee', category: 'melee' },
  melee: { displayName: 'Melee', category: 'melee' },
  '??': { displayName: '??', category: 'unknown' },
};

export const VALORANT_MAPS = [
  'Ascent',
  'Bind',
  'Haven',
  'Split',
  'Icebox',
  'Breeze',
  'Fracture',
  'Pearl',
  'Lotus',
  'Sunset',
  'Abyss',
  'Corrode',
] as const;

export const WEAPON_PRICES: Record<string, number> = {
  Vandal: 2900,
  Phantom: 2900,
  Operator: 4700,
  Odin: 3200,
  Outlaw: 2400,
  Guardian: 2250,
  Bulldog: 2050,
  Judge: 1850,
  Spectre: 1600,
  Ares: 1600,
  Stinger: 1100,
  Marshal: 950,
  Bucky: 850,
  Sheriff: 800,
  Ghost: 500,
  Frenzy: 450,
  Shorty: 300,
  Classic: 0,
  Melee: 0,
};

export const TEAM_CREST_PRESETS = [
  'owl',
  'triangles',
  'phoenix',
  'vanguard',
  'sentinel',
  'dragon',
  'crown',
  'bolt',
] as const;

export type TeamCrestPreset = (typeof TEAM_CREST_PRESETS)[number];
