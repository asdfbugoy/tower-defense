import { loadTheme } from './theme';
import type {
  AbilityKey,
  EnemyDef,
  EnemyType,
  EvolvedType,
  GameMode,
  MutantIntel,
  MutantKind,
  TowerDef,
  TowerKind,
  TowerLevelStats,
  TowerType,
} from './types';

// ---- board geometry --------------------------------------------------------

export const GAME_W = 1280;
export const GAME_H = 720;

export const TILE = 56;
export const COLS = 16;
export const ROWS = 12;
export const BOARD_X = 16;
export const BOARD_Y = 24;

/** x coordinate where the right-hand HUD panel begins (Game ignores clicks past it) */
export const PANEL_X = 916;

export const MAX_LIVES = 20;
export const START_GOLD = 120;
export const SELL_RATIO = 0.7;
/** seconds between waves (auto-start countdown) */
export const INTERMISSION = 10;

/** Enemy path as grid coordinates; first/last points are off-board. */
export const WAYPOINT_TILES: ReadonlyArray<readonly [number, number]> = [
  [-1, 2],
  [12, 2],
  [12, 5],
  [3, 5],
  [3, 9],
  [16, 9],
];

export function tileCenter(c: number, r: number): { x: number; y: number } {
  return { x: BOARD_X + c * TILE + TILE / 2, y: BOARD_Y + r * TILE + TILE / 2 };
}

/** Pixel waypoints along the enemy path. */
export function pathPoints(): Array<{ x: number; y: number }> {
  return WAYPOINT_TILES.map(([c, r]) => tileCenter(c, r));
}

/** Set of "c,r" keys covered by the path (towers may not be placed there). */
export function computePathTiles(): Set<string> {
  const tiles = new Set<string>();
  const wp = WAYPOINT_TILES;
  for (let i = 0; i < wp.length - 1; i++) {
    const [c0, r0] = wp[i];
    const [c1, r1] = wp[i + 1];
    const dc = Math.sign(c1 - c0);
    const dr = Math.sign(r1 - r0);
    let c = c0;
    let r = r0;
    // walk the segment, marking in-bounds tiles
    for (;;) {
      if (c >= 0 && c < COLS && r >= 0 && r < ROWS) tiles.add(`${c},${r}`);
      if (c === c1 && r === r1) break;
      c += dc;
      r += dr;
    }
  }
  return tiles;
}

// ---- towers ----------------------------------------------------------------

export const TOWERS: Record<TowerType, TowerDef> = {
  arrow: {
    key: 'arrow',
    name: 'Archer',
    desc: 'Fast single-target shots. Cheap and reliable.',
    color: 0x8d6e63,
    canHitFlying: true,
    projectileSpeed: 480,
    levels: [
      { damage: 12, range: 135, rate: 0.7, cost: 50 },
      { damage: 20, range: 150, rate: 0.6, cost: 45 },
      { damage: 34, range: 168, rate: 0.5, cost: 80 },
    ],
  },
  cannon: {
    key: 'cannon',
    name: 'Cannon',
    desc: 'Splash damage in a radius. Cannot hit flying enemies.',
    color: 0x546e7a,
    canHitFlying: false,
    projectileSpeed: 320,
    levels: [
      { damage: 26, range: 120, rate: 1.6, splash: 60, cost: 90 },
      { damage: 44, range: 132, rate: 1.45, splash: 68, cost: 80 },
      { damage: 72, range: 146, rate: 1.3, splash: 78, cost: 140 },
    ],
  },
  frost: {
    key: 'frost',
    name: 'Frost',
    desc: 'Chills enemies, slowing their movement.',
    color: 0x4fc3f7,
    canHitFlying: true,
    projectileSpeed: 400,
    levels: [
      { damage: 5, range: 110, rate: 1.0, slow: 0.45, slowDur: 1.6, cost: 70 },
      { damage: 8, range: 125, rate: 0.9, slow: 0.55, slowDur: 2.0, cost: 60 },
      { damage: 12, range: 140, rate: 0.8, slow: 0.65, slowDur: 2.4, cost: 100 },
    ],
  },
  sniper: {
    key: 'sniper',
    name: 'Sniper',
    desc: 'Extreme range, devastating single shots.',
    color: 0x78909c,
    canHitFlying: true,
    projectileSpeed: 0, // hitscan
    levels: [
      { damage: 75, range: 300, rate: 2.4, cost: 120 },
      { damage: 130, range: 340, rate: 2.2, cost: 100 },
      { damage: 220, range: 390, rate: 2.0, cost: 170 },
    ],
  },
};

