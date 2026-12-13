import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { PNG } from 'pngjs';
import { createDefaultCalibration, type RoiRect } from './calibration.js';
import { FrameConsensus, VisionAnalyzer } from './analyzer.js';

function fillRect(
  png: PNG,
  rect: RoiRect,
  r: number,
  g: number,
  b: number
): void {
  for (let y = rect.y; y < rect.y + rect.h; y += 1) {
    for (let x = rect.x; x < rect.x + rect.w; x += 1) {
      if (x < 0 || x >= png.width || y < 0 || y >= png.height) continue;
      const idx = (y * png.width + x) * 4;
      png.data[idx] = r;
      png.data[idx + 1] = g;
      png.data[idx + 2] = b;
      png.data[idx + 3] = 255;
    }
  }
}

function scaleRect(rect: RoiRect, sx: number, sy: number): RoiRect {
  return {
    x: Math.round(rect.x * sx),
    y: Math.round(rect.y * sy),
    w: Math.max(1, Math.round(rect.w * sx)),
    h: Math.max(1, Math.round(rect.h * sy)),
  };
}

function makeObserverTestFrame(opts: {
  width?: number;
  height?: number;
  p0HpPct?: number;
  p0ShieldLuma?: number;
  p0AbilityQ?: boolean;
  p0UltReady?: boolean;
  p1Dead?: boolean;
  p5HpPct?: number;
  onlySlots?: number[];
  deadSlots?: number[];
  backdropRgb?: [number, number, number];
  teamAColor?: [number, number, number];
  teamBColor?: [number, number, number];
  spikePlanted?: boolean;
  flashbang?: boolean;
  blackScreen?: boolean;
}): Buffer {
  const cal = createDefaultCalibration();
  const width = opts.width ?? cal.width;
  const height = opts.height ?? cal.height;
  const sx = width / cal.width;
  const sy = height / cal.height;
  const png = new PNG({ width, height });

  if (opts.flashbang) {
    fillRect(png, { x: 0, y: 0, w: width, h: height }, 252, 252, 252);
    return PNG.sync.write(png);
  }
  if (opts.blackScreen) {
    fillRect(png, { x: 0, y: 0, w: width, h: height }, 1, 1, 1);
    return PNG.sync.write(png);
  }

  const [bgR, bgG, bgB] = opts.backdropRgb ?? [18, 24, 34];
  fillRect(png, { x: 0, y: 0, w: width, h: height }, bgR, bgG, bgB);
  fillRect(png, scaleRect(cal.scorebarAnchor, sx, sy), 10, 14, 22);

  const teamAColor = opts.teamAColor ?? [40, 210, 175];
  const teamBColor = opts.teamBColor ?? [235, 75, 85];

  for (const p of cal.players) {
    if (opts.onlySlots && !opts.onlySlots.includes(p.slot)) continue;
    if ((p.slot === 1 && opts.p1Dead) || opts.deadSlots?.includes(p.slot)) continue;

    const pct =
      p.slot === 0 && opts.p0HpPct !== undefined
        ? opts.p0HpPct
        : p.slot === 5 && opts.p5HpPct !== undefined
          ? opts.p5HpPct
          : 100;

    const hpRect = scaleRect(p.hpBar, sx, sy);
    const filledW = Math.round((hpRect.w * pct) / 100);
    const barX = p.team === 'teamB' ? hpRect.x + (hpRect.w - filledW) : hpRect.x;
    const [r, g, b] = p.team === 'teamA' ? teamAColor : teamBColor;

    fillRect(png, { x: barX, y: hpRect.y, w: filledW, h: hpRect.h }, r, g, b);

    if (p.slot === 0) {
      const shVal = opts.p0ShieldLuma ?? 230;
      fillRect(png, scaleRect(p.shieldBar, sx, sy), shVal, shVal, shVal);
      fillRect(png, scaleRect(p.observedBorder, sx, sy), 255, 255, 255);
      fillRect(png, scaleRect(p.abilities.c, sx, sy), 240, 240, 240);
      if (opts.p0AbilityQ) {
        fillRect(png, scaleRect(p.abilities.q, sx, sy), 240, 240, 240);
      }
      fillRect(png, scaleRect(p.abilities.e, sx, sy), 240, 240, 240);
      if (opts.p0UltReady) {
        fillRect(png, scaleRect(p.ultReady, sx, sy), 245, 245, 245);
      }
    }
  }

  if (opts.spikePlanted) {
    fillRect(png, scaleRect(cal.spikeBox, sx, sy), 235, 45, 55);
  }

  return PNG.sync.write(png);
}

