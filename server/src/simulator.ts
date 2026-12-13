import { WebSocket } from 'ws';
import {
  VALORANT_GAME_ID,
  type AdminOverridePayload,
  type OverwolfRawEvent,
  type WsClientMessage,
} from '@val-hud/shared';

interface SimPlayer {
  slot: number;
  playerId: string;
  name: string;
  agent: string;
  team: 'teamA' | 'teamB';
  hasCompanion: boolean;
  ultMax: number;
  ultPoints: number;
  credits: number;
  kills: number;
  deaths: number;
  assists: number;
  hp: number;
  shield: number;
  shieldTier: number;
  weapon: string;
  alive: boolean;
  hasSpike: boolean;
  abilities: { C: boolean; Q: boolean; E: boolean; X: boolean };
}

function parseArgs(): { url: string; roomId: string; speed: number } {
  const args = process.argv.slice(2);
  let url = process.env.WS_URL ?? 'ws://localhost:8080';
  let roomId = process.env.ROOM_ID ?? 'default';
  let speed = Number(process.env.SIM_SPEED ?? 1);

  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--url' && args[i + 1]) url = args[++i];
    else if (args[i] === '--room' && args[i + 1]) roomId = args[++i];
    else if (args[i] === '--speed' && args[i + 1]) speed = Math.max(0.25, Number(args[++i]) || 1);
  }
  return { url, roomId, speed };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function connectWs(url: string, query: string, label: string): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${url}${query}`);
    ws.once('open', () => {
      console.log(`[sim] Connected ${label}`);
      resolve(ws);
    });
    ws.once('error', (err) => reject(err));
  });
}

function sendMsg(ws: WebSocket, msg: WsClientMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function createSimPlayers(): SimPlayer[] {
  // 3 players per team run Player Companion; 2 per team intentionally use Observer fallback!
  return [
    {
      slot: 0,
      playerId: 'zekken#SEN',
      name: 'zekken#SEN',
      agent: 'Jett',
      team: 'teamA',
      hasCompanion: true,
      ultMax: 8,
      ultPoints: 5,
      credits: 4800,
      kills: 11,
      deaths: 6,
      assists: 2,
      hp: 100,
      shield: 50,
      shieldTier: 2,
      weapon: 'Vandal',
      alive: true,
      hasSpike: false,
      abilities: { C: true, Q: true, E: true, X: false },
    },
    {
      slot: 1,
      playerId: 'johnqt#SEN',
      name: 'johnqt#SEN',
      agent: 'Cypher',
      team: 'teamA',
      hasCompanion: true,
      ultMax: 6,
      ultPoints: 4,
      credits: 4200,
      kills: 8,
      deaths: 5,
      assists: 4,
      hp: 100,
      shield: 50,
      shieldTier: 2,
      weapon: 'Phantom',
      alive: true,
      hasSpike: false,
      abilities: { C: true, Q: true, E: true, X: false },
    },
    {
      slot: 2,
      playerId: 'N4RRATE#SEN',
      name: 'N4RRATE#SEN',
      agent: 'Sova',
      team: 'teamA',
      hasCompanion: true,
      ultMax: 8,
      ultPoints: 7,
      credits: 3900,
      kills: 9,
      deaths: 7,
      assists: 6,
      hp: 100,
      shield: 25,
      shieldTier: 1,
      weapon: 'Vandal',
      alive: true,
      hasSpike: true,
      abilities: { C: true, Q: true, E: true, X: false },
    },
    {
      slot: 3,
      playerId: 'bang#SEN',
      name: 'bang#SEN',
      agent: 'Omen',
      team: 'teamA',
      hasCompanion: false, // Observer fallback showcase
      ultMax: 7,
      ultPoints: 6,
      credits: 4400,
      kills: 7,
      deaths: 6,
      assists: 5,
      hp: 100,
      shield: 50,
      shieldTier: 2,
      weapon: 'Phantom',
      alive: true,
      hasSpike: false,
      abilities: { C: true, Q: true, E: true, X: false },
    },
    {
      slot: 4,
      playerId: 'Zellsis#SEN',
      name: 'Zellsis#SEN',
      agent: 'KAY/O',
      team: 'teamA',
      hasCompanion: false, // Observer fallback showcase
      ultMax: 8,
      ultPoints: 8,
      credits: 3500,
      kills: 6,
      deaths: 8,
      assists: 7,
      hp: 100,
      shield: 25,
      shieldTier: 4, // Regen shield tier
      weapon: 'Bulldog',
      alive: true,
      hasSpike: false,
      abilities: { C: true, Q: true, E: true, X: true },
    },
    {
      slot: 5,
      playerId: 'Derke#FNC',
      name: 'Derke#FNC',
      agent: 'Raze',
      team: 'teamB',
      hasCompanion: true,
      ultMax: 8,
      ultPoints: 6,
      credits: 5100,
      kills: 12,
      deaths: 7,
      assists: 1,
      hp: 100,
      shield: 50,
      shieldTier: 2,
      weapon: 'Vandal',
      alive: true,
      hasSpike: false,
      abilities: { C: true, Q: true, E: true, X: false },
    },
    {
      slot: 6,
      playerId: 'Boaster#FNC',
      name: 'Boaster#FNC',
      agent: 'Astra',
      team: 'teamB',
      hasCompanion: true,
      ultMax: 7,
      ultPoints: 7,
      credits: 3800,
      kills: 5,
      deaths: 7,
      assists: 9,
      hp: 100,
      shield: 50,
      shieldTier: 2,
      weapon: 'Phantom',
      alive: true,
      hasSpike: false,
      abilities: { C: true, Q: true, E: true, X: true },
    },
    {
      slot: 7,
      playerId: 'Alfajer#FNC',
      name: 'Alfajer#FNC',
      agent: 'Killjoy',
      team: 'teamB',
      hasCompanion: true,
      ultMax: 9,
      ultPoints: 5,
      credits: 4700,
      kills: 10,
      deaths: 5,
      assists: 3,
      hp: 100,
      shield: 50,
      shieldTier: 2,
      weapon: 'Vandal',
      alive: true,
      hasSpike: false,
      abilities: { C: true, Q: true, E: true, X: false },
    },
    {
      slot: 8,
      playerId: 'Chronicle#FNC',
      name: 'Chronicle#FNC',
      agent: 'Breach',
      team: 'teamB',
      hasCompanion: false, // Observer fallback showcase
      ultMax: 9,
      ultPoints: 6,
      credits: 4100,
      kills: 8,
      deaths: 6,
      assists: 8,
      hp: 100,
      shield: 25,
      shieldTier: 1,
      weapon: 'Vandal',
      alive: true,
      hasSpike: false,
      abilities: { C: true, Q: true, E: true, X: false },
    },
    {
      slot: 9,
      playerId: 'Leo#FNC',
      name: 'Leo#FNC',
      agent: 'Fade',
      team: 'teamB',
      hasCompanion: false, // Observer fallback showcase
      ultMax: 8,
      ultPoints: 4,
      credits: 4300,
      kills: 7,
      deaths: 5,
      assists: 7,
      hp: 100,
      shield: 0,
      shieldTier: 0,
      weapon: 'Sheriff',
      alive: true,
      hasSpike: false,
      abilities: { C: true, Q: true, E: true, X: false },
    },
  ];
}

async function run(): Promise<void> {
  const { url, roomId, speed } = parseArgs();
  const wait = (ms: number) => sleep(Math.round(ms / speed));

  console.log(`[sim] Starting VALORANT GEP simulator -> ${url} (room=${roomId}, speed=${speed}x)`);

  const players = createSimPlayers();
  const observerWs = await connectWs(url, `/?roomId=${encodeURIComponent(roomId)}&clientType=observer`, 'Observer');
  const adminWs = await connectWs(url, `/?roomId=${encodeURIComponent(roomId)}&clientType=admin`, 'Admin Setup');

  const companionSockets = new Map<string, WebSocket>();
  for (const p of players.filter((pl) => pl.hasCompanion)) {
    const ws = await connectWs(
      url,
      `/?roomId=${encodeURIComponent(roomId)}&clientType=player&playerId=${encodeURIComponent(p.playerId)}`,
      `Companion(${p.name})`
    );
    companionSockets.set(p.playerId, ws);
  }

  const emitObs = (
    kind: 'info_update' | 'game_event',
    feature: string,
    key: string,
    value: unknown
  ) => {
    const event: OverwolfRawEvent = {
      roomId,
      role: 'observer',
      gameId: VALORANT_GAME_ID,
      timestamp: Date.now(),
      kind,
      feature,
      category: feature,
      key,
      value,
    };
    sendMsg(observerWs, { type: 'gep_event', event });
  };

  const emitCompanion = (player: SimPlayer, key: string, value: unknown) => {
    const ws = companionSockets.get(player.playerId);
    if (!ws) return;
    const event: OverwolfRawEvent = {
      roomId,
      role: 'player',
      playerId: player.playerId,
      gameId: VALORANT_GAME_ID,
      timestamp: Date.now(),
      kind: 'info_update',
      feature: 'me',
      category: 'me',
      key,
      value,
    };
    sendMsg(ws, { type: 'gep_event', event });
  };

  const pushScoreboard = (obscureEnemyWeapons = true) => {
    for (const p of players) {
      emitObs('info_update', 'scoreboard', `scoreboard_${p.slot}`, {
        name: p.name,
        player_id: p.playerId,
        character: p.agent,
        team: p.team === 'teamA' ? 0 : 1,
        alive: p.alive,
        kills: p.kills,
        deaths: p.deaths,
        assists: p.assists,
        money: p.credits,
        shield: p.shieldTier,
        ult_points: p.ultPoints,
        ult_max: p.ultMax,
        // Simulate Observer hiding enemy/unobserved weapons as '??'
        weapon: obscureEnemyWeapons && p.team === 'teamB' ? '??' : p.weapon,
        spike: p.hasSpike,
      });
    }
  };

  const pushCompanions = () => {
    for (const p of players) {
      if (!p.hasCompanion) continue;
      emitCompanion(p, 'health', p.hp);
      emitCompanion(p, 'shield', p.shield);
      emitCompanion(p, 'weapon', p.weapon);
      emitCompanion(p, 'abilities', p.abilities);
      emitCompanion(p, 'ult_points', p.ultPoints);
    }
  };

  // Seed tournament team names, series score, map results, round history & ult curve
  const now = Date.now();
  const initialRoundHistory = Array.from({ length: 11 }, (_, idx) => {
    const r = idx + 1;
    const winner: 'teamA' | 'teamB' =
      r === 1 || r === 2 || r === 4 || r === 7 || r === 9 || r === 11
        ? 'teamA'
        : 'teamB';
    const reason =
      r === 4 || r === 9 ? 'detonation' : r === 6 ? 'defuse' : 'elimination';
    return { roundNumber: r, winner, reason } as const;
  });

  const initialUltHistory = [
    { label: '-3:00', roundNumber: 7, offsetMs: 180_000, scale: 0.25 },
    { label: '-2:30', roundNumber: 8, offsetMs: 150_000, scale: 0.45 },
    { label: '-2:00', roundNumber: 9, offsetMs: 120_000, scale: 0.35 },
    { label: '-1:30', roundNumber: 10, offsetMs: 90_000, scale: 0.68 },
    { label: '-1:00', roundNumber: 11, offsetMs: 60_000, scale: 0.82 },
    { label: '0:00', roundNumber: 11, offsetMs: 15_000, scale: 1.0 },
  ].map((step) => {
    const values: Record<string, number> = {};
    for (const p of players) {
      const targetPct = Math.round((p.ultPoints / p.ultMax) * 100);
      const jitter = ((p.slot * 17 + step.roundNumber * 11) % 20) - 10;
      const val =
        step.scale === 1
          ? targetPct
          : Math.max(0, Math.min(100, Math.round(targetPct * step.scale + jitter)));
      values[p.playerId] = val;
    }
    return {
      timestamp: now - step.offsetMs,
      label: step.label,
      roundNumber: step.roundNumber,
      values,
    };
  });

  const initialOverride: AdminOverridePayload = {
    roomId,
    map: 'Ascent',
    seriesFormat: 'BO3',
    teamA: {
      name: 'TEAM OWL',
      tricode: 'OWL',
      crestPreset: 'owl',
      coach: 'Itopata',
      color: '#3B82F6',
      side: 'attack',
      roundsWon: 6,
      seriesScore: 1,
      timeoutsRemaining: 2,
    },
    teamB: {
      name: 'TRIANGLES',
      tricode: 'TRG',
      crestPreset: 'triangles',
      coach: 'neilzinho',
      color: '#EF4444',
      side: 'defense',
      roundsWon: 5,
      seriesScore: 0,
      timeoutsRemaining: 1,
    },
    broadcast: {
      tournamentName: 'VCT MASTERS // TOURNAMENT LEXOGRINE',
      eventStage: 'PLAYOFFS // UPPER FINAL',
    },
    mapResults: [
      {
        map: 'Bind',
        pickType: 'pick',
        pickedByTricode: 'OWL',
        winnerKey: 'teamA',
        scoreA: 13,
        scoreB: 5,
        status: 'completed',
      },
      {
        map: 'Ascent',
        pickType: 'pick',
        pickedByTricode: 'TRG',
        winnerKey: null,
        scoreA: 6,
        scoreB: 5,
        status: 'live',
      },
      {
        map: 'Split',
        pickType: 'decider',
        winnerKey: null,
        scoreA: 0,
        scoreB: 0,
        status: 'upcoming',
      },
    ],
    roundHistory: initialRoundHistory,
    ultHistory: initialUltHistory,
  };
  sendMsg(adminWs, { type: 'admin_override', payload: initialOverride });

  // Emit roster
  emitObs('info_update', 'match_info', 'map', 'Ascent');
  emitObs('info_update', 'match_info', 'game_mode', 'Custom');
  for (const p of players) {
    emitObs('info_update', 'roster', `roster_${p.slot}`, {
      name: p.name,
      player_id: p.playerId,
      character: p.agent,
      team: p.team === 'teamA' ? 0 : 1,
      local: false,
    });
  }

  let roundNum = 12;
  let scoreA = 6;
  let scoreB = 5;

  const killPlayer = (attacker: SimPlayer, victim: SimPlayer, weapon: string, headshot: boolean) => {
    victim.alive = false;
    victim.hp = 0;
    victim.shield = 0;
    victim.deaths += 1;
    victim.hasSpike = false;
    attacker.kills += 1;
    attacker.ultPoints = Math.min(attacker.ultMax, attacker.ultPoints + 1);

    emitObs('game_event', 'kill_feed', 'kill_feed', {
      attacker: attacker.name,
      attacker_player_id: attacker.playerId,
      victim: victim.name,
      victim_player_id: victim.playerId,
      weapon,
      headshot,
    });
    if (victim.hasCompanion) {
      emitCompanion(victim, 'health', 0);
      emitCompanion(victim, 'shield', 0);
    }
    if (attacker.hasCompanion) {
      emitCompanion(attacker, 'ult_points', attacker.ultPoints);
    }
    pushScoreboard(true);
  };

  while (true) {
    console.log(`[sim] === Round ${roundNum} (${scoreA} - ${scoreB}) BUY PHASE ===`);
    for (const p of players) {
      p.alive = true;
      p.hp = 100;
      p.shield = p.shieldTier === 2 ? 50 : p.shieldTier === 1 ? 25 : p.shieldTier === 4 ? 25 : 0;
      p.abilities = {
        C: true,
        Q: true,
        E: true,
        X: p.ultPoints >= p.ultMax,
      };
      p.hasSpike = p.slot === 2;
    }

    emitObs('info_update', 'match_info', 'round_number', roundNum);
    emitObs('info_update', 'match_info', 'score', { teamA: scoreA, teamB: scoreB });
    emitObs('info_update', 'match_info', 'round_phase', 'shopping');
    emitObs('info_update', 'match_info', 'observing', players[0].playerId);
    pushScoreboard(true);
    pushCompanions();
    await wait(3500);

    // Mid-buy purchases (with occasional ECO round on Team B to showcase Buy Phase Economy comparison)
    const isEcoRound = roundNum % 3 === 0;
    players[0].credits = 1900;
    players[4].weapon = 'Vandal';
    players[4].shieldTier = 2;
    players[4].credits = 600;
    if (isEcoRound) {
      for (const p of players.filter((pl) => pl.team === 'teamB')) {
        p.weapon = p.slot === 9 ? 'Sheriff' : 'Classic';
        p.shieldTier = 0;
        p.shield = 0;
      }
    } else {
      players[9].weapon = 'Phantom';
      players[9].shieldTier = 2;
      players[9].credits = 1400;
    }
    pushScoreboard(true);
    pushCompanions();
    await wait(3000);

    console.log(`[sim] === Round ${roundNum} COMBAT PHASE ===`);
    emitObs('info_update', 'match_info', 'round_phase', 'combat');
    await wait(2000);

    // Cast ready ultimates so Ult History chart displays realistic climbing & reset arcs
    for (const p of players) {
      if (p.ultPoints >= p.ultMax) {
        p.ultPoints = 0;
        p.abilities.X = false;
        if (p.hasCompanion) emitCompanion(p, 'ult_points', 0);
      }
    }
    pushScoreboard(true);
    await wait(1200);

    // Opening utility + chip damage on Companion players
    players[0].abilities.E = false;
    players[0].hp = 72;
    players[0].shield = 26;
    players[5].abilities.Q = false;
    players[5].hp = 64;
    players[5].shield = 18;
    pushCompanions();
    await wait(2000);

    // First blood: zekken kills Derke
    killPlayer(players[0], players[5], 'Vandal', true);
    await wait(2200);

    // Trade kill: Alfajer kills bang (non-companion)
    emitObs('info_update', 'match_info', 'observing', players[7].playerId);
    killPlayer(players[7], players[3], 'Vandal', false);
    await wait(2000);

    // Spike planted!
    console.log(`[sim] Spike planted by ${players[2].name}`);
    players[2].hasSpike = false;
    emitObs('game_event', 'match_info', 'spike_planted', true);
    pushScoreboard(true);
    await wait(2500);

    // Post-plant damage & utility drain
    players[2].abilities.E = false;
    players[2].hp = 38;
    players[2].shield = 0;
    players[6].abilities.C = false;
    players[6].hp = 45;
    players[6].shield = 0;
    pushCompanions();
    await wait(2200);

    // johnqt kills Chronicle
    emitObs('info_update', 'match_info', 'observing', players[1].playerId);
    killPlayer(players[1], players[8], 'Phantom', true);
    await wait(2000);

    // Leo kills N4RRATE
    killPlayer(players[9], players[2], 'Phantom', false);
    await wait(1800);

    const teamAWins = roundNum % 2 === 0;
    if (teamAWins) {
      // Kill Zellsis & johnqt first so zekken enters a real 1v2 CLUTCH!
      killPlayer(players[6], players[4], 'Phantom', false);
      await wait(1100);
      killPlayer(players[7], players[1], 'Vandal', false);
      await wait(1500);
      // zekken wins 1v2 clutch vs Boaster & Alfajer
      killPlayer(players[0], players[6], 'Vandal', true);
      await wait(1400);
      killPlayer(players[0], players[7], 'Vandal', true);
      await wait(1200);
      scoreA += 1;
      emitObs('game_event', 'match_info', 'spike_detonated', true);
    } else {
      // Alfajer & Leo retake and defuse
      killPlayer(players[7], players[0], 'Vandal', true);
      await wait(1400);
      killPlayer(players[9], players[1], 'Phantom', false);
      await wait(1200);
      scoreB += 1;
      emitObs('game_event', 'match_info', 'spike_defused', true);
    }

    emitObs('info_update', 'match_info', 'score', { teamA: scoreA, teamB: scoreB });
    emitObs('info_update', 'match_info', 'round_phase', 'end');
    pushScoreboard(false);
    console.log(`[sim] === Round ${roundNum} END (SEN ${scoreA} - ${scoreB} FNC) ===`);
    await wait(4500);

    roundNum += 1;
    if (scoreA >= 13 || scoreB >= 13) {
      scoreA = 0;
      scoreB = 0;
      roundNum = 1;
    }
    for (const p of players) {
      p.credits = Math.min(9000, p.credits + 3000);
    }
  }
}

run().catch((err) => {
  console.error('[sim] Fatal error:', err);
  process.exit(1);
});
