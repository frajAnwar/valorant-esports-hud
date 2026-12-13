export type ClientRole = 'observer' | 'player';

export type WsClientType = 'observer' | 'player' | 'hud' | 'admin';

export type TeamKey = 'teamA' | 'teamB';

export type TeamSide = 'attack' | 'defense';

export type RoundPhase = 'waiting' | 'shopping' | 'combat' | 'end' | 'game_end';

export type ShieldTier = 'none' | 'light' | 'heavy' | 'regen' | 'unknown';

export type SeriesFormat = 'BO1' | 'BO3' | 'BO5';

export type BroadcastScene = 'live' | 'ult_history' | 'match_summary';

export type BuyType =
  | 'PISTOL'
  | 'ECO'
  | 'FORCE'
  | 'HALF BUY'
  | 'FULL BUY'
  | 'BONUS';

export interface TeamEconomySummary {
  totalCredits: number;
  loadoutValue: number;
  buyType: BuyType;
  lossStreak: number;
  nextLossBonus: number;
}

export interface ClutchState {
  active: boolean;
  playerId: string;
  playerName: string;
  team: TeamKey;
  agent: string;
  opponentsAlive: number;
  is1v1: boolean;
  hp: number | null;
  weapon: string;
}

export interface SponsorSlotConfig {
  label: string;
  logoUrl: string | null;
  enabled: boolean;
}

export interface MvpSpotlight {
  playerId: string;
  playerName: string;
  teamKey: TeamKey;
  teamName: string;
  agent: string;
  kills: number;
  deaths: number;
  assists: number;
  headline: string;
  expiresAt: number | null;
}

export interface MapResultEntry {
  map: string;
  pickType: 'pick' | 'decider';
  pickedByTricode?: string;
  winnerKey: TeamKey | null;
  scoreA: number;
  scoreB: number;
  status: 'completed' | 'live' | 'upcoming';
}

export interface RoundHistoryEntry {
  roundNumber: number;
  winner: TeamKey;
  reason: 'elimination' | 'detonation' | 'defuse' | 'time';
}

export interface UltHistorySample {
  timestamp: number;
  label: string;
  roundNumber: number;
  values: Record<string, number>;
}

export interface BroadcastConfig {
  activeScene: BroadcastScene;
  tournamentName: string;
  eventStage: string;
  useNativeTimerGap: boolean;
  topBarOnlyMode: boolean;
  techPauseActive: boolean;
  matchPointTeam: TeamKey | null;
  showScoreboardModal: boolean;
  showObservedHud: boolean;
  showSponsors: boolean;
  sponsors: {
    left: SponsorSlotConfig;
    right: SponsorSlotConfig;
    bottom: SponsorSlotConfig[];
  };
  mvpSpotlight: MvpSpotlight | null;
  mapResults: MapResultEntry[];
}

export interface AbilitySlot {
  available: boolean;
  charges?: number;
  maxCharges?: number;
}

export interface PlayerAbilities {
  c: AbilitySlot;
  q: AbilitySlot;
  e: AbilitySlot;
  x: AbilitySlot;
}

export interface PlayerState {
  playerId: string;
  name: string;
  tag?: string;
  agent: string;
  team: TeamKey;
  slot: number;
  alive: boolean;
  /** Exact HP (0-100) from Player Companion, or 0 when eliminated, or null when alive without Companion */
  hp: number | null;
  maxHp: number;
  /** Exact shield value from Player Companion, or null when only Observer shieldTier is known */
  shield: number | null;
  shieldTier: ShieldTier;
  weapon: string;
  weaponSource: 'observer' | 'companion';
  hasSpike: boolean;
  abilities: PlayerAbilities | null;
  ultPoints: number;
  ultMax: number;
  ultReady: boolean;
  credits: number;
  kills: number;
  deaths: number;
  assists: number;
  hasCompanion: boolean;
  companionLastSeenAt: number | null;
  isObserved: boolean;
}

export interface TeamState {
  key: TeamKey;
  name: string;
  tricode: string;
  logoUrl: string | null;
  crestPreset?: string | null;
  coach?: string;
  color: string;
  side: TeamSide;
  roundsWon: number;
  seriesScore: number;
  timeoutsRemaining: number;
  maxTimeouts: number;
  isTimeoutActive: boolean;
}

