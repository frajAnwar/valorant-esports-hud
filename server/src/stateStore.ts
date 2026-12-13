import {
  AGENT_META,
  COMPANION_STALE_MS,
  KILL_FEED_MAX_ITEMS,
  KILL_FEED_TTL_MS,
  ROUND_PHASE_DURATIONS_MS,
  SPIKE_DETONATE_MS,
  WEAPON_PRICES,
  type AdminOverridePayload,
  type BroadcastConfig,
  type BuyType,
  type ClutchState,
  type EventBanner,
  type KillFeedEntry,
  type MatchState,
  type OverwolfRawEvent,
  type PlayerAbilities,
  type PlayerState,
  type RoundHistoryEntry,
  type RoundPhase,
  type ShieldTier,
  type TeamEconomySummary,
  type TeamKey,
  type TeamOverride,
  type TeamState,
} from '@val-hud/shared';
import {
  extractBaseName,
  inferShieldTierFromValue,
  mapShieldTier,
  normalizeAgentName,
  normalizePlayerId,
  normalizeRoundPhase,
  normalizeWeaponName,
  parseAbilities,
  parseBoolean,
  parseNumber,
  safeParseJson,
  splitRiotId,
} from './gepNormalizer.js';

interface PendingCompanionPatch {
  hp?: number;
  shield?: number;
  shieldTier?: ShieldTier;
  abilities?: PlayerAbilities;
  weapon?: string;
  ultPoints?: number;
  lastSeenAt: number;
}

function createDefaultTeam(key: TeamKey): TeamState {
  if (key === 'teamA') {
    return {
      key: 'teamA',
      name: 'TEAM ALPHA',
      tricode: 'ALP',
      logoUrl: null,
      color: '#FF4655',
      side: 'attack',
      roundsWon: 0,
      seriesScore: 0,
      timeoutsRemaining: 2,
      maxTimeouts: 2,
      isTimeoutActive: false,
    };
  }
  return {
    key: 'teamB',
    name: 'TEAM OMEGA',
    tricode: 'OMG',
    logoUrl: null,
    color: '#18E2B4',
    side: 'defense',
    roundsWon: 0,
    seriesScore: 0,
    timeoutsRemaining: 2,
    maxTimeouts: 2,
    isTimeoutActive: false,
  };
}

function createDefaultEconomy(): TeamEconomySummary {
  return {
    totalCredits: 0,
    loadoutValue: 0,
    buyType: 'PISTOL',
    lossStreak: 0,
    nextLossBonus: 1900,
  };
}

function createDefaultBroadcastConfig(): BroadcastConfig {
  return {
    activeScene: 'live',
    tournamentName: 'VALORANT CHAMPIONS TOUR',
    eventStage: 'PLAYOFFS // UPPER BRACKET',
    useNativeTimerGap: false,
    topBarOnlyMode: false,
    techPauseActive: false,
    matchPointTeam: null,
    showScoreboardModal: false,
    showObservedHud: true,
    showSponsors: true,
    sponsors: {
      left: { label: 'YOUR SPONSOR', logoUrl: null, enabled: true },
      right: { label: 'YOUR SPONSOR', logoUrl: null, enabled: true },
      bottom: [
        { label: 'YOUR SPONSOR', logoUrl: null, enabled: true },
        { label: 'YOUR SPONSOR', logoUrl: null, enabled: true },
        { label: 'YOUR SPONSOR', logoUrl: null, enabled: true },
      ],
    },
    mvpSpotlight: null,
    mapResults: [],
  };
}

function createInitialMatchState(roomId: string, now = Date.now()): MatchState {
  return {
    roomId,
    updatedAt: now,
    map: 'Ascent',
    gameMode: 'Custom',
    seriesFormat: 'BO3',
    roundNumber: 0,
    roundPhase: 'waiting',
    phaseStartedAt: now,
    roundTimeRemainingMs: null,
    spike: {
      planted: false,
      plantedAt: null,
      detonateDurationMs: SPIKE_DETONATE_MS,
      timeRemainingMs: null,
      carrierPlayerId: null,
      defused: false,
      detonated: false,
    },
    teams: {
      teamA: createDefaultTeam('teamA'),
      teamB: createDefaultTeam('teamB'),
    },
    players: [],
    observingPlayerId: null,
    killFeed: [],
    connectedClients: {
      observerConnected: false,
      observerLastSeenAt: null,
      companionPlayerIds: [],
      hudClientCount: 0,
    },
    eventBanner: null,
    broadcast: createDefaultBroadcastConfig(),
    roundHistory: [],
    ultHistory: [],
    economy: {
      teamA: createDefaultEconomy(),
      teamB: createDefaultEconomy(),
    },
    clutch: null,
  };
}

export class MatchStateStore {
  private state: MatchState;
  private rawTeamMapping = new Map<string, TeamKey>();
  private pendingCompanions = new Map<string, PendingCompanionPatch>();
  private activeCompanionSockets = new Set<string>();
  private observerSockets = new Set<string>();
  private hudSockets = new Set<string>();
  private manualTeamNameLock = { teamA: false, teamB: false };
  private killCounter = 0;
  private roundKills = new Map<string, number>();
  private roundStartBuyTypes: { teamA: BuyType; teamB: BuyType } = {
    teamA: 'PISTOL',
    teamB: 'PISTOL',
  };
  private clutchCandidate: {
    playerId: string;
    team: TeamKey;
    maxOpponents: number;
  } | null = null;
  private lossStreaks: { teamA: number; teamB: number } = { teamA: 0, teamB: 0 };

  constructor(roomId: string, now = Date.now()) {
    this.state = createInitialMatchState(roomId, now);
  }

  getState(): MatchState {
    return this.state;
  }

  setObserverConnection(socketId: string, connected: boolean, now = Date.now()): void {
    if (connected) {
      this.observerSockets.add(socketId);
      this.state.connectedClients.observerConnected = true;
      this.state.connectedClients.observerLastSeenAt = now;
    } else {
      this.observerSockets.delete(socketId);
      this.state.connectedClients.observerConnected = this.observerSockets.size > 0;
    }
    this.state.updatedAt = now;
  }