describe('VisionAnalyzer & FrameConsensus', () => {
  it('extracts exact HP, dead status, observed player, spike plant, and ignores flashbangs', () => {
    const cal = createDefaultCalibration();
    const analyzer = new VisionAnalyzer(cal);
    const consensus = new FrameConsensus(3);

    const frameBuf = makeObserverTestFrame({
      p0HpPct: 72,
      p1Dead: true,
      p5HpPct: 45,
      spikePlanted: true,
    });

    const parsed = analyzer.analyzePngBuffer(frameBuf, 1_000);
    assert.equal(parsed.valid, true);
    if (parsed.valid) {
      assert.equal(parsed.spikePlanted, true);
      assert.equal(parsed.observedSlot, 0);
      assert.equal(parsed.players[0].hp, 72);
      assert.equal(parsed.players[0].shield, 50);
      assert.equal(parsed.players[0].abilities.C, true);
      assert.equal(parsed.players[0].abilities.Q, false);
      assert.equal(parsed.players[1].alive, false);
      assert.equal(parsed.players[1].hp, 0);
      assert.equal(parsed.players[5].hp, 45);
    }

    const flashBuf = makeObserverTestFrame({ flashbang: true });
    const flashParsed = analyzer.analyzePngBuffer(flashBuf, 1_100);
    assert.equal(flashParsed.valid, false);
    if (!flashParsed.valid) {
      assert.equal(flashParsed.reason, 'flashbang');
    }

    const step1 = consensus.pushFrame(parsed, 'default');
    assert.equal(step1.events.length, 0);

    const step2 = consensus.pushFrame(
      analyzer.analyzePngBuffer(frameBuf, 1_200),
      'default'
    );
    assert.ok(step2.events.length > 0);
    assert.ok(step2.events.some((e) => e.key === 'spike_planted' && e.value === true));
    assert.ok(step2.events.some((e) => e.key === 'observing' && e.value === 'Player1'));
    assert.ok(step2.events.some((e) => e.playerId === 'Player1' && e.key === 'health' && e.value === 72));

    const flashStep = consensus.pushFrame(flashParsed, 'default');
    assert.equal(flashStep.events.length, 0);
    assert.equal(flashStep.skippedReason, 'flashbang');
  });

  it('scales cleanly for 1440p and 720p frames, colorblind colors, bright sky backdrop, and loading screen', () => {
    const analyzer = new VisionAnalyzer(createDefaultCalibration());

    const qhd = analyzer.analyzePngBuffer(
      makeObserverTestFrame({
        width: 2560,
        height: 1440,
        p0HpPct: 60,
        p5HpPct: 80,
        spikePlanted: true,
        teamAColor: [240, 215, 45], // Yellow colorblind
        teamBColor: [185, 85, 240], // Purple colorblind
      }),
      1_000
    );
    assert.equal(qhd.valid, true);
    if (qhd.valid) {
      assert.ok(Math.abs(qhd.players[0].hp - 60) <= 2);
      assert.ok(Math.abs(qhd.players[5].hp - 80) <= 2);
      assert.equal(qhd.spikePlanted, true);
    }

    const hd = analyzer.analyzePngBuffer(
      makeObserverTestFrame({
        width: 1280,
        height: 720,
        p0HpPct: 50,
        p1Dead: true,
      }),
      1_000
    );
    assert.equal(hd.valid, true);
    if (hd.valid) {
      assert.ok(Math.abs(hd.players[0].hp - 50) <= 3);
      assert.equal(hd.players[1].alive, false);
    }

    // Bright mid-tone sky behind empty dead bar must stay 0 HP
    const skyDead = analyzer.analyzePngBuffer(
      makeObserverTestFrame({
        p1Dead: true,
        backdropRgb: [145, 165, 180],
      }),
      1_000
    );
    assert.equal(skyDead.valid, true);
    if (skyDead.valid) {
      assert.equal(skyDead.players[1].hp, 0);
      assert.equal(skyDead.players[1].alive, false);
    }

    // Black loading screen is rejected safely
    const black = analyzer.analyzePngBuffer(makeObserverTestFrame({ blackScreen: true }), 1_000);
    assert.equal(black.valid, false);
    if (!black.valid) {
      assert.equal(black.reason, 'loading_screen');
    }
  });

  it('emits shield/ability/ult changes at 100 HP, 5s keepalive heartbeats, and roster resets', () => {
    const cal = createDefaultCalibration();
    const analyzer = new VisionAnalyzer(cal);
    const consensus = new FrameConsensus(2);

    const baseFrame = makeObserverTestFrame({
      p0HpPct: 100,
      p0ShieldLuma: 230, // heavy
      p0AbilityQ: true,
      p0UltReady: false,
    });
    assert.equal(consensus.pushFrame(analyzer.analyzePngBuffer(baseFrame, 1_000), 'default').events.length, 0);
    const seed = consensus.pushFrame(analyzer.analyzePngBuffer(baseFrame, 1_200), 'default');
    assert.ok(seed.events.some((e) => e.playerId === 'Player1' && e.key === 'shield' && e.value === 50));

    // At 3_000ms (no HP change), drop shield -> light, spend Q, gain Ult -> must emit immediately!
    const changedFrame = makeObserverTestFrame({
      p0HpPct: 100,
      p0ShieldLuma: 105, // light (25)
      p0AbilityQ: false,
      p0UltReady: true,
    });
    const ch1 = consensus.pushFrame(analyzer.analyzePngBuffer(changedFrame, 3_000), 'default');
    const ch2 = consensus.pushFrame(analyzer.analyzePngBuffer(changedFrame, 3_200), 'default');
    const merged = [...ch1.events, ...ch2.events];
    assert.ok(merged.some((e) => e.playerId === 'Player1' && e.key === 'shield' && e.value === 25));
    assert.ok(merged.some((e) => e.playerId === 'Player1' && e.key === 'abilities'));
    assert.ok(merged.some((e) => e.key === 'scoreboard_0' && (e.value as { ult_points: number }).ult_points === 8));

    // No changes for 6 seconds (>5s heartbeat, <15s companion TTL) -> emits keepalive
    const hb1 = consensus.pushFrame(analyzer.analyzePngBuffer(changedFrame, 9_500), 'default');
    const hb2 = consensus.pushFrame(analyzer.analyzePngBuffer(changedFrame, 9_700), 'default');
    const hbMerged = [...hb1.events, ...hb2.events];
    assert.ok(hbMerged.some((e) => e.playerId === 'Player1' && e.key === 'health' && e.value === 100));

    // Updating roster names + resetRoster re-seeds updated names
    const nextCal = createDefaultCalibration();
    nextCal.players[0].name = 'TenZ';
    analyzer.updateCalibration(nextCal);
    consensus.resetRoster();
    consensus.pushFrame(analyzer.analyzePngBuffer(baseFrame, 10_000), 'default');
    const reseeded = consensus.pushFrame(analyzer.analyzePngBuffer(baseFrame, 10_200), 'default');
    assert.ok(reseeded.events.some((e) => e.key === 'roster_0' && (e.value as { name: string }).name === 'TenZ'));
  });

  it('detects spike defuse, spike detonation, 1v1 round end, and shopping respawn transitions', () => {
    const analyzer = new VisionAnalyzer(createDefaultCalibration());
    const consensus = new FrameConsensus(3);

    // 1v1 partial custom lobby (slot 0 vs slot 5 only)
    const alive1v1 = makeObserverTestFrame({ onlySlots: [0, 5], spikePlanted: true });
    consensus.pushFrame(analyzer.analyzePngBuffer(alive1v1, 1_000), 'default');
    const planted = consensus.pushFrame(analyzer.analyzePngBuffer(alive1v1, 1_200), 'default');
    assert.ok(planted.events.some((e) => e.key === 'spike_planted'));

    // Early spike clear (10s later) -> spike_defused
    const defusedFrame = makeObserverTestFrame({ onlySlots: [0, 5], spikePlanted: false });
    consensus.pushFrame(analyzer.analyzePngBuffer(defusedFrame, 10_000), 'default');
    const d2 = consensus.pushFrame(analyzer.analyzePngBuffer(defusedFrame, 10_200), 'default');
    const d3 = consensus.pushFrame(analyzer.analyzePngBuffer(defusedFrame, 10_400), 'default');
    assert.ok([...d2.events, ...d3.events].some((e) => e.key === 'spike_defused'));

    // Re-plant then clear after >=43s -> spike_detonated
    consensus.pushFrame(analyzer.analyzePngBuffer(alive1v1, 20_000), 'default');
    consensus.pushFrame(analyzer.analyzePngBuffer(alive1v1, 20_200), 'default');
    consensus.pushFrame(analyzer.analyzePngBuffer(alive1v1, 20_400), 'default');
    consensus.pushFrame(analyzer.analyzePngBuffer(defusedFrame, 65_000), 'default');
    const det2 = consensus.pushFrame(analyzer.analyzePngBuffer(defusedFrame, 65_200), 'default');
    const det3 = consensus.pushFrame(analyzer.analyzePngBuffer(defusedFrame, 65_400), 'default');
    assert.ok([...det2.events, ...det3.events].some((e) => e.key === 'spike_detonated'));

    // Slot 5 eliminated (slot 0 still alive) -> round_phase: 'end'
    const elimFrame = makeObserverTestFrame({ onlySlots: [0, 5], deadSlots: [5], spikePlanted: false });
    consensus.pushFrame(analyzer.analyzePngBuffer(elimFrame, 66_000), 'default');
    const re2 = consensus.pushFrame(analyzer.analyzePngBuffer(elimFrame, 66_200), 'default');
    const re3 = consensus.pushFrame(analyzer.analyzePngBuffer(elimFrame, 66_400), 'default');
    assert.ok([...re2.events, ...re3.events].some((e) => e.key === 'round_phase' && e.value === 'end'));

    // All active slots alive again at >=95 HP -> round_phase: 'shopping'
    consensus.pushFrame(analyzer.analyzePngBuffer(defusedFrame, 72_000), 'default');
    const sh2 = consensus.pushFrame(analyzer.analyzePngBuffer(defusedFrame, 72_200), 'default');
    const sh3 = consensus.pushFrame(analyzer.analyzePngBuffer(defusedFrame, 72_400), 'default');
    assert.ok([...sh2.events, ...sh3.events].some((e) => e.key === 'round_phase' && e.value === 'shopping'));

    // Player takes damage -> round_phase: 'combat'
    const combatDmg = makeObserverTestFrame({ onlySlots: [0, 5], p0HpPct: 75 });
    consensus.pushFrame(analyzer.analyzePngBuffer(combatDmg, 80_000), 'default');
    const c2 = consensus.pushFrame(analyzer.analyzePngBuffer(combatDmg, 80_200), 'default');
    const c3 = consensus.pushFrame(analyzer.analyzePngBuffer(combatDmg, 80_400), 'default');
    assert.ok([...c2.events, ...c3.events].some((e) => e.key === 'round_phase' && e.value === 'combat'));
  });
});