export const TOWER_ORDER: TowerType[] = ['arrow', 'cannon', 'frost', 'sniper'];

export function towerStats(type: TowerType, level: number) {
  return TOWERS[type].levels[level - 1];
}

// ---- tower fusion (evolved fourth forms) -------------------------------------

/** Gold charged per fusion, by base tower type. A real late-game sink: it
 *  costs more than the upgrade track of either half, on top of the two
 *  maxed towers it consumes. */
export const FUSION_COST: Record<TowerType, number> = {
  arrow: 220,
  cannon: 320,
  frost: 280,
  sniper: 380,
};

export interface EvolvedDef {
  key: EvolvedType;
  /** the base tower type this evolved form comes from */
  base: TowerType;
  name: string;
  desc: string;
  /** one-line behavior note (bestiary + selected panel) */
  special: string;
  color: number;
  canHitFlying: boolean;
  projectileSpeed: number;
  /** the single level-4 stat block (no further upgrades) */
  stats: TowerLevelStats;
  /** storm: enemies one arrow can pierce */
  pierce?: number;
  /** demolisher: bomblets scattered by each cluster shell */
  bomblets?: number;
  /** glacial: freeze-pulse period (s) and full-freeze duration (s) */
  pulseEvery?: number;
  pulseDur?: number;
}

export const EVOLVED_ORDER: EvolvedType[] = ['storm', 'demolisher', 'glacial', 'railgun'];

export const EVOLVED: Record<EvolvedType, EvolvedDef> = {
  storm: {
    key: 'storm',
    base: 'arrow',
    name: 'Storm Bow',
    desc: 'Evolved archery: storm arrows pierce the whole line.',
    special: 'Arrows pierce through up to 3 enemies',
    color: 0x4dd0e1,
    canHitFlying: true,
    projectileSpeed: 560,
    stats: { damage: 46, range: 185, rate: 0.45, cost: 0 },
    pierce: 3,
  },
  demolisher: {
    key: 'demolisher',
    base: 'cannon',
    name: 'Demolisher',
    desc: 'Evolved artillery: cluster shells blanket the field.',
    special: 'Cluster shells: big blast + 4 bomblets',
    color: 0xff8a65,
    canHitFlying: false,
    projectileSpeed: 340,
    stats: { damage: 110, range: 160, rate: 1.15, splash: 92, cost: 0 },
    bomblets: 4,
  },
  glacial: {
    key: 'glacial',
    base: 'frost',
    name: 'Glacial Prison',
    desc: 'Evolved frost: a prison of ice that seizes everything.',
    special: 'Every 6s: full freeze in range for 1.2s',
    color: 0x40c4ff,
    canHitFlying: true,
    projectileSpeed: 420,
    stats: { damage: 18, range: 155, rate: 0.85, slow: 0.7, slowDur: 2.6, cost: 0 },
    pulseEvery: 6,
    pulseDur: 1.2,
  },
  railgun: {
    key: 'railgun',
    base: 'sniper',
    name: 'Railgun',
    desc: 'Evolved sniping: a beam that erases the whole line.',
    special: 'Piercing beam hits everything along its line',
    color: 0xb388ff,
    canHitFlying: true,
    projectileSpeed: 0, // hitscan
    stats: { damage: 300, range: 460, rate: 1.9, cost: 0 },
  },
};

/** base tower type -> its evolved form */
export const EVOLVED_FOR: Record<TowerType, EvolvedType> = {
  arrow: 'storm',
  cannon: 'demolisher',
  frost: 'glacial',
  sniper: 'railgun',
};

export function isEvolved(kind: TowerKind): kind is EvolvedType {
  return kind !== 'arrow' && kind !== 'cannon' && kind !== 'frost' && kind !== 'sniper';
}

/** TowerDef-shaped view of any tower kind (evolved forms are one-level defs),
 *  so all level/stats plumbing works unchanged for both families. */
export interface TowerLikeDef {
  name: string;
  desc: string;
  color: number;
  canHitFlying: boolean;
  projectileSpeed: number;
  levels: TowerLevelStats[];
}

export function kindDef(kind: TowerKind): TowerLikeDef {
  if (!isEvolved(kind)) return TOWERS[kind];
  const e = EVOLVED[kind];
  return {
    name: e.name,
    desc: e.desc,
    color: e.color,
    canHitFlying: e.canHitFlying,
    projectileSpeed: e.projectileSpeed,
    levels: [e.stats],
  };
}