  setCompanionConnection(
    socketKey: string,
    playerId: string | undefined,
    connected: boolean,
    now = Date.now()
  ): void {
    const normalized = normalizePlayerId(playerId);
    if (connected) {
      this.activeCompanionSockets.add(socketKey);
      if (normalized) {
        const player = this.findPlayerByIdentifier(normalized);
        if (player) {
          player.hasCompanion = true;
          player.companionLastSeenAt = now;
        }
      }
    } else {
      this.activeCompanionSockets.delete(socketKey);
    }
    this.refreshConnectedCompanionList();
    this.state.updatedAt = now;
  }

  setHudConnection(socketId: string, connected: boolean): void {
    if (connected) {
      this.hudSockets.add(socketId);
    } else {
      this.hudSockets.delete(socketId);
    }
    this.state.connectedClients.hudClientCount = this.hudSockets.size;
  }

  ingestEvent(event: OverwolfRawEvent, now = event.timestamp || Date.now()): void {
    this.state.updatedAt = now;

    if (event.role === 'observer') {
      this.state.connectedClients.observerConnected = true;
      this.state.connectedClients.observerLastSeenAt = now;
      this.handleObserverEvent(event, now);
    } else if (event.role === 'player') {
      this.handleCompanionEvent(event, now);
    }

    this.recomputeDerivedState();
  }

  exportPersistedConfig(): AdminOverridePayload {
    return {
      roomId: this.state.roomId,
      map: this.state.map,
      seriesFormat: this.state.seriesFormat,
      teamA: {
        name: this.state.teams.teamA.name,
        tricode: this.state.teams.teamA.tricode,
        logoUrl: this.state.teams.teamA.logoUrl,
        crestPreset: this.state.teams.teamA.crestPreset ?? null,
        coach: this.state.teams.teamA.coach,
        color: this.state.teams.teamA.color,
        seriesScore: this.state.teams.teamA.seriesScore,
        timeoutsRemaining: this.state.teams.teamA.timeoutsRemaining,
      },
      teamB: {
        name: this.state.teams.teamB.name,
        tricode: this.state.teams.teamB.tricode,
        logoUrl: this.state.teams.teamB.logoUrl,
        crestPreset: this.state.teams.teamB.crestPreset ?? null,
        coach: this.state.teams.teamB.coach,
        color: this.state.teams.teamB.color,
        seriesScore: this.state.teams.teamB.seriesScore,
        timeoutsRemaining: this.state.teams.teamB.timeoutsRemaining,
      },
      broadcast: {
        tournamentName: this.state.broadcast.tournamentName,
        eventStage: this.state.broadcast.eventStage,
        useNativeTimerGap: this.state.broadcast.useNativeTimerGap,
        topBarOnlyMode: this.state.broadcast.topBarOnlyMode,
        showSponsors: this.state.broadcast.showSponsors,
        sponsors: this.state.broadcast.sponsors,
        mapResults: this.state.broadcast.mapResults,
      },
    };
  }

  hydratePersistedConfig(payload: AdminOverridePayload, now = Date.now()): void {
    this.applyAdminOverride(payload, now);
  }

