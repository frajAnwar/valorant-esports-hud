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
      const idx = (y * png.width + x) * 4;
      png.data[idx] = r;
      png.data[idx + 1] = g;
      png.data[idx + 2] = b;
      png.data[idx + 3] = 255;
    }
  }
}

function makeObserverTestFrame(opts: {
  p0HpPct?: number;
  p1Dead?: boolean;
  p5HpPct?: number;
  spikePlanted?: boolean;
  flashbang?: boolean;
}): Buffer {
  const cal = createDefaultCalibration();
  const png = new PNG({ width: cal.width, height: cal.height });

  if (opts.flashbang) {
    fillRect(png, { x: 0, y: 0, w: cal.width, h: cal.height }, 252, 252, 252);
    return PNG.sync.write(png);
  }

  // Dark observer scene backdrop
  fillRect(png, { x: 0, y: 0, w: cal.width, h: cal.height }, 18, 24, 34);
  // Dark scorebar anchor
  fillRect(png, cal.scorebarAnchor, 10, 14, 22);

  // Fill healthy baseline HP bars (100%)
  for (const p of cal.players) {
    if (p.slot === 1 && opts.p1Dead) continue;

    const pct =
      p.slot === 0 && opts.p0HpPct !== undefined
        ? opts.p0HpPct
        : p.slot === 5 && opts.p5HpPct !== undefined
          ? opts.p5HpPct
          : 100;

    const filledW = Math.round((p.hpBar.w * pct) / 100);
    const barX =
      p.team === 'teamB' ? p.hpBar.x + (p.hpBar.w - filledW) : p.hpBar.x;

    fillRect(
      png,
      { x: barX, y: p.hpBar.y, w: filledW, h: p.hpBar.h },
      p.team === 'teamA' ? 40 : 235,
      p.team === 'teamA' ? 210 : 75,
      p.team === 'teamA' ? 175 : 85
    );

    // Shield & abilities lit on P0
    if (p.slot === 0) {
      fillRect(png, p.shieldBar, 220, 235, 250);
      fillRect(png, p.observedBorder, 255, 255, 255);
      fillRect(png, p.abilities.c, 240, 240, 240);
      fillRect(png, p.abilities.e, 240, 240, 240);
    }
  }

  if (opts.spikePlanted) {
    fillRect(png, cal.spikeBox, 235, 45, 55);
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

    // Flashbang guard rejects bright frame cleanly
    const flashBuf = makeObserverTestFrame({ flashbang: true });
    const flashParsed = analyzer.analyzePngBuffer(flashBuf, 1_100);
    assert.equal(flashParsed.valid, false);
    if (!flashParsed.valid) {
      assert.equal(flashParsed.reason, 'flashbang');
    }

    // Consensus emits normalized OverwolfRawEvents after 2-3 matching frames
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

    // Flashbang during consensus does not emit clearing events
    const flashStep = consensus.pushFrame(flashParsed, 'default');
    assert.equal(flashStep.events.length, 0);
    assert.equal(flashStep.skippedReason, 'flashbang');
  });
});
