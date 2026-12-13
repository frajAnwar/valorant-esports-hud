import { EventEmitter } from 'node:events';
import { app } from 'electron';
import '@overwolf/ow-electron-packages-types';
import {
  VALORANT_GAME_ID,
  VALORANT_REQUIRED_FEATURES,
  type ClientRole,
  type OverwolfRawEvent,
} from '@val-hud/shared';

export interface GepStatusState {
  packageReady: boolean;
  packageVersion: string | null;
  valorantDetected: boolean;
  featuresRegistered: boolean;
  elevatedWarning: boolean;
  lastError: string | null;
}

export class GepService extends EventEmitter {
  private status: GepStatusState = {
    packageReady: false,
    packageVersion: null,
    valorantDetected: false,
    featuresRegistered: false,
    elevatedWarning: false,
    lastError: null,
  };

  private role: ClientRole = 'observer';
  private roomId = 'default';
  private playerId = '';
  private initialized = false;

  getStatus(): GepStatusState {
    return { ...this.status };
  }

  setStreamContext(ctx: {
    role: ClientRole;
    roomId: string;
    playerId: string;
  }): void {
    this.role = ctx.role;
    this.roomId = ctx.roomId || 'default';
    this.playerId = ctx.playerId;
  }

  init(): void {
    if (this.initialized) return;
    this.initialized = true;

    const pkgManager = app.overwolf?.packages;
    if (!pkgManager) {
      this.status.lastError =
        'app.overwolf.packages unavailable (launch with ow-electron, not standard electron)';
      this.emitStatus();
      return;
    }

    pkgManager.on('ready', (_event, packageName, version) => {
      if (packageName === 'gep') {
        this.status.packageReady = true;
        this.status.packageVersion = version;
        this.status.lastError = null;
        this.emit('log', `GEP package v${version} ready`);
        this.attachGepListeners();
        this.emitStatus();
      }
    });

    pkgManager.on('failed-to-initialize', (_event, packageName) => {
      if (packageName === 'gep') {
        this.status.lastError =
          'GEP package failed to initialize (check Overwolf dev credentials / whitelisting)';
        this.emit('log', this.status.lastError);
        this.emitStatus();
      }
    });

    // If gep was already loaded before init()
    if (pkgManager.gep) {
      this.status.packageReady = true;
      this.attachGepListeners();
      this.emitStatus();
    }
  }

  private attachGepListeners(): void {
    const gep = app.overwolf.packages.gep;
    if (!gep) return;

    gep.on('game-detected', (event, gameId, name) => {
      const isValorant =
        gameId === VALORANT_GAME_ID ||
        Math.floor(gameId / 10) === VALORANT_GAME_ID;

      if (!isValorant) return;

      this.emit('log', `Detected ${name} (gameId=${gameId})`);
      event.enable();
      this.status.valorantDetected = true;
      this.status.elevatedWarning = false;
      this.emitStatus();
      void this.registerRequiredFeaturesWithRetry(gameId);
    });

    gep.on('game-exit', (_event, gameId, gameName) => {
      const isValorant =
        gameId === VALORANT_GAME_ID ||
        Math.floor(gameId / 10) === VALORANT_GAME_ID;
      if (!isValorant) return;

      this.status.valorantDetected = false;
      this.status.featuresRegistered = false;
      this.emit('log', `${gameName} exited`);
      this.emitStatus();
    });

    gep.on('elevated-privileges-required', (_event, gameId, name) => {
      this.status.elevatedWarning = true;
      this.status.lastError = `${name} (${gameId}) is running as Administrator — restart ValHudClient as Administrator.`;
      this.emit('log', this.status.lastError);
      this.emitStatus();
    });

    gep.on('error', (_event, gameId, error) => {
      this.status.lastError = `GEP error (${gameId}): ${error}`;
      this.emit('log', this.status.lastError);
      this.emitStatus();
    });

    gep.on('new-info-update', (_event, _gameId, data) => {
      const normalized: OverwolfRawEvent = {
        roomId: this.roomId,
        role: this.role,
        playerId: this.role === 'player' ? this.playerId.trim() : undefined,
        gameId: VALORANT_GAME_ID,
        timestamp: Date.now(),
        kind: 'info_update',
        feature: data.feature,
        category: data.category,
        key: data.key,
        value: data.value,
      };
      this.emit('normalized-event', normalized);
    });

    gep.on('new-game-event', (_event, _gameId, data) => {
      const normalized: OverwolfRawEvent = {
        roomId: this.roomId,
        role: this.role,
        playerId: this.role === 'player' ? this.playerId.trim() : undefined,
        gameId: VALORANT_GAME_ID,
        timestamp: Date.now(),
        kind: 'game_event',
        feature: data.feature,
        key: data.key,
        value: data.value,
      };
      this.emit('normalized-event', normalized);
    });
  }

  private async registerRequiredFeaturesWithRetry(
    gameId: number,
    attempt = 1
  ): Promise<void> {
    const gep = app.overwolf.packages.gep;
    if (!gep) return;

    try {
      await gep.setRequiredFeatures(gameId, [...VALORANT_REQUIRED_FEATURES]);
      this.status.featuresRegistered = true;
      this.status.lastError = null;
      this.emit(
        'log',
        `Registered VALORANT features: ${VALORANT_REQUIRED_FEATURES.join(', ')}`
      );
      this.emitStatus();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (attempt < 4) {
        this.emit(
          'log',
          `setRequiredFeatures attempt ${attempt} failed (${message}); retrying...`
        );
        setTimeout(() => {
          void this.registerRequiredFeaturesWithRetry(gameId, attempt + 1);
        }, 2000 * attempt);
      } else {
        this.status.lastError = `Failed to register GEP features: ${message}`;
        this.emit('log', this.status.lastError);
        this.emitStatus();
      }
    }
  }

  private emitStatus(): void {
    this.emit('status', this.getStatus());
  }
}