  applyAdminOverride(payload: AdminOverridePayload, now = Date.now()): MatchState {
    if (payload.resetMatch) {
      const preservedRoom = this.state.roomId;
      const preservedHudCount = this.hudSockets.size;
      const preservedObs = this.observerSockets.size > 0;
      const preservedObsSeen = this.state.connectedClients.observerLastSeenAt;
      this.state = createInitialMatchState(preservedRoom, now);
      this.rawTeamMapping.clear();
      this.pendingCompanions.clear();
      this.manualTeamNameLock = { teamA: false, teamB: false };
      this.state.connectedClients.hudClientCount = preservedHudCount;
      this.state.connectedClients.observerConnected = preservedObs;
      this.state.connectedClients.observerLastSeenAt = preservedObsSeen;
      return this.state;
    }

    if (payload.map !== undefined) this.state.map = payload.map;
    if (payload.seriesFormat !== undefined) this.state.seriesFormat = payload.seriesFormat;
    if (payload.roundNumber !== undefined) this.state.roundNumber = Math.max(0, payload.roundNumber);
    if (payload.roundPhase !== undefined) {
      this.transitionRoundPhase(payload.roundPhase, now);
    }

    if (payload.teamA) {
      this.applyTeamOverride('teamA', payload.teamA);
    }
    if (payload.teamB) {
      this.applyTeamOverride('teamB', payload.teamB);
    }

    if (payload.swapSides) {
      const prevA = this.state.teams.teamA.side;
      this.state.teams.teamA.side = this.state.teams.teamB.side;
      this.state.teams.teamB.side = prevA;
    }

    if (payload.triggerTimeout !== undefined) {
      if (payload.triggerTimeout === null) {
        this.state.teams.teamA.isTimeoutActive = false;
        this.state.teams.teamB.isTimeoutActive = false;
        if (this.state.eventBanner?.type === 'timeout') {
          this.state.eventBanner = null;
        }
      } else {
        const team = this.state.teams[payload.triggerTimeout];
        if (team.timeoutsRemaining > 0) {
          team.timeoutsRemaining -= 1;
        }
        team.isTimeoutActive = true;
        const otherKey: TeamKey = payload.triggerTimeout === 'teamA' ? 'teamB' : 'teamA';
        this.state.teams[otherKey].isTimeoutActive = false;
        this.state.eventBanner = {
          type: 'timeout',
          title: 'TACTICAL TIMEOUT',
          subtitle: `${team.name} (${team.timeoutsRemaining} LEFT)`,
          team: payload.triggerTimeout,
          expiresAt: now + 60_000,
        };
      }
    }

    if (payload.broadcast) {
      const b = payload.broadcast;
      if (b.activeScene !== undefined) this.state.broadcast.activeScene = b.activeScene;
      if (b.tournamentName !== undefined) this.state.broadcast.tournamentName = b.tournamentName;
      if (b.eventStage !== undefined) this.state.broadcast.eventStage = b.eventStage;
      if (b.useNativeTimerGap !== undefined) this.state.broadcast.useNativeTimerGap = b.useNativeTimerGap;
      if (b.topBarOnlyMode !== undefined) this.state.broadcast.topBarOnlyMode = b.topBarOnlyMode;
      if (b.techPauseActive !== undefined) this.state.broadcast.techPauseActive = b.techPauseActive;
      if (b.matchPointTeam !== undefined) this.state.broadcast.matchPointTeam = b.matchPointTeam;
      if (b.showScoreboardModal !== undefined) this.state.broadcast.showScoreboardModal = b.showScoreboardModal;
      if (b.showObservedHud !== undefined) this.state.broadcast.showObservedHud = b.showObservedHud;
      if (b.showSponsors !== undefined) this.state.broadcast.showSponsors = b.showSponsors;
      if (b.sponsors) {
        this.state.broadcast.sponsors = {
          left: b.sponsors.left ?? this.state.broadcast.sponsors.left,
          right: b.sponsors.right ?? this.state.broadcast.sponsors.right,
          bottom: b.sponsors.bottom ?? this.state.broadcast.sponsors.bottom,
        };
      }
      if (b.mvpSpotlight !== undefined) {
        this.state.broadcast.mvpSpotlight = b.mvpSpotlight;
      }
      if (b.mapResults !== undefined) {
        this.state.broadcast.mapResults = b.mapResults;
      }
    }

    if (payload.triggerTechPause !== undefined) {
      this.state.broadcast.techPauseActive = payload.triggerTechPause;
      if (payload.triggerTechPause) {
        this.state.eventBanner = {
          type: 'tech_pause',
          title: 'TECHNICAL PAUSE',
          subtitle: 'MATCH PAUSED BY TOURNAMENT ADMIN',
          expiresAt: now + 3_600_000,
        };
      } else if (this.state.eventBanner?.type === 'tech_pause') {
        this.state.eventBanner = null;
      }
    }

    if (payload.triggerMatchPoint !== undefined) {
      this.state.broadcast.matchPointTeam = payload.triggerMatchPoint;
      if (payload.triggerMatchPoint) {
        const team = this.state.teams[payload.triggerMatchPoint];
        this.state.eventBanner = {
          type: 'match_point',
          title: 'MATCH POINT',
          subtitle: `${team.name} NEED 1 ROUND TO WIN`,
          team: payload.triggerMatchPoint,
          expiresAt: now + 12_000,
        };
      } else if (this.state.eventBanner?.type === 'match_point') {
        this.state.eventBanner = null;
      }
    }

    if (payload.mapResults !== undefined) {
      this.state.broadcast.mapResults = payload.mapResults;
    }
    if (payload.roundHistory !== undefined) {
      this.state.roundHistory = payload.roundHistory;
    }
    if (payload.ultHistory !== undefined) {
      this.state.ultHistory = payload.ultHistory;
    }

    if (payload.triggerMvp !== undefined) {
      if (payload.triggerMvp === null) {
        this.state.broadcast.mvpSpotlight = null;
      } else {
        const target = payload.triggerMvp.playerId
          ? this.findPlayerByIdentifier(payload.triggerMvp.playerId)
          : this.computeMatchMvp();
        if (target) {
          const duration =
            payload.triggerMvp.durationMs === undefined
              ? 12_000
              : payload.triggerMvp.durationMs;
          this.state.broadcast.mvpSpotlight = {
            playerId: target.playerId,
            playerName: target.name,
            teamKey: target.team,
            teamName: this.state.teams[target.team].name,
            agent: target.agent,
            kills: target.kills,
            deaths: target.deaths,
            assists: target.assists,
            headline: payload.triggerMvp.headline?.trim() || 'IS THE MVP',
            expiresAt: duration !== null ? now + duration : null,
          };
        }
      }
    }

    this.recomputeDerivedState();
    this.state.updatedAt = now;
    return this.state;
  }

  tick(now = Date.now()): MatchState {
    // Recompute spike countdown
    if (this.state.spike.planted && this.state.spike.plantedAt !== null) {
      const elapsed = now - this.state.spike.plantedAt;
      const remaining = Math.max(0, this.state.spike.detonateDurationMs - elapsed);
      this.state.spike.timeRemainingMs = remaining;
      this.state.roundTimeRemainingMs = remaining;
    } else {
      const duration = this.getPhaseDurationMs(this.state.roundPhase, this.state.roundNumber);
      if (duration !== null) {
        const elapsed = now - this.state.phaseStartedAt;
        this.state.roundTimeRemainingMs = Math.max(0, duration - elapsed);
      } else {
        this.state.roundTimeRemainingMs = null;
      }
    }

    // Expire stale companion feeds gracefully back to Observer-only fallback
    let companionChanged = false;
    for (const player of this.state.players) {
      if (
        player.hasCompanion &&
        player.companionLastSeenAt !== null &&
        now - player.companionLastSeenAt > COMPANION_STALE_MS
      ) {
        player.hasCompanion = false;
        player.hp = player.alive ? null : 0;
        player.shield = null;
        player.abilities = null;
        if (player.weaponSource === 'companion') {
          player.weaponSource = 'observer';
        }
        companionChanged = true;
      }
    }
    if (companionChanged) {
      this.refreshConnectedCompanionList();
    }

    // Prune expired event banners & MVP spotlight
    if (this.state.eventBanner && now >= this.state.eventBanner.expiresAt) {
      this.state.eventBanner = null;
      this.state.teams.teamA.isTimeoutActive = false;
      this.state.teams.teamB.isTimeoutActive = false;
    }
    if (
      this.state.broadcast.mvpSpotlight?.expiresAt !== null &&
      this.state.broadcast.mvpSpotlight?.expiresAt !== undefined &&
      now >= this.state.broadcast.mvpSpotlight.expiresAt
    ) {
      this.state.broadcast.mvpSpotlight = null;
    }

    // Prune expired kill feed entries
    if (this.state.killFeed.length > 0) {
      this.state.killFeed = this.state.killFeed.filter(
        (entry) => now - entry.timestamp <= KILL_FEED_TTL_MS
      );
    }

    this.recomputeDerivedState();
    this.state.updatedAt = now;
    return this.state;
  }