export interface KillFeedEntry {
  id: string;
  timestamp: number;
  attackerName: string;
  attackerTeam: TeamKey | null;
  attackerAgent?: string;
  victimName: string;
  victimTeam: TeamKey | null;
  victimAgent?: string;
  weapon: string;
  headshot: boolean;
  assists: string[];
}

export interface SpikeState {
  planted: boolean;
  plantedAt: number | null;
  detonateDurationMs: number;
  timeRemainingMs: number | null;
  carrierPlayerId: string | null;
  defused: boolean;
  detonated: boolean;
}

export interface EventBanner {
  type:
    | 'spike_planted'
    | 'round_win'
    | 'timeout'
    | 'match_point'
    | 'tech_pause'
    | 'flawless'
    | 'clutch'
    | 'thrifty'
    | 'ace'
    | 'team_ace';
  title: string;
  subtitle?: string;
  team?: TeamKey;
  expiresAt: number;
}

export interface ConnectedClientsSummary {
  observerConnected: boolean;
  observerLastSeenAt: number | null;
  companionPlayerIds: string[];
  hudClientCount: number;
}

export interface MatchState {
  roomId: string;
  updatedAt: number;
  map: string;
  gameMode: string;
  seriesFormat: SeriesFormat;
  roundNumber: number;
  roundPhase: RoundPhase;
  phaseStartedAt: number;
  roundTimeRemainingMs: number | null;
  spike: SpikeState;
  teams: {
    teamA: TeamState;
    teamB: TeamState;
  };
  players: PlayerState[];
  observingPlayerId: string | null;
  killFeed: KillFeedEntry[];
  connectedClients: ConnectedClientsSummary;
  eventBanner: EventBanner | null;
  broadcast: BroadcastConfig;
  roundHistory: RoundHistoryEntry[];
  ultHistory: UltHistorySample[];
  economy: {
    teamA: TeamEconomySummary;
    teamB: TeamEconomySummary;
  };
  clutch: ClutchState | null;
}

export interface OverwolfRawEvent {
  roomId: string;
  role: ClientRole;
  playerId?: string;
  gameId: number;
  timestamp: number;
  kind: 'info_update' | 'game_event';
  feature: string;
  category?: string;
  key: string;
  value: unknown;
}

export interface TeamOverride {
  name?: string;
  tricode?: string;
  logoUrl?: string | null;
  crestPreset?: string | null;
  coach?: string;
  color?: string;
  side?: TeamSide;
  roundsWon?: number;
  seriesScore?: number;
  timeoutsRemaining?: number;
  isTimeoutActive?: boolean;
}

export interface AdminOverridePayload {
  roomId?: string;
  map?: string;
  seriesFormat?: SeriesFormat;
  roundNumber?: number;
  roundPhase?: RoundPhase;
  teamA?: TeamOverride;
  teamB?: TeamOverride;
  swapSides?: boolean;
  resetMatch?: boolean;
  triggerTimeout?: TeamKey | null;
  triggerTechPause?: boolean;
  triggerMatchPoint?: TeamKey | null;
  broadcast?: Partial<BroadcastConfig>;
  triggerMvp?: {
    playerId?: string;
    headline?: string;
    durationMs?: number | null;
  } | null;
  mapResults?: MapResultEntry[];
  roundHistory?: RoundHistoryEntry[];
  ultHistory?: UltHistorySample[];
}

export type WsClientMessage =
  | {
      type: 'register';
      roomId: string;
      clientType: WsClientType;
      playerId?: string;
    }
  | {
      type: 'gep_event';
      event: OverwolfRawEvent;
    }
  | {
      type: 'gep_batch';
      events: OverwolfRawEvent[];
    }
  | {
      type: 'admin_override';
      payload: AdminOverridePayload;
    }
  | {
      type: 'ping';
      timestamp: number;
    };

export type WsServerMessage =
  | {
      type: 'registered';
      roomId: string;
      clientType: WsClientType;
      playerId?: string;
    }
  | {
      type: 'state_snapshot';
      state: MatchState;
    }
  | {
      type: 'ack';
      receivedAt: number;
    }
  | {
      type: 'error';
      message: string;
    }
  | {
      type: 'pong';
      timestamp: number;
    };
