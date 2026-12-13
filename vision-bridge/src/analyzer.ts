import { PNG } from 'pngjs';
import {
  VALORANT_GAME_ID,
  type OverwolfRawEvent,
  type ShieldTier,
} from '@val-hud/shared';
import type { PlayerRoiConfig, RoiRect, VisionCalibration } from './calibration.js';

export interface AnalyzedPlayer {
  slot: number;
  team: 'teamA' | 'teamB';
  name: string;
  agent: string;
  alive: boolean;
  hp: number;
  shield: number;
  shieldTier: ShieldTier;
  ultReady: boolean;
  isObserved: boolean;
  abilities: { C: boolean; Q: boolean; E: boolean; X: boolean };
}

export type FrameInvalidReason =
  | 'resolution_mismatch'
  | 'flashbang'
  | 'loading_screen'
  | 'hud_not_visible';

export type FrameAnalysisResult =
  | {
      valid: false;
      reason: FrameInvalidReason;
    }
  | {
      valid: true;
      timestamp: number;
      spikePlanted: boolean;
      observedSlot: number | null;
      players: AnalyzedPlayer[];
    };

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function scaleRect(
  rect: RoiRect,
  sx: number,
  sy: number,
  maxW: number,
  maxH: number
): RoiRect {
  const x = clamp(Math.round(rect.x * sx), 0, Math.max(0, maxW - 1));
  const y = clamp(Math.round(rect.y * sy), 0, Math.max(0, maxH - 1));
  const w = clamp(Math.round(rect.w * sx), 1, Math.max(1, maxW - x));
  const h = clamp(Math.round(rect.h * sy), 1, Math.max(1, maxH - y));
  return { x, y, w, h };
}

function getPixel(png: PNG, x: number, y: number): [number, number, number] {
  const cx = clamp(Math.round(x), 0, png.width - 1);
  const cy = clamp(Math.round(y), 0, png.height - 1);
  const idx = (cy * png.width + cx) * 4;
  return [png.data[idx], png.data[idx + 1], png.data[idx + 2]];
}