// ---- active abilities ---------------------------------------------------------

export interface AbilityDef {
  key: AbilityKey;
  name: string;
  /** gold cost per use (early use is naturally gated by scarcity) */
  cost: number;
  /** per-ability cooldown in seconds, against spam */
  cooldown: number;
}

export const ABILITIES: Record<AbilityKey, AbilityDef> = {
  meteor: { key: 'meteor', name: 'Meteor', cost: 70, cooldown: 20 },
  glacial: { key: 'glacial', name: 'Glacial Call', cost: 55, cooldown: 30 },
  overcharge: { key: 'overcharge', name: 'Overcharge', cost: 80, cooldown: 40 },
};

export const ABILITY_ORDER: AbilityKey[] = ['meteor', 'glacial', 'overcharge'];

/** Meteor impact: wave-scaled area damage so it stays relevant as HP scales. */
export const METEOR_RADIUS = 110;
export function meteorDamage(wave: number): number {
  return 80 + Math.max(1, wave) * 8;
}

/** Glacial Call: global slow fraction and duration. */
export const GLACIAL_SLOW = 0.8;
export const GLACIAL_DURATION = 4;

/** Overcharge: attack-speed multiplier and burst duration. */
export const OVERCHARGE_RATE_MUL = 2;
export const OVERCHARGE_DURATION = 6;

// ---- enemies ---------------------------------------------------------------

export const ENEMIES: Record<EnemyType, EnemyDef> = {
  normal: {
    key: 'normal',
    name: 'Grunt',
    desc: 'Baseline infantry — arrives in large numbers.',
    hp: 60,
    speed: 62,
    gold: 6,
    score: 10,
    livesCost: 1,
    armor: 0,
    scale: 1,
    texture: 'enemy-normal',
    radius: 14,
    color: 0x66bb6a,
  },
  fast: {
    key: 'fast',
    name: 'Sprite',
    desc: 'Light and quick — slips through before slow towers react.',
    hp: 38,
    speed: 115,
    gold: 7,
    score: 12,
    livesCost: 1,
    armor: 0,
    scale: 0.95,
    texture: 'enemy-fast',
    radius: 12,
    color: 0xffd54f,
  },
  tank: {
    key: 'tank',
    name: 'Juggernaut',
    desc: 'An armored wall that shrugs off weak hits.',
    hp: 240,
    speed: 40,
    gold: 16,
    score: 30,
    livesCost: 2,
    armor: 3,
    scale: 1.05,
    texture: 'enemy-tank',
    radius: 16,
    color: 0x90a4ae,
  },
  flying: {
    key: 'flying',
    name: 'Shrieker',
    desc: 'Ignores the path — and cannons cannot hit it.',
    hp: 78,
    speed: 85,
    gold: 10,
    score: 18,
    livesCost: 1,
    armor: 0,
    flying: true,
    scale: 1,
    texture: 'enemy-flying',
    radius: 14,
    color: 0xba68c8,
  },
  boss: {
    key: 'boss',
    name: 'Warlord',
    desc: 'A walking fortress — letting it through is catastrophic.',
    hp: 1750,
    speed: 33,
    gold: 120,
    score: 250,
    livesCost: 5,
    armor: 4,
    scale: 1,
    texture: 'enemy-boss',
    radius: 26,
    color: 0xe53935,
  },
};

export const ENEMY_ORDER: EnemyType[] = ['normal', 'fast', 'tank', 'flying', 'boss'];

/** Cat-theme display names/notes for the enemies. Presentation only: every
 *  stat value in ENEMIES stays untouched, and the classic names/notes are
 *  what the classic theme shows. */
const ENEMY_CAT_DISPLAY: Record<EnemyType, { name: string; desc: string }> = {
  normal: {
    name: 'Kitten',
    desc: 'Baseline litter — arrives in large numbers, each after the same sunbeam.',
  },
  fast: {
    name: 'Zoomie',
    desc: 'Runs on 3 a.m. zoomies — slips through before slow towers react.',
  },
  tank: {
    name: 'Chonker',
    desc: 'A wall of fluff that shrugs off weak hits and knocks over tables.',
  },
  flying: {
    name: 'Batcat',
    desc: 'Ignores the path — and cannons cannot hit it. Always lands on its feet.',
  },
  boss: {
    name: 'Lord Fluffington',
    desc: 'Calico royalty in a ruff collar — letting it through is catastrophic.',
  },
};