  private applyTeamOverride(key: TeamKey, override: TeamOverride): void {
    const team = this.state.teams[key];
    if (override.name !== undefined) {
      team.name = override.name;
      this.manualTeamNameLock[key] = true;
    }
    if (override.tricode !== undefined) team.tricode = override.tricode.toUpperCase().slice(0, 5);
    if (override.logoUrl !== undefined) team.logoUrl = override.logoUrl;
    if (override.crestPreset !== undefined) team.crestPreset = override.crestPreset;
    if (override.coach !== undefined) team.coach = override.coach;
    if (override.color !== undefined) team.color = override.color;
    if (override.side !== undefined) team.side = override.side;
    if (override.roundsWon !== undefined) team.roundsWon = Math.max(0, override.roundsWon);
    if (override.seriesScore !== undefined) team.seriesScore = Math.max(0, override.seriesScore);
    if (override.timeoutsRemaining !== undefined) {
      team.timeoutsRemaining = Math.max(0, override.timeoutsRemaining);
    }
    if (override.isTimeoutActive !== undefined) team.isTimeoutActive = override.isTimeoutActive;
  }

  private getPhaseDurationMs(phase: RoundPhase, roundNumber: number): number | null {
    if (phase === 'shopping') {
      const isPistol = roundNumber === 1 || roundNumber === 13;
      return isPistol ? ROUND_PHASE_DURATIONS_MS.shoppingPistol : ROUND_PHASE_DURATIONS_MS.shopping;
    }
    if (phase === 'combat') return ROUND_PHASE_DURATIONS_MS.combat;
    if (phase === 'end') return ROUND_PHASE_DURATIONS_MS.end;
    return null;
  }

  private handleObserverEvent(event: OverwolfRawEvent, now: number): void {
    const key = event.key;
    const val = safeParseJson(event.value);

    // Match-wide info
    if (key === 'map') {
      if (typeof val === 'string' && val.trim()) {
        this.state.map = val.trim();
      }
      return;
    }

    if (key === 'game_mode') {
      if (typeof val === 'string' && val.trim()) {
        this.state.gameMode = val.trim();
      } else if (val && typeof val === 'object') {
        const obj = val as Record<string, unknown>;
        if (typeof obj.mode === 'string') this.state.gameMode = obj.mode;
      }
      return;
    }

    if (key === 'round_number') {
      const round = parseNumber(val, this.state.roundNumber);
      if (round > 0) this.state.roundNumber = round;
      return;
    }

    if (key === 'round_phase') {
      const phase = normalizeRoundPhase(val);
      if (phase) this.transitionRoundPhase(phase, now);
      return;
    }

    if (key === 'score' || key === 'match_score') {
      this.handleScoreUpdate(val);
      return;
    }

    if (key === 'team') {
      if (typeof val === 'string') {
        const side = val.toLowerCase();
        if (side === 'attack' || side === 'defense') {
          this.state.teams.teamA.side = side;
          this.state.teams.teamB.side = side === 'attack' ? 'defense' : 'attack';
        }
      }
      return;
    }

    if (key === 'observing') {
      const targetName = typeof val === 'string' ? val : String(val ?? '');
      const found = this.findPlayerByIdentifier(targetName);
      this.state.observingPlayerId = found ? found.playerId : null;
      for (const p of this.state.players) {
        p.isObserved = found ? p.playerId === found.playerId : false;
      }
      return;
    }

    if (key === 'spike_planted') {
      const planted = parseBoolean(val, true);
      if (planted) {
        this.state.spike.planted = true;
        this.state.spike.plantedAt = now;
        this.state.spike.timeRemainingMs = this.state.spike.detonateDurationMs;
        this.state.spike.defused = false;
        this.state.spike.detonated = false;
        this.state.eventBanner = {
          type: 'spike_planted',
          title: 'SPIKE PLANTED',
          subtitle: '45.0s TO DETONATION',
          expiresAt: now + 4_000,
        };
      }
      return;
    }

    if (key === 'spike_defused') {
      this.state.spike.planted = false;
      this.state.spike.defused = true;
      this.state.spike.timeRemainingMs = 0;
      const defTeam: TeamKey =
        this.state.teams.teamA.side === 'defense' ? 'teamA' : 'teamB';
      this.recordRoundHistory(this.state.roundNumber || 1, defTeam, 'defuse');
      this.recordRoundOutcome(defTeam);
      this.state.eventBanner = this.buildSmartRoundWinBanner(
        defTeam,
        'SPIKE DEFUSED',
        now
      );
      return;
    }

    if (key === 'spike_detonated') {
      this.state.spike.planted = false;
      this.state.spike.detonated = true;
      this.state.spike.timeRemainingMs = 0;
      const atkTeam: TeamKey =
        this.state.teams.teamA.side === 'attack' ? 'teamA' : 'teamB';
      this.recordRoundHistory(this.state.roundNumber || 1, atkTeam, 'detonation');
      this.recordRoundOutcome(atkTeam);
      this.state.eventBanner = this.buildSmartRoundWinBanner(
        atkTeam,
        'SPIKE DETONATED',
        now
      );
      return;
    }

    if (key === 'round_winner') {
      if (val && typeof val === 'object') {
        const obj = val as Record<string, unknown>;
        const team = this.resolveTeamKey(obj.team ?? obj.winner);
        if (team) {
          this.recordRoundHistory(this.state.roundNumber || 1, team, 'elimination');
          this.recordRoundOutcome(team);
          this.state.eventBanner = this.buildSmartRoundWinBanner(
            team,
            typeof obj.reason === 'string' ? obj.reason : undefined,
            now
          );
        }
      }
      return;
    }

    if (key.startsWith('roster_')) {
      const slot = parseNumber(key.replace('roster_', ''), 0);
      if (val && typeof val === 'object') {
        this.upsertRosterPlayer(slot, val as Record<string, unknown>, now);
      }
      return;
    }

    if (key.startsWith('scoreboard_')) {
      const slot = parseNumber(key.replace('scoreboard_', ''), 0);
      if (val && typeof val === 'object') {
        this.upsertScoreboardPlayer(slot, val as Record<string, unknown>, now);
      }
      return;
    }

    if (key === 'kill_feed') {
      if (val && typeof val === 'object') {
        this.handleKillFeed(val as Record<string, unknown>, now);
      }
      return;
    }

    if (key === 'match_outcome') {
      this.transitionRoundPhase('game_end', now);
      return;
    }
  }

