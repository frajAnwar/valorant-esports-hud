import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { VALORANT_GAME_ID, type OverwolfRawEvent } from '@val-hud/shared';
import { MatchStateStore } from './stateStore.js';

function makeObsEvent(
  key: string,
  value: unknown,
  timestamp = 1_000_000
): OverwolfRawEvent {
  return {
    roomId: 'test-room',
    role: 'observer',
    gameId: VALORANT_GAME_ID,
    timestamp,
    kind: 'info_update',
    feature: 'match_info',
    key,
    value,
  };
}

function makeCompanionEvent(
  playerId: string,
  key: string,
  value: unknown,
  timestamp = 1_000_500
): OverwolfRawEvent {
  return {
    roomId: 'test-room',
    role: 'player',
    playerId,
    gameId: VALORANT_GAME_ID,
    timestamp,
    kind: 'info_update',
    feature: 'me',
    key,
    value,
  };
}

describe('MatchStateStore', () => {
  it('initializes players from Observer roster & scoreboard with graceful HP fallback', () => {
    const store = new MatchStateStore('test-room', 1_000_000);

    store.ingestEvent(
      makeObsEvent('roster_0', {
        name: 'TenZ#SEN',
        player_id: 'TenZ#SEN',
        character: 'Jett',
        team: 0,
      })
    );
    store.ingestEvent(
      makeObsEvent('roster_5', {
        name: 'Derke#FNC',
        player_id: 'Derke#FNC',
        character: 'Raze',
        team: 1,
      })
    );

    store.ingestEvent(
      makeObsEvent('scoreboard_0', {
        name: 'TenZ#SEN',
        player_id: 'TenZ#SEN',
        alive: true,
        kills: 4,
        deaths: 1,
        assists: 2,
        money: 3900,
        shield: 2,
        ult_points: 5,
        weapon: 'Vandal',
      })
    );

    store.ingestEvent(
      makeObsEvent('scoreboard_5', {
        name: 'Derke#FNC',
        player_id: 'Derke#FNC',
        alive: true,
        kills: 3,
        deaths: 2,
        assists: 0,
        money: 4100,
        shield: 1,
        ult_points: 4,
        weapon: '??',
      })
    );

    const state = store.getState();
    assert.equal(state.players.length, 2);

    const tenz = state.players.find((p) => p.name === 'TenZ')!;
    const derke = state.players.find((p) => p.name === 'Derke')!;

    assert.equal(tenz.team, 'teamA');
    assert.equal(tenz.hp, null);
    assert.equal(tenz.shieldTier, 'heavy');
    assert.equal(tenz.abilities, null);
    assert.equal(tenz.hasCompanion, false);

    assert.equal(derke.team, 'teamB');
    assert.equal(derke.shieldTier, 'light');
    assert.equal(derke.weapon, '??');
  });

  it('merges Player Companion HP, abilities, and weapon overrides without Observer clobbering', () => {
    const store = new MatchStateStore('test-room', 1_000_000);

    store.ingestEvent(
      makeObsEvent('roster_5', {
        name: 'Derke#FNC',
        player_id: 'Derke#FNC',
        character: 'Raze',
        team: 1,
      })
    );
    store.ingestEvent(
      makeObsEvent('scoreboard_5', {
        name: 'Derke#FNC',
        player_id: 'Derke#FNC',
        alive: true,
        shield: 2,
        weapon: '??',
      })
    );

    // Companion matches via base name (case-insensitive)
    store.ingestEvent(makeCompanionEvent('derke', 'health', '64', 1_001_000));
    store.ingestEvent(makeCompanionEvent('derke', 'shield', 28, 1_001_000));
    store.ingestEvent(makeCompanionEvent('derke', 'weapon', 'Vandal', 1_001_000));
    store.ingestEvent(
      makeCompanionEvent(
        'derke',
        'abilities',
        JSON.stringify({ C: true, Q: false, E: true, X: false }),
        1_001_000
      )
    );

    // Subsequent Observer scoreboard packet sends '??' weapon and alive: true
    store.ingestEvent(
      makeObsEvent(
        'scoreboard_5',
        {
          name: 'Derke#FNC',
          player_id: 'Derke#FNC',
          alive: true,
          kills: 5,
          shield: 2,
          weapon: '??',
        },
        1_002_000
      )
    );

    const derke = store.getState().players[0];
    assert.equal(derke.hasCompanion, true);
    assert.equal(derke.hp, 64);
    assert.equal(derke.shield, 28);
    assert.equal(derke.weapon, 'Vandal');
    assert.equal(derke.weaponSource, 'companion');
    assert.equal(derke.abilities?.c.available, true);
    assert.equal(derke.abilities?.q.available, false);
    assert.equal(derke.kills, 5);

    // When Observer marks player dead, HP drops to 0 immediately
    store.ingestEvent(
      makeObsEvent(
        'scoreboard_5',
        {
          name: 'Derke#FNC',
          player_id: 'Derke#FNC',
          alive: false,
        },
        1_003_000
      )
    );
    assert.equal(derke.alive, false);
    assert.equal(derke.hp, 0);
  });

  it('tracks kill feed, spike detonation countdown, and admin overrides', () => {
    const store = new MatchStateStore('test-room', 1_000_000);
    store.ingestEvent(
      makeObsEvent('roster_0', { name: 'zekken#SEN', player_id: 'zekken#SEN', character: 'Jett', team: 0 })
    );
    store.ingestEvent(
      makeObsEvent('roster_5', { name: 'Leo#FNC', player_id: 'Leo#FNC', character: 'Fade', team: 1 })
    );

    store.ingestEvent(makeObsEvent('spike_planted', true, 1_010_000));
    const ticked = store.tick(1_020_000);
    assert.equal(ticked.spike.planted, true);
    assert.equal(ticked.spike.timeRemainingMs, 35_000);

    store.ingestEvent({
      roomId: 'test-room',
      role: 'observer',
      gameId: VALORANT_GAME_ID,
      timestamp: 1_021_000,
      kind: 'game_event',
      feature: 'kill_feed',
      key: 'kill_feed',
      value: {
        attacker: 'zekken#SEN',
        victim: 'Leo#FNC',
        weapon: 'Vandal',
        headshot: true,
      },
    });

    const leo = store.getState().players.find((p) => p.name === 'Leo')!;
    assert.equal(leo.alive, false);
    assert.equal(store.getState().killFeed.length, 1);
    assert.equal(store.getState().killFeed[0].headshot, true);

    store.applyAdminOverride({
      teamA: { name: 'SENTINELS', tricode: 'SEN', seriesScore: 1 },
      swapSides: true,
      triggerTimeout: 'teamA',
    }, 1_022_000);

    const afterAdmin = store.getState();
    assert.equal(afterAdmin.teams.teamA.name, 'SENTINELS');
    assert.equal(afterAdmin.teams.teamA.seriesScore, 1);
    assert.equal(afterAdmin.teams.teamA.side, 'defense');
    assert.equal(afterAdmin.teams.teamB.side, 'attack');
    assert.equal(afterAdmin.teams.teamA.timeoutsRemaining, 1);
    assert.equal(afterAdmin.eventBanner?.type, 'timeout');
  });

  it('supports broadcast scenes, auto-MVP spotlight, map results, and ult history tracking', () => {
    const store = new MatchStateStore('test-room', 1_000_000);
    store.ingestEvent(
      makeObsEvent('roster_0', { name: 'zekken#SEN', player_id: 'zekken#SEN', character: 'Jett', team: 0 })
    );
    store.ingestEvent(
      makeObsEvent('scoreboard_0', { name: 'zekken#SEN', player_id: 'zekken#SEN', alive: true, kills: 14, deaths: 3, assists: 2, ult_points: 6, ult_max: 8 })
    );
    store.ingestEvent(
      makeObsEvent('roster_5', { name: 'Derke#FNC', player_id: 'Derke#FNC', character: 'Raze', team: 1 })
    );
    store.ingestEvent(
      makeObsEvent('scoreboard_5', { name: 'Derke#FNC', player_id: 'Derke#FNC', alive: true, kills: 9, deaths: 7, assists: 1, ult_points: 4, ult_max: 8 })
    );

    store.ingestEvent(makeObsEvent('round_number', 5, 1_001_000));
    store.ingestEvent(makeObsEvent('round_phase', 'combat', 1_001_000));

    const updated = store.applyAdminOverride(
      {
        broadcast: { activeScene: 'ult_history', showScoreboardModal: true },
        triggerMvp: { headline: 'IS THE MVP', durationMs: 5000 },
        mapResults: [
          { map: 'Bind', pickType: 'pick', pickedByTricode: 'SEN', winnerKey: 'teamA', scoreA: 13, scoreB: 5, status: 'completed' },
        ],
      },
      1_002_000
    );

    assert.equal(updated.broadcast.activeScene, 'ult_history');
    assert.equal(updated.broadcast.showScoreboardModal, true);
    assert.equal(updated.broadcast.mvpSpotlight?.playerName, 'zekken');
    assert.equal(updated.broadcast.mvpSpotlight?.kills, 14);
    assert.equal(updated.broadcast.mapResults.length, 1);
    assert.ok(updated.ultHistory.length >= 1);

    // MVP expires cleanly after duration
    const afterExpiry = store.tick(1_008_000);
    assert.equal(afterExpiry.broadcast.mvpSpotlight, null);
  });

  it('computes team economy, 1vX clutch state, smart VCT callouts, tech pause, and persistence', () => {
    const store = new MatchStateStore('test-room', 1_000_000);
    const teamANames = ['zekken', 'johnqt', 'N4RRATE', 'bang', 'Zellsis'];
    const teamBNames = ['Derke', 'Boaster', 'Alfajer', 'Chronicle', 'Leo'];

    teamANames.forEach((n, i) => {
      store.ingestEvent(makeObsEvent(`roster_${i}`, { name: n, player_id: n, character: 'Jett', team: 0 }));
      store.ingestEvent(makeObsEvent(`scoreboard_${i}`, { name: n, player_id: n, alive: true, weapon: 'Vandal', shield: 2, money: 4000 }));
    });
    teamBNames.forEach((n, i) => {
      store.ingestEvent(makeObsEvent(`roster_${i + 5}`, { name: n, player_id: n, character: 'Raze', team: 1 }));
      store.ingestEvent(makeObsEvent(`scoreboard_${i + 5}`, { name: n, player_id: n, alive: true, weapon: 'Classic', shield: 0, money: 1500 }));
    });

    store.ingestEvent(makeObsEvent('round_number', 5, 1_001_000));
    store.ingestEvent(makeObsEvent('round_phase', 'shopping', 1_001_000));
    store.ingestEvent(makeObsEvent('round_phase', 'combat', 1_002_000));

    assert.equal(store.getState().economy.teamA.buyType, 'FULL BUY');
    assert.equal(store.getState().economy.teamB.buyType, 'ECO');

    // Eliminate 4 on Team B -> Team B enters 1v5 clutch!
    for (let i = 0; i < 4; i += 1) {
      store.ingestEvent(makeObsEvent(`scoreboard_${i + 5}`, { name: teamBNames[i], player_id: teamBNames[i], alive: false }));
    }
    assert.equal(store.getState().clutch?.active, true);
    assert.equal(store.getState().clutch?.playerName, 'Leo');
    assert.equal(store.getState().clutch?.opponentsAlive, 5);

    // Team A wins with all 5 alive -> FLAWLESS callout!
    store.ingestEvent(makeObsEvent('round_winner', { team: 0 }, 1_005_000));
    assert.equal(store.getState().eventBanner?.type, 'flawless');

    // Tech pause & Match point overrides + persistence round-trip
    store.applyAdminOverride({
      teamA: { name: 'TEAM OWL', crestPreset: 'owl', coach: 'Itopata' },
      triggerTechPause: true,
    });
    assert.equal(store.getState().broadcast.techPauseActive, true);
    assert.equal(store.getState().eventBanner?.type, 'tech_pause');

    const persisted = store.exportPersistedConfig();
    const restored = new MatchStateStore('test-room');
    restored.hydratePersistedConfig(persisted);
    assert.equal(restored.getState().teams.teamA.name, 'TEAM OWL');
    assert.equal(restored.getState().teams.teamA.crestPreset, 'owl');
    assert.equal(restored.getState().teams.teamA.coach, 'Itopata');
  });
});
