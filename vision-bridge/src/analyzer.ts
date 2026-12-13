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

export type FrameAnalysisResult =
  | {
      valid: false;
      reason: 'resolution_mismatch' | 'flashbang' | 'hud_not_visible';
    }
  | {
      valid: true;
      timestamp: number;
      spikePlanted: boolean;
      observedSlot: number | null;
      players: AnalyzedPlayer[];
    };

function getPixel(png: PNG, x: number, y: number): [number, number, number] {
  const cx = Math.max(0, Math.min(png.width - 1, Math.round(x)));
  const cy = Math.max(0, Math.min(png.height - 1, Math.round(y)));
  const idx = (cy * png.width + cx) * 4;
  return [png.data[idx], png.data[idx + 1], png.data[idx + 2]];
}

function luma(r: number, g: number, b: number): number {
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

function avgRectLuma(png: PNG, rect: RoiRect, step = 2): number {
  let sum = 0;
  let count = 0;
  for (let y = rect.y; y < rect.y + rect.h; y += step) {
    for (let x = rect.x; x < rect.x + rect.w; x += step) {
      const [r, g, b] = getPixel(png, x, y);
      sum += luma(r, g, b);
      count += 1;
    }
  }
  return count > 0 ? sum / count : 0;
}

function scanHpFill(png: PNG, rect: RoiRect, reverse: boolean): number {
  const midY = rect.y + Math.floor(rect.h / 2);
  let filledCols = 0;
  const totalCols = Math.max(1, rect.w);

  // Scan from bar start until empty background is reached
  let consecutiveEmpty = 0;
  for (let i = 0; i < totalCols; i += 1) {
    const x = reverse ? rect.x + rect.w - 1 - i : rect.x + i;
    const [r, g, b] = getPixel(png, x, midY);
    const maxCh = Math.max(r, g, b);
    const minCh = Math.min(r, g, b);
    const chroma = maxCh - minCh;
    const lum = luma(r, g, b);

    const isFilled = (maxCh > 105 && chroma > 24) || lum > 0.52;
    if (isFilled) {
      filledCols = i + 1;
      consecutiveEmpty = 0;
    } else {
      consecutiveEmpty += 1;
      if (consecutiveEmpty >= 4) break;
    }
  }

  return Math.max(0, Math.min(100, Math.round((filledCols / totalCols) * 100)));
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
    if (png.width !== this.calibration.width || png.height !== this.calibration.height) {
      return { valid: false, reason: 'resolution_mismatch' };
    }

    // 1. Flashbang guard: sample center screen luminance
    const centerLuma = avgRectLuma(
      png,
      { x: 360, y: 200, w: 1200, h: 640 },
      40
    );
    if (centerLuma > 0.9) {
      return { valid: false, reason: 'flashbang' };
    }

    // 2. Observer top scorebar dark-anchor guard (prevents menu / desktop false reads)
    const anchorLuma = avgRectLuma(png, this.calibration.scorebarAnchor, 4);
    if (anchorLuma > 0.62) {
      return { valid: false, reason: 'hud_not_visible' };
    }

    const spikeRatio = detectSpikeRedRatio(png, this.calibration.spikeBox);
    const spikePlanted = spikeRatio >= 0.15;

    let observedSlot: number | null = null;
    let bestObservedScore = 0.45;

    const players: AnalyzedPlayer[] = this.calibration.players.map((cfg: PlayerRoiConfig) => {
      const reverse = cfg.team === 'teamB';
      const hp = scanHpFill(png, cfg.hpBar, reverse);
      const alive = hp > 0;
      const { shield, tier } = alive
        ? scanShieldValue(png, cfg.shieldBar)
        : { shield: 0, tier: 'none' as ShieldTier };

      const obsScore = avgRectLuma(png, cfg.observedBorder, 2);
      if (alive && obsScore > bestObservedScore) {
        bestObservedScore = obsScore;
        observedSlot = cfg.slot;
      }

      const ultScore = avgRectLuma(png, cfg.ultReady, 2);
      const ultReady = ultScore > 0.58;

      const cAvail = alive && avgRectLuma(png, cfg.abilities.c, 2) > 0.45;
      const qAvail = alive && avgRectLuma(png, cfg.abilities.q, 2) > 0.45;
      const eAvail = alive && avgRectLuma(png, cfg.abilities.e, 2) > 0.45;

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

export class FrameConsensus {
  private window: Extract<FrameAnalysisResult, { valid: true }>[] = [];
  private rosterSeeded = false;
  private prevSpikePlanted = false;
  private prevObservedSlot: number | null = null;
  private prevHp = new Map<number, number>();
  private prevAlive = new Map<number, boolean>();

  constructor(private readonly windowSize = 3) {}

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

    // Seed roster once on first consensus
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
        value: 'combat',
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

    // Majority vote spikePlanted
    const spikeVotes = this.window.filter((f) => f.spikePlanted).length;
    const spikePlanted = spikeVotes > this.window.length / 2;
    if (spikePlanted && !this.prevSpikePlanted) {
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
    }
    this.prevSpikePlanted = spikePlanted;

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

    // Consensus per player
    for (let idx = 0; idx < frame.players.length; idx += 1) {
      const base = frame.players[idx];
      const samples = this.window.map((f) => f.players[idx]).filter(Boolean);
      const aliveVotes = samples.filter((s) => s.alive).length;
      const alive = aliveVotes > samples.length / 2;
      const medHp = alive ? median(samples.map((s) => s.hp)) : 0;

      const prevHp = this.prevHp.get(base.slot);
      const prevAlive = this.prevAlive.get(base.slot);
      const hpChanged = prevHp === undefined || Math.abs(medHp - prevHp) >= 2;
      const aliveChanged = prevAlive === undefined || alive !== prevAlive;

      if (aliveChanged || hpChanged) {
        this.prevHp.set(base.slot, medHp);
        this.prevAlive.set(base.slot, alive);

        const shieldTierNum =
          base.shieldTier === 'heavy' ? 2 : base.shieldTier === 'light' ? 1 : 0;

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
            ult_points: base.ultReady ? 8 : 4,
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
          value: medHp,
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
          value: base.shield,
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
          value: base.abilities,
        });
      }
    }

    return { events };
  }
}