  private transitionRoundPhase(nextPhase: RoundPhase, now: number): void {
    const prev = this.state.roundPhase;
    if (prev === nextPhase) return;
    this.state.roundPhase = nextPhase;
    this.state.phaseStartedAt = now;
    this.recordUltSample(now);

    if (nextPhase === 'combat') {
      this.recomputeDerivedState();
      this.roundStartBuyTypes = {
        teamA: this.state.economy.teamA.buyType,
        teamB: this.state.economy.teamB.buyType,
      };
    }

    if (nextPhase === 'shopping') {
      // New round reset
      this.roundKills.clear();
      this.clutchCandidate = null;
      this.state.clutch = null;
      this.state.spike = {
        planted: false,
        plantedAt: null,
        detonateDurationMs: SPIKE_DETONATE_MS,
        timeRemainingMs: null,
        carrierPlayerId: null,
        defused: false,
        detonated: false,
      };
      this.state.teams.teamA.isTimeoutActive = false;
      this.state.teams.teamB.isTimeoutActive = false;
      if (this.state.eventBanner?.type !== 'timeout' && !this.state.broadcast.techPauseActive) {
        this.state.eventBanner = null;
      }
      for (const player of this.state.players) {
        player.alive = true;
        player.hp = player.hasCompanion ? 100 : null;
        player.hasSpike = false;
      }
    }
  }

  private handleScoreUpdate(val: unknown): void {
    if (!val || typeof val !== 'object') return;
    const obj = val as Record<string, unknown>;
    if (obj.teamA !== undefined || obj.teamB !== undefined) {
      if (obj.teamA !== undefined) this.state.teams.teamA.roundsWon = parseNumber(obj.teamA);
      if (obj.teamB !== undefined) this.state.teams.teamB.roundsWon = parseNumber(obj.teamB);
      return;
    }
    if (obj.won !== undefined || obj.lost !== undefined) {
      this.state.teams.teamA.roundsWon = parseNumber(obj.won, this.state.teams.teamA.roundsWon);
      this.state.teams.teamB.roundsWon = parseNumber(obj.lost, this.state.teams.teamB.roundsWon);
      return;
    }
    if (obj.team_0 !== undefined || obj.team_1 !== undefined) {
      this.state.teams.teamA.roundsWon = parseNumber(obj.team_0, this.state.teams.teamA.roundsWon);
      this.state.teams.teamB.roundsWon = parseNumber(obj.team_1, this.state.teams.teamB.roundsWon);
    }
  }

  private resolveTeamKey(rawTeam: unknown): TeamKey | null {
    if (rawTeam === undefined || rawTeam === null) return null;
    const rawStr = String(rawTeam).trim().toLowerCase();
    if (!rawStr) return null;
    if (rawStr === 'teama' || rawStr === 'team_a' || rawStr === 'alpha') return 'teamA';
    if (rawStr === 'teamb' || rawStr === 'team_b' || rawStr === 'omega') return 'teamB';

    const existing = this.rawTeamMapping.get(rawStr);
    if (existing) return existing;

    // Assign deterministically: first distinct raw team id -> teamA, second -> teamB
    if (rawStr === '0' || rawStr === 'blue' || rawStr === 'ally' || rawStr === 'attack') {
      if (![...this.rawTeamMapping.values()].includes('teamA')) {
        this.rawTeamMapping.set(rawStr, 'teamA');
        return 'teamA';
      }
    }
    if (rawStr === '1' || rawStr === 'red' || rawStr === 'enemy' || rawStr === 'defense') {
      if (![...this.rawTeamMapping.values()].includes('teamB')) {
        this.rawTeamMapping.set(rawStr, 'teamB');
        return 'teamB';
      }
    }

    const usedValues = new Set(this.rawTeamMapping.values());
    const assigned: TeamKey = !usedValues.has('teamA') ? 'teamA' : 'teamB';
    this.rawTeamMapping.set(rawStr, assigned);
    return assigned;
  }

  private upsertRosterPlayer(slot: number, data: Record<string, unknown>, now: number): void {
    const rawName = String(data.name ?? data.player_name ?? `Player ${slot + 1}`);
    const { name, tag } = splitRiotId(rawName);
    const playerId = String(data.player_id ?? data.playerId ?? rawName);
    const agent = normalizeAgentName(data.character ?? data.agent);
    const team = this.resolveTeamKey(data.team) ?? (slot < 5 ? 'teamA' : 'teamB');
    const agentMeta = AGENT_META[agent];

    let player = this.findPlayerByIdentifier(playerId) ?? this.findPlayerByIdentifier(rawName);
    if (!player) {
      player = {
        playerId,
        name,
        tag,
        agent,
        team,
        slot,
        alive: true,
        hp: null,
        maxHp: 100,
        shield: null,
        shieldTier: 'none',
        weapon: 'Classic',
        weaponSource: 'observer',
        hasSpike: false,
        abilities: null,
        ultPoints: 0,
        ultMax: agentMeta?.ultMax ?? 7,
        ultReady: false,
        credits: 800,
        kills: 0,
        deaths: 0,
        assists: 0,
        hasCompanion: false,
        companionLastSeenAt: null,
        isObserved: false,
      };
      this.state.players.push(player);
      this.sortPlayers();
    } else {
      player.name = name;
      if (tag) player.tag = tag;
      if (agent !== 'Unknown') {
        player.agent = agent;
        player.ultMax = agentMeta?.ultMax ?? player.ultMax;
      }
      player.team = team;
      player.slot = slot;
    }

    this.applyPendingCompanion(player, now);
  }

