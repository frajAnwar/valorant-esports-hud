import {
  AGENT_META,
  SHIELD_TIER_MAP,
  WEAPON_META,
  type AbilitySlot,
  type PlayerAbilities,
  type RoundPhase,
  type ShieldTier,
} from '@val-hud/shared';

export function safeParseJson<T = unknown>(value: unknown): T | unknown {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  if (!trimmed) return value;
  if (
    (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
    (trimmed.startsWith('[') && trimmed.endsWith(']'))
  ) {
    try {
      return JSON.parse(trimmed) as T;
    } catch {
      return value;
    }
  }
  return value;
}

export function normalizePlayerId(raw: string | undefined | null): string {
  if (!raw) return '';
  return raw.trim().toLowerCase();
}

export function extractBaseName(raw: string | undefined | null): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  const hashIdx = trimmed.indexOf('#');
  return (hashIdx >= 0 ? trimmed.slice(0, hashIdx) : trimmed).toLowerCase();
}

export function splitRiotId(raw: string): { name: string; tag?: string } {
  const trimmed = raw.trim();
  const hashIdx = trimmed.indexOf('#');
  if (hashIdx > 0 && hashIdx < trimmed.length - 1) {
    return {
      name: trimmed.slice(0, hashIdx),
      tag: trimmed.slice(hashIdx + 1),
    };
  }
  return { name: trimmed };
}

export function mapShieldTier(raw: unknown): ShieldTier {
  if (typeof raw === 'number' && SHIELD_TIER_MAP[raw]) {
    return SHIELD_TIER_MAP[raw].tier;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim().toLowerCase();
    const numeric = Number(trimmed);
    if (!Number.isNaN(numeric) && SHIELD_TIER_MAP[numeric]) {
      return SHIELD_TIER_MAP[numeric].tier;
    }
    if (trimmed === 'none' || trimmed === '0') return 'none';
    if (trimmed === 'light' || trimmed === '25') return 'light';
    if (trimmed === 'heavy' || trimmed === '50') return 'heavy';
    if (trimmed === 'regen') return 'regen';
    if (trimmed === 'unknown') return 'unknown';
  }
  return 'unknown';
}

export function inferShieldTierFromValue(armor: number): ShieldTier {
  if (armor <= 0) return 'none';
  if (armor <= 25) return 'light';
  return 'heavy';
}

export function normalizeWeaponName(raw: unknown): string {
  if (typeof raw !== 'string') return '??';
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '??' || trimmed.toLowerCase() === 'unknown') {
    return '??';
  }
  const normalized = trimmed.toLowerCase().replace(/^tx_/, '').replace(/_/g, ' ');
  for (const [key, meta] of Object.entries(WEAPON_META)) {
    if (normalized === key || normalized.includes(key)) {
      return meta.displayName;
    }
  }
  return trimmed;
}

export function normalizeAgentName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Unknown';
  const trimmed = raw.trim();
  if (!trimmed) return 'Unknown';
  for (const agentName of Object.keys(AGENT_META)) {
    if (agentName.toLowerCase() === trimmed.toLowerCase()) {
      return agentName;
    }
  }
  // Handle Overwolf GEP codenames / formatting variants
  const lower = trimmed.toLowerCase();
  if (lower === 'kayo' || lower === 'kay/o' || lower === 'grenadier') return 'KAY/O';
  if (lower === 'wraith') return 'Omen';
  if (lower === 'hunter') return 'Sova';
  if (lower === 'vampire') return 'Reyna';
  if (lower === 'clay') return 'Raze';
  if (lower === 'pandemic') return 'Viper';
  if (lower === 'thorns') return 'Sage';
  if (lower === 'gumshoe') return 'Cypher';
  if (lower === 'stealth') return 'Yoru';
  if (lower === 'sprinter') return 'Neon';
  if (lower === 'bountyhunter') return 'Fade';
  if (lower === 'deadeye') return 'Chamber';
  if (lower === 'mage') return 'Harbor';
  if (lower === 'aggrobot') return 'Gekko';
  if (lower === 'cable') return 'Deadlock';
  if (lower === 'sequoia') return 'Iso';
  if (lower === 'smonk') return 'Clove';
  if (lower === 'nox') return 'Vyse';
  return trimmed;
}

export function normalizeRoundPhase(raw: unknown): RoundPhase | null {
  if (typeof raw !== 'string') return null;
  const lower = raw.trim().toLowerCase();
  if (lower === 'shopping' || lower === 'buy' || lower === 'buy_phase') return 'shopping';
  if (lower === 'combat' || lower === 'live' || lower === 'in_round') return 'combat';
  if (lower === 'end' || lower === 'round_end') return 'end';
  if (lower === 'game_end' || lower === 'match_end') return 'game_end';
  if (lower === 'waiting' || lower === 'lobby') return 'waiting';
  return null;
}

function parseAbilitySlot(raw: unknown): AbilitySlot {
  if (typeof raw === 'boolean') {
    return { available: raw, charges: raw ? 1 : 0, maxCharges: 1 };
  }
  if (typeof raw === 'number') {
    return { available: raw > 0, charges: raw, maxCharges: Math.max(1, raw) };
  }
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    const charges = typeof obj.charges === 'number' ? obj.charges : undefined;
    const maxCharges = typeof obj.maxCharges === 'number' ? obj.maxCharges : undefined;
    const available =
      typeof obj.available === 'boolean'
        ? obj.available
        : charges !== undefined
          ? charges > 0
          : false;
    return { available, charges, maxCharges };
  }
  return { available: false, charges: 0, maxCharges: 1 };
}

export function parseAbilities(raw: unknown): PlayerAbilities | null {
  const parsed = safeParseJson<Record<string, unknown>>(raw);
  if (!parsed || typeof parsed !== 'object') return null;
  const record = parsed as Record<string, unknown>;
  return {
    c: parseAbilitySlot(record.C ?? record.c),
    q: parseAbilitySlot(record.Q ?? record.q),
    e: parseAbilitySlot(record.E ?? record.e),
    x: parseAbilitySlot(record.X ?? record.x),
  };
}

export function parseBoolean(raw: unknown, fallback = false): boolean {
  if (typeof raw === 'boolean') return raw;
  if (typeof raw === 'number') return raw !== 0;
  if (typeof raw === 'string') {
    const lower = raw.trim().toLowerCase();
    if (lower === 'true' || lower === '1' || lower === 'yes') return true;
    if (lower === 'false' || lower === '0' || lower === 'no') return false;
  }
  return fallback;
}

export function parseNumber(raw: unknown, fallback = 0): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'string') {
    const n = Number(raw.trim());
    if (Number.isFinite(n)) return n;
  }
  return fallback;
}
