import fs from 'node:fs';
import path from 'node:path';

export interface RoiRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PlayerRoiConfig {
  slot: number;
  team: 'teamA' | 'teamB';
  name: string;
  agent: string;
  hpBar: RoiRect;
  shieldBar: RoiRect;
  observedBorder: RoiRect;
  ultReady: RoiRect;
  abilities: {
    c: RoiRect;
    q: RoiRect;
    e: RoiRect;
  };
}

export interface VisionCalibration {
  width: number;
  height: number;
  scorebarAnchor: RoiRect;
  spikeBox: RoiRect;
  players: PlayerRoiConfig[];
}

function buildPlayerRois(): PlayerRoiConfig[] {
  const defaultTeamANames = ['Player1', 'Player2', 'Player3', 'Player4', 'Player5'];
  const defaultTeamAAgents = ['Jett', 'Cypher', 'Sova', 'Omen', 'KAY/O'];
  const defaultTeamBNames = ['Player6', 'Player7', 'Player8', 'Player9', 'Player10'];
  const defaultTeamBAgents = ['Raze', 'Astra', 'Killjoy', 'Breach', 'Fade'];

  const players: PlayerRoiConfig[] = [];

  // Standard 1920x1080 VALORANT Observer Left & Right Sidebar vertical spacing
  const startY = 590;
  const rowStep = 94;

  for (let i = 0; i < 5; i += 1) {
    const y = startY + i * rowStep;
    players.push({
      slot: i,
      team: 'teamA',
      name: defaultTeamANames[i],
      agent: defaultTeamAAgents[i],
      hpBar: { x: 86, y: y + 26, w: 184, h: 6 },
      shieldBar: { x: 280, y: y + 48, w: 32, h: 6 },
      observedBorder: { x: 16, y: y + 2, w: 6, h: 74 },
      ultReady: { x: 186, y: y + 8, w: 46, h: 12 },
      abilities: {
        c: { x: 196, y: y + 50, w: 14, h: 14 },
        q: { x: 218, y: y + 50, w: 14, h: 14 },
        e: { x: 240, y: y + 50, w: 14, h: 14 },
      },
    });
  }

  for (let i = 0; i < 5; i += 1) {
    const y = startY + i * rowStep;
    players.push({
      slot: i + 5,
      team: 'teamB',
      name: defaultTeamBNames[i],
      agent: defaultTeamBAgents[i],
      hpBar: { x: 1650, y: y + 26, w: 184, h: 6 },
      shieldBar: { x: 1608, y: y + 48, w: 32, h: 6 },
      observedBorder: { x: 1898, y: y + 2, w: 6, h: 74 },
      ultReady: { x: 1688, y: y + 8, w: 46, h: 12 },
      abilities: {
        c: { x: 1666, y: y + 50, w: 14, h: 14 },
        q: { x: 1688, y: y + 50, w: 14, h: 14 },
        e: { x: 1710, y: y + 50, w: 14, h: 14 },
      },
    });
  }

  return players;
}

export function createDefaultCalibration(): VisionCalibration {
  return {
    width: 1920,
    height: 1080,
    scorebarAnchor: { x: 880, y: 12, w: 160, h: 18 },
    spikeBox: { x: 936, y: 12, w: 48, h: 40 },
    players: buildPlayerRois(),
  };
}

export function loadCalibration(filePath = path.resolve('calibration.json')): VisionCalibration {
  if (!fs.existsSync(filePath)) {
    return createDefaultCalibration();
  }
  try {
    const raw = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(raw) as VisionCalibration;
  } catch {
    return createDefaultCalibration();
  }
}

export function saveCalibration(
  cal: VisionCalibration,
  filePath = path.resolve('calibration.json')
): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(cal, null, 2), 'utf-8');
}