  private upsertScoreboardPlayer(
    slot: number,
    data: Record<string, unknown>,
    now: number
  ): void {
    const rawName = String(data.name ?? data.player_name ?? `Player ${slot + 1}`);
    const playerId = String(data.player_id ?? data.playerId ?? rawName);
    let player =
      this.findPlayerByIdentifier(playerId) ??
      this.findPlayerByIdentifier(rawName) ??
      this.state.players.find((p) => p.slot === slot);

    if (!player) {
      this.upsertRosterPlayer(slot, data, now);
      player =
        this.findPlayerByIdentifier(playerId) ??
        this.findPlayerByIdentifier(rawName) ??
        this.state.players.find((p) => p.slot === slot);
    }
    if (!player) return;

    if (data.character ?? data.agent) {
      const agent = normalizeAgentName(data.character ?? data.agent);
      if (agent !== 'Unknown') {
        player.agent = agent;
        player.ultMax = AGENT_META[agent]?.ultMax ?? player.ultMax;
      }
    }

    const alive =
      data.alive !== undefined ? parseBoolean(data.alive, player.alive) : player.alive;
    player.alive = alive;

    if (data.kills !== undefined) player.kills = parseNumber(data.kills, player.kills);
    if (data.deaths !== undefined) player.deaths = parseNumber(data.deaths, player.deaths);
    if (data.assists !== undefined) player.assists = parseNumber(data.assists, player.assists);
    if (data.money !== undefined || data.credits !== undefined) {
      player.credits = parseNumber(data.money ?? data.credits, player.credits);
    }

    if (data.ult_points !== undefined || data.ultPoints !== undefined) {
      player.ultPoints = parseNumber(data.ult_points ?? data.ultPoints, player.ultPoints);
    }
    if (data.ult_max !== undefined || data.ultMax !== undefined) {
      player.ultMax = parseNumber(data.ult_max ?? data.ultMax, player.ultMax);
    }
    player.ultReady = player.ultPoints >= player.ultMax && player.ultMax > 0;

    if (data.spike !== undefined || data.hasSpike !== undefined) {
      const hasSpike = parseBoolean(data.spike ?? data.hasSpike, false);
      player.hasSpike = hasSpike;
      if (hasSpike) {
        this.state.spike.carrierPlayerId = player.playerId;
      } else if (this.state.spike.carrierPlayerId === player.playerId) {
        this.state.spike.carrierPlayerId = null;
      }
    }

    if (data.shield !== undefined) {
      player.shieldTier = mapShieldTier(data.shield);
      if (!player.hasCompanion) {
        player.shield = null;
      }
    }

    // Resilient weapon merge: never overwrite companion-known weapon with Observer '??'
    if (data.weapon !== undefined) {
      const obsWeapon = normalizeWeaponName(data.weapon);
      if (obsWeapon !== '??') {
        if (!player.hasCompanion || player.weaponSource === 'observer') {
          player.weapon = obsWeapon;
          player.weaponSource = 'observer';
        }
      } else if (!player.hasCompanion) {
        player.weapon = '??';
        player.weaponSource = 'observer';
      }
    }

    // Resilient HP merge: Observer never clobbers Companion HP while alive
    if (!alive) {
      player.hp = 0;
      player.shield = 0;
    } else if (!player.hasCompanion) {
      player.hp = null;
      player.shield = null;
      player.abilities = null;
    }
  }

  private handleKillFeed(data: Record<string, unknown>, now: number): void {
    const rawAttacker = String(data.attacker ?? '');
    const rawVictim = String(data.victim ?? '');
    if (!rawVictim) return;

    const attackerPlayer = rawAttacker
      ? this.findPlayerByIdentifier(String(data.attacker_player_id ?? rawAttacker))
      : undefined;
    const victimPlayer = this.findPlayerByIdentifier(
      String(data.victim_player_id ?? rawVictim)
    );

    if (attackerPlayer) {
      this.roundKills.set(
        attackerPlayer.playerId,
        (this.roundKills.get(attackerPlayer.playerId) ?? 0) + 1
      );
    }

    if (victimPlayer) {
      victimPlayer.alive = false;
      victimPlayer.hp = 0;
      victimPlayer.shield = 0;
    }

    const assists: string[] = [];
    for (const assistKey of ['assist1', 'assist2', 'assist3', 'assist4']) {
      const a = data[assistKey];
      if (typeof a === 'string' && a.trim()) {
        assists.push(splitRiotId(a).name);
      }
    }

    const entry: KillFeedEntry = {
      id: `kf-${now}-${++this.killCounter}`,
      timestamp: now,
      attackerName: attackerPlayer?.name ?? (rawAttacker ? splitRiotId(rawAttacker).name : 'World'),
      attackerTeam: attackerPlayer?.team ?? null,
      attackerAgent: attackerPlayer?.agent,
      victimName: victimPlayer?.name ?? splitRiotId(rawVictim).name,
      victimTeam: victimPlayer?.team ?? null,
      victimAgent: victimPlayer?.agent,
      weapon: normalizeWeaponName(data.weapon ?? data.ult ?? 'Weapon'),
      headshot: parseBoolean(data.headshot, false),
      assists,
    };

    this.state.killFeed = [entry, ...this.state.killFeed].slice(0, KILL_FEED_MAX_ITEMS);
  }

  private handleCompanionEvent(event: OverwolfRawEvent, now: number): void {
    const rawPlayerId = event.playerId ?? '';
    const normKey = normalizePlayerId(rawPlayerId);
    if (!normKey) return;

    const player = this.findPlayerByIdentifier(rawPlayerId);
    const val = safeParseJson(event.value);

    if (!player) {
      // Buffer until Observer roster creates the player
      const patch: PendingCompanionPatch = this.pendingCompanions.get(normKey) ?? {
        lastSeenAt: now,
      };
      patch.lastSeenAt = now;
      this.applyCompanionFieldToTarget(patch, event.key, val);
      this.pendingCompanions.set(normKey, patch);
      return;
    }

    player.hasCompanion = true;
    player.companionLastSeenAt = now;
    this.applyCompanionFieldToPlayer(player, event.key, val);
    this.refreshConnectedCompanionList();
  }

  private applyCompanionFieldToTarget(
    target: PendingCompanionPatch,
    key: string,
    val: unknown
  ): void {
    if (key === 'health' || key === 'hp') {
      target.hp = Math.max(0, Math.min(100, parseNumber(val, 100)));
    } else if (key === 'shield' || key === 'armor') {
      const armor = Math.max(0, Math.min(50, parseNumber(val, 0)));
      target.shield = armor;
      target.shieldTier = inferShieldTierFromValue(armor);
    } else if (key === 'abilities') {
      const abilities = parseAbilities(val);
      if (abilities) target.abilities = abilities;
    } else if (key === 'weapon' || key === 'held_weapon') {
      const w = normalizeWeaponName(val);
      if (w !== '??') target.weapon = w;
    } else if (key === 'ult_points' || key === 'ultPoints') {
      target.ultPoints = parseNumber(val, 0);
    }
  }