/** Theme-aware enemy display name and note (bestiary). Stats always come
 *  from ENEMIES; only the name and note switch with the active theme. */
export function enemyDisplay(type: EnemyType): { name: string; desc: string } {
  return loadTheme() === 'cat'
    ? ENEMY_CAT_DISPLAY[type]
    : { name: ENEMIES[type].name, desc: ENEMIES[type].desc };
}

/** Enemy hp multiplier for a given wave number (1-based). */
export function hpScale(wave: number): number {
  return 1 + (wave - 1) * 0.16 + Math.max(0, wave - 10) * 0.12;
}

/** Endless-only enemy speed multiplier; grows unbounded with the wave number.
 *  Campaign waves stay at 1x so the curated balance is untouched. */
export function speedScale(wave: number): number {
  return 1 + Math.max(0, wave - 10) * 0.012;
}

/** Endless-only score awarded for clearing a wave. */
export function endlessWaveScore(wave: number): number {
  return 25 + wave * 5;
}

/** Gold bonus for clearing a wave. */
export function waveBonus(wave: number): number {
  return 20 + wave * 2;
}

// ---- stacked waves ----------------------------------------------------------

/** Gold/score bonus each additional parallel wave grants, as a fraction.
 *  Stacking is risk-reward: the bonus is tempting, but every extra wave adds
 *  full enemy pressure on top of the one already on the field. */
export const STACK_BONUS_PER_WAVE = 0.25;
/** Diminished per-wave bonus beyond the full-rate stack depth. */
export const STACK_BONUS_DIMINISHED_PER_WAVE = 0.03;
/** Stack depth at which the bonus starts diminishing. */
export const STACK_BONUS_FULL_RATE_DEPTH = 20;

/** Gold/score multiplier for `depth` waves stacked in parallel (depth 1 = none).
 *  Full +25%/wave up to depth 20, then diminishes to +3%/wave so deep
 *  stacks still pay meaningfully without exploding the economy. */
export function stackBonusMul(depth: number): number {
  const fullDepth = Math.min(Math.max(0, depth - 1), STACK_BONUS_FULL_RATE_DEPTH - 1);
  const dimDepth = Math.max(0, depth - STACK_BONUS_FULL_RATE_DEPTH);
  return 1 + fullDepth * STACK_BONUS_PER_WAVE + dimDepth * STACK_BONUS_DIMINISHED_PER_WAVE;
}

// ---- mutant invaders ---------------------------------------------------------

export interface MutantDef {
  kind: MutantKind;
  name: string;
  desc: string;
  /** sprite tint applied to every mutant of this kind */
  tint: number;
  hpMul: number;
  speedMul: number;
  /** flat armor added on top of the base enemy's armor */
  armorAdd: number;
  /** splitter: fraction of the dead splitter's max hp per child */
  splitHpFrac: number;
  /** splitter: scale factor of the children */
  splitScale: number;
}

export const MUTANT_ORDER: MutantKind[] = ['swift', 'bulwark', 'splitter'];

export const MUTANTS: Record<MutantKind, MutantDef> = {
  swift: {
    kind: 'swift',
    name: 'Swift',
    desc: 'Much faster, but fragile',
    tint: 0xe040fb,
    hpMul: 0.7,
    speedMul: 1.45,
    armorAdd: 0,
    splitHpFrac: 0,
    splitScale: 1,
  },
  bulwark: {
    kind: 'bulwark',
    name: 'Bulwark',
    desc: 'Slow, heavily armored',
    tint: 0xffab00,
    hpMul: 1,
    speedMul: 0.72,
    armorAdd: 6,
    splitHpFrac: 0,
    splitScale: 1,
  },
  splitter: {
    kind: 'splitter',
    name: 'Splitter',
    desc: 'Splits into two weakened copies on death',
    tint: 0x00e5ff,
    hpMul: 0.75,
    speedMul: 1,
    armorAdd: 0,
    splitHpFrac: 0.3,
    splitScale: 0.6,
  },
};

/** Endless-mode chance that any given spawn of a wave is a mutant.
 *  Mutants start joining at wave 5; the share grows with the wave number
 *  (capped so late waves stay playable). */
export function mutantChance(wave: number): number {
  if (wave < 5) return 0;
  return Math.min(0.45, 0.06 + (wave - 5) * 0.02);
}

/** Deterministic 32-bit hash of two integers -> float in [0, 1).
 *  Mutations are pure functions of (wave, spawn index), so the next-wave intel
 *  readout always predicts the wave exactly. */
