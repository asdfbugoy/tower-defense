export type TowerType = 'arrow' | 'cannon' | 'frost' | 'sniper';
export type EnemyType = 'normal' | 'fast' | 'tank' | 'flying' | 'boss';
export type Phase = 'build' | 'wave' | 'won' | 'lost';

/** Stats for one tower level. `rate` is seconds between shots. `cost` is the
 *  price to reach this level (level 1 costs are the base build cost). */
export interface TowerLevelStats {
  damage: number;
  range: number;
  rate: number;
  /** cannon: explosion radius in px */
  splash?: number;
  /** frost: slow fraction (0..1) applied to enemy speed */
  slow?: number;
  /** frost: slow duration in seconds */
  slowDur?: number;
  cost: number;
}

export interface TowerDef {
  key: TowerType;
  name: string;
  desc: string;
  color: number;
  canHitFlying: boolean;
  projectileSpeed: number;
  levels: TowerLevelStats[];
}

export interface EnemyDef {
  key: EnemyType;
  name: string;
  hp: number;
  speed: number;
  gold: number;
  /** lives lost when this enemy leaks */
  livesCost: number;
  /** flat damage reduction per hit */
  armor: number;
  flying?: boolean;
  scale: number;
  texture: string;
  radius: number;
  color: number;
}

export interface SelectedTowerInfo {
  id: number;
  type: TowerType;
  name: string;
  level: number;
  maxLevel: number;
  damage: number;
  range: number;
  /** shots per second */
  rate: number;
  splash?: number;
  slow?: number;
  slowDur?: number;
  kills: number;
  upgradeCost: number | null;
  sellValue: number;
}

export interface HudState {
  gold: number;
  lives: number;
  maxLives: number;
  wave: number;
  totalWaves: number;
  phase: Phase;
  /** seconds until auto-start of next wave; null = waiting for player */
  countdown: number | null;
  speed: number;
  muted: boolean;
  placing: TowerType | null;
  selected: SelectedTowerInfo | null;
}

export type HudCommand =
  | { cmd: 'selectType'; tower: TowerType }
  | { cmd: 'upgrade' }
  | { cmd: 'sell' }
  | { cmd: 'deselect' }
  | { cmd: 'startWave' }
  | { cmd: 'toggleSpeed' }
  | { cmd: 'toggleMute' }
  | { cmd: 'restart' };

export const HUD_STATE_EVENT = 'td:hud';
export const HUD_CMD_EVENT = 'td:cmd';
export const HUD_NEED_STATE_EVENT = 'td:need-state';