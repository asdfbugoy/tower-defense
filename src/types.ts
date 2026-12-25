export type TowerType = 'arrow' | 'cannon' | 'frost' | 'sniper';

/** Endgame tower fusion: the evolved fourth form of each base tower type.
 *  Two max-level towers of the same type fuse into one of these. */
export type EvolvedType = 'storm' | 'demolisher' | 'glacial' | 'railgun';

/** Any tower kind: a base buildable type or an evolved fusion form. */
export type TowerKind = TowerType | EvolvedType;

/** The three active abilities on the HUD ability bar. */
export type AbilityKey = 'meteor' | 'glacial' | 'overcharge';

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
  type: TowerKind;
  name: string;
  level: number;
  maxLevel: number;
  /** true for an evolved fusion form (single level-4 form, no upgrades) */
  evolved: boolean;
  damage: number;
  range: number;
  /** shots per second */
  rate: number;
  splash?: number;
  slow?: number;
  slowDur?: number;
  /** one-line behavior note for an evolved form */
  special?: string;
  kills: number;
  upgradeCost: number | null;
  /** true when this tower is a max-level base tower (fusion candidate) */
  canFuse: boolean;
  /** gold cost of fusing this tower with another maxed same-type tower */
  fuseCost: number | null;
  /** another maxed same-type tower exists on the board right now */
  hasFusePair: boolean;
  sellValue: number;
}

/** Persisted personal bests (localStorage). Wave/score are endless-mode
 *  records; stack depth and evolutions are earned in any mode. */
export interface Records {
  /** best wave reached in Endless */
  bestWave: number;
  /** best score in Endless (ties broken by wave) */
  bestScore: number;
  /** deepest wave stack achieved in a single run (any mode) */
  bestStack: number;
  /** most evolutions fused in a single run (any mode) */
  bestEvolutions: number;
  /** evolved forms discovered so far (persisted on first fusion, any run) */
  discovered: EvolvedType[];
}

/** Live state of one ability button. */
export interface AbilityHudState {
  cost: number;
  /** seconds of cooldown remaining (0 = off cooldown) */
  cooldownLeft: number;
  /** full cooldown duration, for the overlay ratio */
  cooldownTotal: number;
  /** true while the ability's effect window is active */
  active: boolean;
}

/** Fusion mode: a maxed source tower is waiting for its partner. */
export interface FusionHudState {
  /** base tower type both halves must be */
  type: TowerType;
  name: string;
  cost: number;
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
  /** persisted personal bests */
  records: Records;
  /** personal-best lines earned by the just-finished run (empty mid-run) */
  recordLines: string[];
  phase: Phase;
  /** true while the bestiary overlay is open (game keeps running) */
  bestiary: boolean;
  /** true while the in-game help ("How to Play") overlay is open */
  help: boolean;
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
  /** non-null while fusion mode is active (source tower chosen) */
  fusion: FusionHudState | null;
  /** live ability button states */
  abilities: Record<AbilityKey, AbilityHudState>;
  /** true while Meteor aiming mode is active */
  aiming: boolean;
}

export type HudCommand =
  | { cmd: 'selectType'; tower: TowerType }
  | { cmd: 'upgrade' }
  | { cmd: 'sell' }
  | { cmd: 'fuse' }
  | { cmd: 'ability'; ability: AbilityKey }
  | { cmd: 'deselect' }
  | { cmd: 'startWave' }
  | { cmd: 'toggleSpeed' }
  | { cmd: 'toggleMute' }
  | { cmd: 'toggleBestiary' }
  | { cmd: 'toggleHelp' }
  | { cmd: 'togglePause' }
  | { cmd: 'restart' }
  | { cmd: 'menu' };

export const HUD_STATE_EVENT = 'td:hud';
export const HUD_CMD_EVENT = 'td:cmd';
export const HUD_NEED_STATE_EVENT = 'td:need-state';