function hash01(a: number, b: number): number {
  let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Decide the mutation (if any) for the spawn at `index` of a wave.
 *  Campaign: only boss waves (those whose table row has bosses: 10, 15, 20)
 *  spawn mutants, and only the bosses themselves arrive mutated.
 *  Endless: every spawn rolls against `mutantChance` from wave 5 on. */
export function mutantForSpawn(
  wave: number,
  mode: GameMode,
  index: number,
  type: EnemyType,
): MutantKind | null {
  if (mode === 'campaign') {
    const entries = WAVES[wave - 1];
    if (!entries || !entries.some((e) => e.type === 'boss')) return null;
    if (type !== 'boss') return null;
    const i = Math.floor(hash01(wave * 31 + 7, index * 13 + 1) * MUTANT_ORDER.length);
    return MUTANT_ORDER[i];
  }
  const chance = mutantChance(wave);
  if (chance <= 0) return null;
  if (hash01(wave * 17 + 3, index * 29 + 5) >= chance) return null;
  const i = Math.floor(hash01(wave * 41 + 11, index * 37 + 7) * MUTANT_ORDER.length);
  return MUTANT_ORDER[i];
}

/** Stamp the pre-rolled mutation onto every spawn of a built queue.
 *  Called after the queue is time-sorted so indices (and therefore the intel
 *  readout) stay stable. */
function assignMutants(wave: number, mode: GameMode, queue: SpawnItem[]): void {
  queue.forEach((item, i) => {
    item.mutant = mutantForSpawn(wave, mode, i, item.type);
  });
}

/** Aggregate the mutants queued for a wave, for the pre-wave HUD intel. */
export function waveMutantIntel(wave: number, mode: GameMode): MutantIntel[] {
  if (mode === 'campaign' && (wave < 1 || wave > TOTAL_WAVES)) return [];
  const queue = buildWaveQueue(wave, mode);
  const counts = new Map<MutantKind, number>();
  for (const item of queue) {
    if (item.mutant) counts.set(item.mutant, (counts.get(item.mutant) ?? 0) + 1);
  }
  return MUTANT_ORDER.filter((k) => counts.has(k)).map((k) => ({
    kind: k,
    count: counts.get(k) as number,
  }));
}

// ---- waves -----------------------------------------------------------------

export interface WaveEntry {
  type: EnemyType;
  count: number;
  /** seconds between spawns of this entry */
  gap: number;
  /** seconds before this entry starts spawning */
  delay?: number;
}

export const WAVES: WaveEntry[][] = [
  [{ type: 'normal', count: 8, gap: 1.0 }],
  [{ type: 'normal', count: 12, gap: 0.85 }],
  [
    { type: 'normal', count: 10, gap: 0.8 },
    { type: 'fast', count: 6, gap: 0.6, delay: 6 },
  ],
  [
    { type: 'fast', count: 14, gap: 0.5 },
    { type: 'normal', count: 6, gap: 1.0, delay: 2 },
  ],
  [
    { type: 'tank', count: 3, gap: 2.2 },
    { type: 'normal', count: 10, gap: 0.8, delay: 1 },
  ],
  [
    { type: 'normal', count: 14, gap: 0.7 },
    { type: 'fast', count: 8, gap: 0.5, delay: 5 },
  ],
  [
    { type: 'flying', count: 8, gap: 1.1 },
    { type: 'normal', count: 8, gap: 0.9, delay: 3 },
  ],
  [
    { type: 'tank', count: 5, gap: 1.8 },
    { type: 'fast', count: 12, gap: 0.45, delay: 4 },
  ],
  [
    { type: 'flying', count: 10, gap: 0.9 },
    { type: 'tank', count: 4, gap: 2.0, delay: 2 },
  ],
  [
    // boss wave
    { type: 'boss', count: 1, gap: 1 },
    { type: 'normal', count: 12, gap: 0.7, delay: 4 },
    { type: 'fast', count: 8, gap: 0.5, delay: 14 },
  ],
  [
    { type: 'fast', count: 18, gap: 0.4 },
    { type: 'normal', count: 10, gap: 0.8, delay: 3 },
  ],
  [
    { type: 'tank', count: 6, gap: 1.6 },
    { type: 'flying', count: 8, gap: 0.9, delay: 4 },
  ],
  [
    { type: 'normal', count: 20, gap: 0.5 },
    { type: 'fast', count: 12, gap: 0.4, delay: 6 },
  ],
  [
    { type: 'tank', count: 7, gap: 1.5 },
    { type: 'flying', count: 10, gap: 0.8, delay: 3 },
    { type: 'fast', count: 10, gap: 0.45, delay: 8 },
  ],
  [
    // boss wave
    { type: 'boss', count: 1, gap: 1 },
    { type: 'tank', count: 4, gap: 2.0, delay: 5 },
    { type: 'fast', count: 14, gap: 0.4, delay: 8 },
  ],
  [
    { type: 'flying', count: 16, gap: 0.6 },
    { type: 'tank', count: 5, gap: 1.8, delay: 4 },
  ],
  [
    { type: 'fast', count: 24, gap: 0.3 },
    { type: 'normal', count: 14, gap: 0.6, delay: 4 },
  ],
  [
    { type: 'tank', count: 9, gap: 1.3 },
    { type: 'flying', count: 12, gap: 0.7, delay: 5 },
  ],
  [
    { type: 'normal', count: 24, gap: 0.4 },
    { type: 'fast', count: 18, gap: 0.3, delay: 5 },
    { type: 'tank', count: 5, gap: 1.6, delay: 8 },
  ],
  [
    // final boss wave
    { type: 'boss', count: 2, gap: 7 },
    { type: 'tank', count: 6, gap: 1.6, delay: 2 },
    { type: 'flying', count: 10, gap: 0.8, delay: 6 },
    { type: 'fast', count: 16, gap: 0.35, delay: 12 },
  ],
];

export const TOTAL_WAVES = WAVES.length;

export interface SpawnItem {
  t: number;
  type: EnemyType;
  /** pre-rolled mutation for this spawn (null = base enemy); set by the queue builders */
  mutant: MutantKind | null;
}

/** Build the timed spawn queue for a wave (1-based wave number). */
export function buildWaveQueue(wave: number, mode: GameMode = 'campaign'): SpawnItem[] {
  return mode === 'endless' ? buildEndlessWaveQueue(wave) : buildCampaignWaveQueue(wave);
}

/** Timed spawn queue for the fixed campaign table (1-based wave number). */
export function buildCampaignWaveQueue(wave: number): SpawnItem[] {
  const entries = WAVES[wave - 1];
  const queue: SpawnItem[] = [];
  for (const e of entries) {
    const delay = e.delay ?? 0;
    for (let i = 0; i < e.count; i++) {
      queue.push({ t: delay + i * e.gap, type: e.type, mutant: null });
    }
  }
  queue.sort((a, b) => a.t - b.t);
  assignMutants(wave, 'campaign', queue);
  return queue;
}

/** Procedurally generated endless wave: cycles the campaign table with
 *  unbounded count/growth scaling, and keeps boss pressure rising past the
 *  campaign's scripted boss waves. */
export function buildEndlessWaveQueue(wave: number): SpawnItem[] {
  const base = WAVES[(wave - 1) % TOTAL_WAVES];
  const over = Math.max(0, wave - TOTAL_WAVES);
  const countScale = 1 + over * 0.07;
  const gapScale = Math.max(0.55, 1 - over * 0.012);
  const queue: SpawnItem[] = [];
  for (const e of base) {
    const count = Math.max(1, Math.round(e.count * countScale));
    const gap = Math.max(0.22, e.gap * gapScale);
    const delay = e.delay ?? 0;
    for (let i = 0; i < count; i++) {
      queue.push({ t: delay + i * gap, type: e.type, mutant: null });
    }
  }
  // extra bosses every 5th wave past the campaign, thickening over time
  if (wave > TOTAL_WAVES && wave % 5 === 0) {
    const extra = 1 + Math.floor((wave - TOTAL_WAVES) / 20);
    for (let i = 0; i < extra; i++) {
      queue.push({ t: 2 + i * 6, type: 'boss', mutant: null });
    }
  }
  queue.sort((a, b) => a.t - b.t);
  assignMutants(wave, 'endless', queue);
  // introduction floor: from wave 5 on, every endless wave carries at least
  // one mutant, so the feature is never silent on its own introduction wave
  if (wave >= 5 && !queue.some((item) => item.mutant)) {
    const idx = Math.floor(hash01(wave * 13 + 1, 777) * queue.length);
    const kind = MUTANT_ORDER[Math.floor(hash01(wave * 29 + 5, 888) * MUTANT_ORDER.length)];
    queue[idx].mutant = kind;
  }
  return queue;
}