  private applyCompanionFieldToPlayer(
    player: PlayerState,
    key: string,
    val: unknown
  ): void {
    if (key === 'health' || key === 'hp') {
      const hp = Math.max(0, Math.min(100, parseNumber(val, 100)));
      player.hp = hp;
      player.alive = hp > 0;
      if (!player.alive) player.shield = 0;
    } else if (key === 'shield' || key === 'armor') {
      const armor = Math.max(0, Math.min(50, parseNumber(val, 0)));
      player.shield = armor;
      player.shieldTier = inferShieldTierFromValue(armor);
    } else if (key === 'abilities') {
      const abilities = parseAbilities(val);
      if (abilities) player.abilities = abilities;
    } else if (key === 'weapon' || key === 'held_weapon') {
      const w = normalizeWeaponName(val);
      if (w !== '??') {
        player.weapon = w;
        player.weaponSource = 'companion';
      }
    } else if (key === 'ult_points' || key === 'ultPoints') {
      player.ultPoints = parseNumber(val, player.ultPoints);
      player.ultReady = player.ultPoints >= player.ultMax && player.ultMax > 0;
    }
  }

  private applyPendingCompanion(player: PlayerState, now: number): void {
    const keysToCheck = [
      normalizePlayerId(player.playerId),
      normalizePlayerId(player.tag ? `${player.name}#${player.tag}` : player.name),
      extractBaseName(player.name),
    ].filter(Boolean);

    for (const k of keysToCheck) {
      const pending = this.pendingCompanions.get(k);
      if (pending && now - pending.lastSeenAt <= COMPANION_STALE_MS) {
        player.hasCompanion = true;
        player.companionLastSeenAt = pending.lastSeenAt;
        if (pending.hp !== undefined) {
          player.hp = pending.hp;
          player.alive = pending.hp > 0;
        }
        if (pending.shield !== undefined) player.shield = pending.shield;
        if (pending.shieldTier !== undefined) player.shieldTier = pending.shieldTier;
        if (pending.abilities !== undefined) player.abilities = pending.abilities;
        if (pending.weapon !== undefined) {
          player.weapon = pending.weapon;
          player.weaponSource = 'companion';
        }
        if (pending.ultPoints !== undefined) {
          player.ultPoints = pending.ultPoints;
          player.ultReady = player.ultPoints >= player.ultMax && player.ultMax > 0;
        }
        this.pendingCompanions.delete(k);
        this.refreshConnectedCompanionList();
        return;
      }
    }
  }

  private findPlayerByIdentifier(identifier: string): PlayerState | undefined {
    const norm = normalizePlayerId(identifier);
    if (!norm) return undefined;
    const base = extractBaseName(identifier);

    // 1. Exact playerId or exact full Riot ID match
    const exact = this.state.players.find(
      (p) =>
        normalizePlayerId(p.playerId) === norm ||
        normalizePlayerId(p.tag ? `${p.name}#${p.tag}` : p.name) === norm
    );
    if (exact) return exact;

    // 2. Base name match (e.g. "TenZ" matches "TenZ#SEN")
    return this.state.players.find(
      (p) => extractBaseName(p.name) === base || extractBaseName(p.playerId) === base
    );
  }

  private refreshConnectedCompanionList(): void {
    this.state.connectedClients.companionPlayerIds = this.state.players
      .filter((p) => p.hasCompanion)
      .map((p) => p.playerId);
  }

  private sortPlayers(): void {
    this.state.players.sort((a, b) => {
      if (a.team !== b.team) return a.team === 'teamA' ? -1 : 1;
      return a.slot - b.slot;
    });
  }

  private computeMatchMvp(): PlayerState | undefined {
    if (this.state.players.length === 0) return undefined;
    return [...this.state.players].sort((a, b) => {
      if (b.kills !== a.kills) return b.kills - a.kills;
      if (a.deaths !== b.deaths) return a.deaths - b.deaths;
      return b.assists - a.assists;
    })[0];
  }

  private recordRoundHistory(
    roundNumber: number,
    winner: TeamKey,
    reason: RoundHistoryEntry['reason']
  ): void {
    const existingIdx = this.state.roundHistory.findIndex(
      (r) => r.roundNumber === roundNumber
    );
    const entry: RoundHistoryEntry = { roundNumber, winner, reason };
    if (existingIdx >= 0) {
      this.state.roundHistory[existingIdx] = entry;
    } else {
      this.state.roundHistory = [...this.state.roundHistory, entry].sort(
        (a, b) => a.roundNumber - b.roundNumber
      );
    }
  }

  private recordUltSample(now: number): void {
    if (this.state.players.length === 0) return;
    const values: Record<string, number> = {};
    for (const p of this.state.players) {
      const pct = p.ultMax > 0 ? Math.min(100, Math.round((p.ultPoints / p.ultMax) * 100)) : 0;
      values[p.playerId] = pct;
    }
    const round = this.state.roundNumber || 1;
    const label = `R${round}`;
    const last = this.state.ultHistory[this.state.ultHistory.length - 1];
    if (last && last.roundNumber === round) {
      this.state.ultHistory = [
        ...this.state.ultHistory.slice(0, -1),
        { timestamp: now, label, roundNumber: round, values },
      ];
      return;
    }
    this.state.ultHistory = [
      ...this.state.ultHistory,
      { timestamp: now, label, roundNumber: round, values },
    ].slice(-24);
  }

  private recordRoundOutcome(winner: TeamKey): void {
    const loser: TeamKey = winner === 'teamA' ? 'teamB' : 'teamA';
    this.lossStreaks[winner] = 0;
    this.lossStreaks[loser] = Math.min(2, this.lossStreaks[loser] + 1);
  }

