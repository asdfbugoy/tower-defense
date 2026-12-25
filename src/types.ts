export type TowerType = 'arrow' | 'cannon' | 'frost' | 'sniper';
export type EnemyType = 'normal' | 'fast' | 'tank' | 'flying' | 'boss';
export type Phase = 'build' | 'wave' | 'won' | 'lost';

/** Mutant Invaders: enemy mutation kinds. A mutant keeps its base enemy type
 *  but gains a mutation (tint + badge): Swift = faster/fragile,
 *  Bulwark = slower/heavy armor, Splitter = splits into two copies on death. */
export type MutantKind = 'swift' | 'bulwark' | 'splitter';

/** One line of the pre-wave mutant intel readout: how many of a kind a wave holds. */
export interface MutantIntel {
  kind: MutantKind;
  count: number;
}

/** Campaign = fixed 20-wave table with a win condition.
 *  Endless = procedurally generated waves with unbounded scaling, no win state. */
export type GameMode = 'campaign' | 'endless';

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
  /** one-line behavior note (shown in the bestiary) */
  desc: string;
  hp: number;
  speed: number;
  gold: number;
  /** score awarded for killing this enemy (endless mode) */
  score: number;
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
  mode: GameMode;
  /** score accumulated this run (meaningful in endless mode) */
  score: number;
  /** persisted endless best record, if one exists */
  best: { wave: number; score: number } | null;
  /** true when the just-finished endless run beat the persisted best */
  newBest: boolean;
  phase: Phase;
  /** true while the bestiary overlay is open (game keeps running) */
  bestiary: boolean;
  /** number of waves currently live on the field (stacked waves); 0 in build */
  activeWaves: number;
  /** gold/score bonus percent granted by the current stack depth (0 = none) */
  stackBonusPct: number;
  /** mutant kinds (with counts) queued for the upcoming wave; build-phase intel */
  nextMutants: MutantIntel[];
  /** seconds until auto-start of next wave; null = waiting for player */
  countdown: number | null;
  speed: number;
  muted: boolean;
  /** true while the game is paused (P key, pause button, or auto-pause) */
  paused: boolean;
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
  | { cmd: 'toggleBestiary' }
  | { cmd: 'togglePause' }
  | { cmd: 'restart' }
  | { cmd: 'menu' };

export const HUD_STATE_EVENT = 'td:hud';
export const HUD_CMD_EVENT = 'td:cmd';
export const HUD_NEED_STATE_EVENT = 'td:need-state';