function luma(r: number, g: number, b: number): number {
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

function avgRectLuma(png: PNG, rect: RoiRect, step = 2): number {
  let sum = 0;
  let count = 0;
  const s = Math.max(1, step);
  for (let y = rect.y; y < rect.y + rect.h; y += s) {
    for (let x = rect.x; x < rect.x + rect.w; x += s) {
      const [r, g, b] = getPixel(png, x, y);
      sum += luma(r, g, b);
      count += 1;
    }
  }
  return count > 0 ? sum / count : 0;
}

function scanHpFill(png: PNG, rect: RoiRect, reverse: boolean): number {
  const totalCols = Math.max(1, rect.w);
  const rowSamples = Math.min(5, Math.max(1, rect.h));
  const rowOffsets: number[] = [];
  for (let r = 0; r < rowSamples; r += 1) {
    const frac = rowSamples === 1 ? 0.5 : (r + 0.5) / rowSamples;
    rowOffsets.push(rect.y + clamp(Math.floor(rect.h * frac), 0, Math.max(0, rect.h - 1)));
  }

  let filledCols = 0;
  let consecutiveEmpty = 0;

  for (let i = 0; i < totalCols; i += 1) {
    const x = reverse ? rect.x + rect.w - 1 - i : rect.x + i;
    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    for (const ry of rowOffsets) {
      const [pr, pg, pb] = getPixel(png, x, ry);
      rSum += pr;
      gSum += pg;
      bSum += pb;
    }
    const r = rSum / rowOffsets.length;
    const g = gSum / rowOffsets.length;
    const b = bSum / rowOffsets.length;

    const maxCh = Math.max(r, g, b);
    const minCh = Math.min(r, g, b);
    const chroma = maxCh - minCh;
    const lum = luma(r, g, b);

    // Covers colored bars (teal/red/yellow/purple colorblind) or crisp white HP fill,
    // while ignoring desaturated sky/clouds behind an empty bar.
    const isFilled = (maxCh > 105 && chroma > 45) || lum > 0.72;
    if (isFilled) {
      filledCols = i + 1;
      consecutiveEmpty = 0;
    } else {
      consecutiveEmpty += 1;
      if (consecutiveEmpty >= 4) break;
    }
  }

  return clamp(Math.round((filledCols / totalCols) * 100), 0, 100);
}

function scanShieldValue(png: PNG, rect: RoiRect): { shield: number; tier: ShieldTier } {
  const avg = avgRectLuma(png, rect, 1);
  if (avg < 0.25) return { shield: 0, tier: 'none' };
  if (avg < 0.58) return { shield: 25, tier: 'light' };
  return { shield: 50, tier: 'heavy' };
}

function detectSpikeRedRatio(png: PNG, rect: RoiRect): number {
  let redCount = 0;
  let total = 0;
  for (let y = rect.y; y < rect.y + rect.h; y += 2) {
    for (let x = rect.x; x < rect.x + rect.w; x += 2) {
      const [r, g, b] = getPixel(png, x, y);
      if (r > 165 && r > g * 1.65 && r > b * 1.65) {
        redCount += 1;
      }
      total += 1;
    }
  }
  return total > 0 ? redCount / total : 0;
}

export class VisionAnalyzer {
  constructor(private calibration: VisionCalibration) {}

  updateCalibration(next: VisionCalibration): void {
    this.calibration = next;
  }

  analyzePngBuffer(buffer: Buffer, timestamp = Date.now()): FrameAnalysisResult {
    const png = PNG.sync.read(buffer);
    return this.analyzePng(png, timestamp);
  }

  analyzePng(png: PNG, timestamp = Date.now()): FrameAnalysisResult {
    if (png.width < 640 || png.height < 360) {
      return { valid: false, reason: 'resolution_mismatch' };
    }

    const baseW = Math.max(1, this.calibration.width);
    const baseH = Math.max(1, this.calibration.height);
    const sx = png.width / baseW;
    const sy = png.height / baseH;

    // 1. Flashbang & black loading-screen guards
    const centerRect = scaleRect({ x: 360, y: 200, w: 1200, h: 640 }, sx, sy, png.width, png.height);
    const centerLuma = avgRectLuma(png, centerRect, Math.max(12, Math.round(40 * sx)));
    if (centerLuma > 0.88) {
      return { valid: false, reason: 'flashbang' };
    }

    const anchorRect = scaleRect(this.calibration.scorebarAnchor, sx, sy, png.width, png.height);
    const anchorLuma = avgRectLuma(png, anchorRect, Math.max(1, Math.round(4 * sx)));
    if (centerLuma < 0.025 && anchorLuma < 0.025) {
      return { valid: false, reason: 'loading_screen' };
    }

    // 2. Observer top scorebar dark-anchor guard (prevents menu / desktop false reads)
    if (anchorLuma > 0.65) {
      return { valid: false, reason: 'hud_not_visible' };
    }

    const spikeRect = scaleRect(this.calibration.spikeBox, sx, sy, png.width, png.height);
    const spikeRatio = detectSpikeRedRatio(png, spikeRect);
    const spikePlanted = spikeRatio >= 0.15;

    let observedSlot: number | null = null;
    let bestObservedScore = 0.45;

    const players: AnalyzedPlayer[] = this.calibration.players.map((cfg: PlayerRoiConfig) => {
      const reverse = cfg.team === 'teamB';
      const hpRect = scaleRect(cfg.hpBar, sx, sy, png.width, png.height);
      const shieldRect = scaleRect(cfg.shieldBar, sx, sy, png.width, png.height);
      const obsRect = scaleRect(cfg.observedBorder, sx, sy, png.width, png.height);
      const ultRect = scaleRect(cfg.ultReady, sx, sy, png.width, png.height);
      const cRect = scaleRect(cfg.abilities.c, sx, sy, png.width, png.height);
      const qRect = scaleRect(cfg.abilities.q, sx, sy, png.width, png.height);
      const eRect = scaleRect(cfg.abilities.e, sx, sy, png.width, png.height);

      const hp = scanHpFill(png, hpRect, reverse);
      const alive = hp > 0;
      const { shield, tier } = alive
        ? scanShieldValue(png, shieldRect)
        : { shield: 0, tier: 'none' as ShieldTier };

      const obsScore = avgRectLuma(png, obsRect, 2);
      if (alive && obsScore > bestObservedScore) {
        bestObservedScore = obsScore;
        observedSlot = cfg.slot;
      }

      const ultScore = avgRectLuma(png, ultRect, 2);
      const ultReady = ultScore > 0.58;

      const cAvail = alive && avgRectLuma(png, cRect, 2) > 0.45;
      const qAvail = alive && avgRectLuma(png, qRect, 2) > 0.45;
      const eAvail = alive && avgRectLuma(png, eRect, 2) > 0.45;

      return {
        slot: cfg.slot,
        team: cfg.team,
        name: cfg.name,
        agent: cfg.agent,
        alive,
        hp,
        shield,
        shieldTier: tier,
        ultReady,
        isObserved: false,
        abilities: { C: cAvail, Q: qAvail, E: eAvail, X: ultReady },
      };
    });

    if (observedSlot !== null) {
      const found = players.find((p) => p.slot === observedSlot);
      if (found) found.isObserved = true;
    }

    return {
      valid: true,
      timestamp,
      spikePlanted,
      observedSlot,
      players,
    };
  }
}

function median(nums: number[]): number {
  const sorted = [...nums].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

function majorityBoolean(values: boolean[]): boolean {
  let trues = 0;
  for (const v of values) {
    if (v) trues += 1;
  }
  return trues > values.length / 2;
}

function majorityShieldTier(samples: AnalyzedPlayer[]): { shield: number; shieldTier: ShieldTier } {
  const counts = new Map<ShieldTier, number>();
  for (const s of samples) {
    counts.set(s.shieldTier, (counts.get(s.shieldTier) ?? 0) + 1);
  }
  let bestTier: ShieldTier = samples[samples.length - 1]?.shieldTier ?? 'none';
  let bestCount = -1;
  for (const [tier, count] of counts.entries()) {
    if (count > bestCount) {
      bestCount = count;
      bestTier = tier;
    }
  }
  const shield = bestTier === 'heavy' ? 50 : bestTier === 'light' ? 25 : 0;
  return { shield, shieldTier: bestTier };
}

export class FrameConsensus {
  private static readonly HEARTBEAT_MS = 5_000;
  private static readonly SPIKE_DETONATE_THRESHOLD_MS = 43_000;

  private window: Extract<FrameAnalysisResult, { valid: true }>[] = [];
  private rosterSeeded = false;
  private prevSpikePlanted = false;
  private spikePlantedAt: number | null = null;
  private prevObservedSlot: number | null = null;
  private prevHp = new Map<number, number>();
  private prevAlive = new Map<number, boolean>();
  private prevShieldTier = new Map<number, ShieldTier>();
  private prevUltReady = new Map<number, boolean>();
  private prevAbilitiesKey = new Map<number, string>();
  private lastEmitAt = new Map<number, number>();
  private everAliveSlots = new Set<number>();
  private prevTotalAlive: number | null = null;
  private currentPhase: 'shopping' | 'combat' | 'end' = 'combat';

  constructor(private readonly windowSize = 3) {}

  resetRoster(): void {
    this.window = [];
    this.rosterSeeded = false;
    this.prevObservedSlot = null;
    this.prevHp.clear();
    this.prevAlive.clear();
    this.prevShieldTier.clear();
    this.prevUltReady.clear();
    this.prevAbilitiesKey.clear();
    this.lastEmitAt.clear();
    this.everAliveSlots.clear();
    this.prevTotalAlive = null;
    this.currentPhase = 'combat';
  }

  pushFrame(
    frame: FrameAnalysisResult,
    roomId: string
  ): { events: OverwolfRawEvent[]; skippedReason?: string } {
    if (!frame.valid) {
      return { events: [], skippedReason: frame.reason };
    }

    this.window.push(frame);
    if (this.window.length > this.windowSize) {
      this.window.shift();
    }
    if (this.window.length < Math.min(2, this.windowSize)) {
      return { events: [] };
    }

    const now = frame.timestamp;
    const events: OverwolfRawEvent[] = [];

    // Seed roster once on first consensus (or after resetRoster)
    if (!this.rosterSeeded) {
      this.rosterSeeded = true;
      events.push({
        roomId,
        role: 'observer',
        gameId: VALORANT_GAME_ID,
        timestamp: now,
        kind: 'info_update',
        feature: 'match_info',
        key: 'round_phase',
        value: this.currentPhase,
      });
      for (const p of frame.players) {
        events.push({
          roomId,
          role: 'observer',
          gameId: VALORANT_GAME_ID,
          timestamp: now,
          kind: 'info_update',
          feature: 'roster',
          key: `roster_${p.slot}`,
          value: {
            name: p.name,
            player_id: p.name,
            character: p.agent,
            team: p.team === 'teamA' ? 0 : 1,
          },
        });
      }
    }

    // Compute per-player consensus first so round lifecycle & telemetry stay consistent
    interface ConsensusPlayerState {
      base: AnalyzedPlayer;
      alive: boolean;
      hp: number;
      shield: number;
      shieldTier: ShieldTier;
      ultReady: boolean;
      abilities: { C: boolean; Q: boolean; E: boolean; X: boolean };
    }

    const consensusPlayers: ConsensusPlayerState[] = [];
    for (let idx = 0; idx < frame.players.length; idx += 1) {
      const base = frame.players[idx];
      const samples = this.window.map((f) => f.players[idx]).filter(Boolean);
      const alive = majorityBoolean(samples.map((s) => s.alive));
      const hp = alive ? median(samples.map((s) => s.hp)) : 0;
      const { shield, shieldTier } = alive
        ? majorityShieldTier(samples)
        : { shield: 0, shieldTier: 'none' as ShieldTier };
      const ultReady = majorityBoolean(samples.map((s) => s.ultReady));
      const abilities = {
        C: alive && majorityBoolean(samples.map((s) => s.abilities.C)),
        Q: alive && majorityBoolean(samples.map((s) => s.abilities.Q)),
        E: alive && majorityBoolean(samples.map((s) => s.abilities.E)),
        X: ultReady,
      };
      if (alive) {
        this.everAliveSlots.add(base.slot);
      }
      consensusPlayers.push({ base, alive, hp, shield, shieldTier, ultReady, abilities });
    }

    let activeTeamA = 0;
    let activeTeamB = 0;
    let aliveTeamA = 0;
    let aliveTeamB = 0;
    let totalAlive = 0;
    let minAliveHp = 100;

    for (const cp of consensusPlayers) {
      if (this.everAliveSlots.has(cp.base.slot)) {
        if (cp.base.team === 'teamA') activeTeamA += 1;
        else activeTeamB += 1;
      }
      if (cp.alive) {
        totalAlive += 1;
        if (cp.base.team === 'teamA') aliveTeamA += 1;
        else aliveTeamB += 1;
        if (cp.hp < minAliveHp) minAliveHp = cp.hp;
      }
    }

    const isRespawnTransition =
      this.prevTotalAlive !== null &&
      this.everAliveSlots.size > 0 &&
      this.prevTotalAlive < this.everAliveSlots.size &&
      totalAlive === this.everAliveSlots.size &&
      minAliveHp >= 95;

    // Majority vote spikePlanted
    const spikeVotes = this.window.filter((f) => f.spikePlanted).length;
    const spikePlanted = spikeVotes > this.window.length / 2;

    if (spikePlanted && !this.prevSpikePlanted) {
      this.spikePlantedAt = now;
      events.push({
        roomId,
        role: 'observer',
        gameId: VALORANT_GAME_ID,
        timestamp: now,
        kind: 'game_event',
        feature: 'match_info',
        key: 'spike_planted',
        value: true,
      });
    } else if (!spikePlanted && this.prevSpikePlanted) {
      const plantedElapsed =
        this.spikePlantedAt !== null ? now - this.spikePlantedAt : 0;
      if (plantedElapsed >= FrameConsensus.SPIKE_DETONATE_THRESHOLD_MS) {
        events.push({
          roomId,
          role: 'observer',
          gameId: VALORANT_GAME_ID,
          timestamp: now,
          kind: 'game_event',
          feature: 'match_info',
          key: 'spike_detonated',
          value: true,
        });
      } else if (!isRespawnTransition) {
        events.push({
          roomId,
          role: 'observer',
          gameId: VALORANT_GAME_ID,
          timestamp: now,
          kind: 'game_event',
          feature: 'match_info',
          key: 'spike_defused',
          value: true,
        });
      }
      this.spikePlantedAt = null;
    }
    this.prevSpikePlanted = spikePlanted;

    // Automatic round lifecycle (handles partial 1v1 / custom lobbies as well as 5v5)
    if (isRespawnTransition && this.currentPhase !== 'shopping') {
      this.currentPhase = 'shopping';
      events.push({
        roomId,
        role: 'observer',
        gameId: VALORANT_GAME_ID,
        timestamp: now,
        kind: 'info_update',
        feature: 'match_info',
        key: 'round_phase',
        value: 'shopping',
      });
    } else if (
      !isRespawnTransition &&
      this.currentPhase === 'combat' &&
      !spikePlanted &&
      activeTeamA >= 1 &&
      activeTeamB >= 1 &&
      ((aliveTeamA === 0 && aliveTeamB > 0) || (aliveTeamB === 0 && aliveTeamA > 0))
    ) {
      this.currentPhase = 'end';
      events.push({
        roomId,
        role: 'observer',
        gameId: VALORANT_GAME_ID,
        timestamp: now,
        kind: 'info_update',
        feature: 'match_info',
        key: 'round_phase',
        value: 'end',
      });
    } else if (
      this.currentPhase === 'shopping' &&
      (spikePlanted || minAliveHp < 98 || totalAlive < this.everAliveSlots.size)
    ) {
      this.currentPhase = 'combat';
      events.push({
        roomId,
        role: 'observer',
        gameId: VALORANT_GAME_ID,
        timestamp: now,
        kind: 'info_update',
        feature: 'match_info',
        key: 'round_phase',
        value: 'combat',
      });
    }
    this.prevTotalAlive = totalAlive;

    // Majority vote observedSlot
    const obsCounts = new Map<number, number>();
    for (const f of this.window) {
      if (f.observedSlot !== null) {
        obsCounts.set(f.observedSlot, (obsCounts.get(f.observedSlot) ?? 0) + 1);
      }
    }
    let nextObserved: number | null = this.prevObservedSlot;
    for (const [slot, count] of obsCounts.entries()) {
      if (count > this.window.length / 2) nextObserved = slot;
    }
    if (nextObserved !== null && nextObserved !== this.prevObservedSlot) {
      const target = frame.players.find((p) => p.slot === nextObserved);
      if (target) {
        events.push({
          roomId,
          role: 'observer',
          gameId: VALORANT_GAME_ID,
          timestamp: now,
          kind: 'info_update',
          feature: 'match_info',
          key: 'observing',
          value: target.name,
        });
        this.prevObservedSlot = nextObserved;
      }
    }

    // Emit per-player updates on any state change OR 5s keepalive heartbeat
    for (const cp of consensusPlayers) {
      const { base, alive, hp, shield, shieldTier, ultReady, abilities } = cp;
      const abilitiesKey = `${abilities.C ? 1 : 0}${abilities.Q ? 1 : 0}${abilities.E ? 1 : 0}${ultReady ? 1 : 0}`;

      const prevHp = this.prevHp.get(base.slot);
      const prevAlive = this.prevAlive.get(base.slot);
      const prevShield = this.prevShieldTier.get(base.slot);
      const prevUlt = this.prevUltReady.get(base.slot);
      const prevAbKey = this.prevAbilitiesKey.get(base.slot);
      const lastEmit = this.lastEmitAt.get(base.slot);

      const hpChanged = prevHp === undefined || Math.abs(hp - prevHp) >= 2;
      const aliveChanged = prevAlive === undefined || alive !== prevAlive;
      const shieldChanged = prevShield === undefined || shieldTier !== prevShield;
      const ultChanged = prevUlt === undefined || ultReady !== prevUlt;
      const abilitiesChanged = prevAbKey === undefined || abilitiesKey !== prevAbKey;
      const heartbeatDue =
        lastEmit === undefined || now - lastEmit >= FrameConsensus.HEARTBEAT_MS;

      if (
        aliveChanged ||
        hpChanged ||
        shieldChanged ||
        ultChanged ||
        abilitiesChanged ||
        heartbeatDue
      ) {
        this.prevHp.set(base.slot, hp);
        this.prevAlive.set(base.slot, alive);
        this.prevShieldTier.set(base.slot, shieldTier);
        this.prevUltReady.set(base.slot, ultReady);
        this.prevAbilitiesKey.set(base.slot, abilitiesKey);
        this.lastEmitAt.set(base.slot, now);

        const shieldTierNum =
          shieldTier === 'heavy' ? 2 : shieldTier === 'light' ? 1 : 0;

        events.push({
          roomId,
          role: 'observer',
          gameId: VALORANT_GAME_ID,
          timestamp: now,
          kind: 'info_update',
          feature: 'scoreboard',
          key: `scoreboard_${base.slot}`,
          value: {
            name: base.name,
            player_id: base.name,
            character: base.agent,
            alive,
            shield: shieldTierNum,
            ult_points: ultReady ? 8 : 4,
          },
        });

        events.push({
          roomId,
          role: 'player',
          playerId: base.name,
          gameId: VALORANT_GAME_ID,
          timestamp: now,
          kind: 'info_update',
          feature: 'me',
          key: 'health',
          value: hp,
        });
        events.push({
          roomId,
          role: 'player',
          playerId: base.name,
          gameId: VALORANT_GAME_ID,
          timestamp: now,
          kind: 'info_update',
          feature: 'me',
          key: 'shield',
          value: shield,
        });
        events.push({
          roomId,
          role: 'player',
          playerId: base.name,
          gameId: VALORANT_GAME_ID,
          timestamp: now,
          kind: 'info_update',
          feature: 'me',
          key: 'abilities',
          value: abilities,
        });
      }
    }

    return { events };
  }
}