  private buildSmartRoundWinBanner(
    winner: TeamKey,
    defaultSubtitle: string | undefined,
    now: number
  ): EventBanner {
    const winnerTeam = this.state.teams[winner];
    const loser: TeamKey = winner === 'teamA' ? 'teamB' : 'teamA';
    const winnerPlayers = this.state.players.filter((p) => p.team === winner);
    const winnerAlive = winnerPlayers.filter((p) => p.alive);

    // 1. ACE check (any winning player with 5 kills this round)
    const acePlayer = winnerPlayers.find(
      (p) => (this.roundKills.get(p.playerId) ?? 0) >= 5
    );
    if (acePlayer) {
      return {
        type: 'ace',
        title: `${acePlayer.name.toUpperCase()} ACE`,
        subtitle: `${winnerTeam.name} ROUND WIN`,
        team: winner,
        expiresAt: now + 5_500,
      };
    }

    // 2. CLUTCH check (winner ended with 1 alive after facing >= 2 opponents)
    if (
      this.clutchCandidate &&
      this.clutchCandidate.team === winner &&
      this.clutchCandidate.maxOpponents >= 2 &&
      winnerAlive.length === 1
    ) {
      return {
        type: 'clutch',
        title: `1v${this.clutchCandidate.maxOpponents} CLUTCH`,
        subtitle: `${winnerAlive[0].name.toUpperCase()} // ${winnerTeam.name}`,
        team: winner,
        expiresAt: now + 5_500,
      };
    }

    // 3. FLAWLESS check (all 5 alive on winning team)
    if (winnerPlayers.length === 5 && winnerAlive.length === 5) {
      return {
        type: 'flawless',
        title: 'FLAWLESS',
        subtitle: `${winnerTeam.name} ROUND WIN`,
        team: winner,
        expiresAt: now + 5_500,
      };
    }

    // 4. THRIFTY check (winning team started on ECO/FORCE vs FULL BUY)
    const winnerBuy = this.roundStartBuyTypes[winner];
    const loserBuy = this.roundStartBuyTypes[loser];
    if (
      (winnerBuy === 'ECO' || winnerBuy === 'FORCE') &&
      loserBuy === 'FULL BUY'
    ) {
      return {
        type: 'thrifty',
        title: 'THRIFTY',
        subtitle: `${winnerTeam.name} (${winnerBuy} VS ${loserBuy})`,
        team: winner,
        expiresAt: now + 5_500,
      };
    }

    return {
      type: 'round_win',
      title: `${winnerTeam.name} ROUND WIN`,
      subtitle: defaultSubtitle,
      team: winner,
      expiresAt: now + 5_500,
    };
  }

  private recomputeDerivedState(): void {
    // 1. Economy summaries
    this.state.economy = {
      teamA: this.computeTeamEconomy('teamA'),
      teamB: this.computeTeamEconomy('teamB'),
    };

    // 2. Auto match point tracking (when roundsWon >= 12)
    if (this.state.teams.teamA.roundsWon >= 12 && this.state.teams.teamB.roundsWon < 12) {
      this.state.broadcast.matchPointTeam = 'teamA';
    } else if (
      this.state.teams.teamB.roundsWon >= 12 &&
      this.state.teams.teamA.roundsWon < 12
    ) {
      this.state.broadcast.matchPointTeam = 'teamB';
    } else if (
      this.state.teams.teamA.roundsWon >= 12 &&
      this.state.teams.teamB.roundsWon >= 12
    ) {
      this.state.broadcast.matchPointTeam =
        this.state.teams.teamA.roundsWon > this.state.teams.teamB.roundsWon
          ? 'teamA'
          : this.state.teams.teamB.roundsWon > this.state.teams.teamA.roundsWon
            ? 'teamB'
            : null;
    }

    // 3. Auto 1vX Clutch detection during combat
    if (this.state.roundPhase !== 'combat') {
      this.state.clutch = null;
      return;
    }

    const aliveA = this.state.players.filter((p) => p.team === 'teamA' && p.alive);
    const aliveB = this.state.players.filter((p) => p.team === 'teamB' && p.alive);

    let clutch: ClutchState | null = null;
    if (aliveA.length === 1 && aliveB.length >= 1) {
      const p = aliveA[0];
      clutch = {
        active: true,
        playerId: p.playerId,
        playerName: p.name,
        team: 'teamA',
        agent: p.agent,
        opponentsAlive: aliveB.length,
        is1v1: aliveB.length === 1,
        hp: p.hp,
        weapon: p.weapon,
      };
    } else if (aliveB.length === 1 && aliveA.length >= 1) {
      const p = aliveB[0];
      clutch = {
        active: true,
        playerId: p.playerId,
        playerName: p.name,
        team: 'teamB',
        agent: p.agent,
        opponentsAlive: aliveA.length,
        is1v1: aliveA.length === 1,
        hp: p.hp,
        weapon: p.weapon,
      };
    }

    if (clutch) {
      const prevMax =
        this.clutchCandidate && this.clutchCandidate.playerId === clutch.playerId
          ? this.clutchCandidate.maxOpponents
          : 0;
      this.clutchCandidate = {
        playerId: clutch.playerId,
        team: clutch.team,
        maxOpponents: Math.max(prevMax, clutch.opponentsAlive),
      };
    }
    this.state.clutch = clutch;
  }

  private computeTeamEconomy(key: TeamKey): TeamEconomySummary {
    const teamPlayers = this.state.players.filter((p) => p.team === key);
    let totalCredits = 0;
    let loadoutValue = 0;

    for (const p of teamPlayers) {
      totalCredits += p.credits;
      const weaponCost = WEAPON_PRICES[p.weapon] ?? 0;
      const shieldCost =
        p.shieldTier === 'heavy'
          ? 1000
          : p.shieldTier === 'regen'
            ? 650
            : p.shieldTier === 'light'
              ? 400
              : 0;
      loadoutValue += weaponCost + shieldCost;
    }

    const round = this.state.roundNumber;
    const isPistol = round === 1 || round === 13;
    let buyType: BuyType = 'FULL BUY';
    if (isPistol) {
      buyType = 'PISTOL';
    } else if (loadoutValue < 9_500) {
      buyType = 'ECO';
    } else if (loadoutValue < 15_500) {
      buyType = 'FORCE';
    } else if (loadoutValue < 19_500) {
      buyType = 'HALF BUY';
    } else {
      buyType = 'FULL BUY';
    }

    const lossStreak = this.lossStreaks[key];
    const nextLossBonus = lossStreak >= 2 ? 2900 : lossStreak === 1 ? 2400 : 1900;

    return {
      totalCredits,
      loadoutValue,
      buyType,
      lossStreak,
      nextLossBonus,
    };
  }
}

export class RoomManager {
  private rooms = new Map<string, MatchStateStore>();

  getOrCreateRoom(roomId = 'default'): MatchStateStore {
    const cleanId = roomId.trim() || 'default';
    let room = this.rooms.get(cleanId);
    if (!room) {
      room = new MatchStateStore(cleanId);
      this.rooms.set(cleanId, room);
    }
    return room;
  }

  listRoomIds(): string[] {
    return Array.from(this.rooms.keys());
  }

  entries(): IterableIterator<[string, MatchStateStore]> {
    return this.rooms.entries();
  }
}
