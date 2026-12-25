import Phaser from 'phaser';
import { sfx } from '../audio';
import {
  BOARD_X,
  BOARD_Y,
  COLS,
  ENEMIES,
  GAME_H,
  GAME_W,
  INTERMISSION,
  MAX_LIVES,
  MUTANTS,
  PANEL_X,
  ROWS,
  START_GOLD,
  SELL_RATIO,
  TILE,
  TOTAL_WAVES,
  TOWERS,
  buildWaveQueue,
  computePathTiles,
  endlessWaveScore,
  hpScale,
  pathPoints,
  speedScale,
  stackBonusMul,
  towerStats,
  waveBonus,
  waveMutantIntel,
  type SpawnItem,
} from '../balance';
import { loadEndlessBest, recordEndlessRun, type EndlessBest } from '../records';
import { LAYOUT_EVENT, currentLayout, setLayoutMode } from '../layout';
import {
  HUD_CMD_EVENT,
  HUD_NEED_STATE_EVENT,
  HUD_STATE_EVENT,
  type EnemyType,
  type GameMode,
  type HudCommand,
  type HudState,
  type MutantIntel,
  type MutantKind,
  type Phase,
  type SelectedTowerInfo,
  type TowerType,
} from '../types';

interface Enemy {
  id: number;
  type: EnemyType;
  /** mutation kind, or null for a base enemy */
  mutant: MutantKind | null;
  /** splitter generation: 0 = spawned from the queue, 1 = split child (children never split) */
  gen: number;
  hp: number;
  maxHp: number;
  armor: number;
  speed: number;
  gold: number;
  score: number;
  livesCost: number;
  flying: boolean;
  radius: number;
  color: number;
  scale: number;
  x: number;
  y: number;
  wp: number;
  dist: number;
  slowUntil: number;
  slowPct: number;
  flashUntil: number;
  bob: number;
  sprite: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Image | null;
  /** floating badge marking the mutation (mutants only) */
  badge: Phaser.GameObjects.Image | null;
  /** colored glow ring under the sprite so the mutation tint reads on any base */
  aura: Phaser.GameObjects.Image | null;
  dead: boolean;
}

interface Tower {
  id: number;
  type: TowerType;
  level: number;
  col: number;
  row: number;
  x: number;
  y: number;
  base: Phaser.GameObjects.Image;
  turret: Phaser.GameObjects.Image;
  pips: Phaser.GameObjects.Image[];
  cooldown: number;
  invested: number;
  kills: number;
  angle: number;
}

interface Projectile {
  kind: TowerType;
  x: number;
  y: number;
  speed: number;
  damage: number;
  splash: number;
  slow: number;
  slowDur: number;
  targetId: number;
  lastTx: number;
  lastTy: number;
  source: Tower | null;
  sprite: Phaser.GameObjects.Image;
  dead: boolean;
}

/** One live wave in a (possibly stacked) wave run: its own spawn timeline.
 *  Stacking pushes additional tracks while a wave is still active. */
interface WaveTrack {
  wave: number;
  queue: SpawnItem[];
  /** seconds since this track started spawning */
  time: number;
}

const DEPTH = {
  board: 0,
  deco: 1,
  shadow: 5,
  tower: 15,
  enemy: 20,
  projectile: 25,
  fx: 30,
  bars: 40,
  overlay: 45,
  ghost: 46,
  text: 60,
  banner: 70,
} as const;

export class GameScene extends Phaser.Scene {
  private mode: GameMode = 'campaign';
  private gold = START_GOLD;
  private lives = MAX_LIVES;
  private wave = 0;
  private score = 0;
  private best: EndlessBest | null = null;
  private newBest = false;
  private phase: Phase = 'build';
  private autoCountdown: number | null = null;
  private speed = 1;
  private muted = false;
  /** pause state: game time is fully frozen while true (P key / pause button / auto-pause) */
  private paused = false;
  /** this.time.now when the current pause began; the raw clock keeps running
   *  while the clock is scaled to 0, so timers keyed to it are shifted back */
  private pauseAt = 0;

  private placing: TowerType | null = null;
  private selectedTower: Tower | null = null;
  /** bestiary overlay open state (B key); the game keeps running while open */
  private bestiaryOpen = false;

  private enemies: Enemy[] = [];
  private towers: Tower[] = [];
  private projectiles: Projectile[] = [];
  private towerGrid = new Map<string, Tower>();
  private pathTiles = computePathTiles();
  private points = pathPoints();

  private tracks: WaveTrack[] = [];
  private nextId = 1;
  private hudAccum = 0;
  private intelCache: { key: string; value: MutantIntel[] } | null = null;

  private barGfx!: Phaser.GameObjects.Graphics;
  private overlayGfx!: Phaser.GameObjects.Graphics;
  private backdropGfx!: Phaser.GameObjects.Graphics;
  private ghost!: Phaser.GameObjects.Image;
  private hoverC = -1;
  private hoverR = -1;
  private tmpWorld = new Phaser.Math.Vector2();

  constructor() {
    super('Game');
  }

  init(data: { mode?: GameMode } | undefined): void {
    this.mode = data?.mode === 'endless' ? 'endless' : 'campaign';
    setLayoutMode(this.mode);
  }

  // ---- lifecycle -----------------------------------------------------------

  create(): void {
    this.gold = START_GOLD;
    this.lives = MAX_LIVES;
    this.wave = 0;
    this.score = 0;
    this.newBest = false;
    this.best = this.mode === 'endless' ? loadEndlessBest() : null;
    this.phase = 'build';
    this.autoCountdown = null;
    this.speed = 1;
    this.placing = null;
    this.selectedTower = null;
    this.bestiaryOpen = false;
    this.paused = false;
    this.enemies = [];
    this.towers = [];
    this.projectiles = [];
    this.towerGrid.clear();
    this.tracks = [];
    this.intelCache = null;
    this.time.timeScale = 1;
    this.tweens.timeScale = 1;

    this.drawBoard();
    this.backdropGfx = this.add.graphics().setDepth(DEPTH.deco);

    this.barGfx = this.add.graphics().setDepth(DEPTH.bars);
    this.overlayGfx = this.add.graphics().setDepth(DEPTH.overlay);
    this.ghost = this.add
      .image(0, 0, 'turret-arrow')
      .setAlpha(0.55)
      .setDepth(DEPTH.ghost)
      .setVisible(false);

    this.input.on('pointerdown', this.onPointerDown, this);
    this.input.on('pointermove', this.onPointerMove, this);
    this.game.canvas.addEventListener('contextmenu', this.onContextMenu);

    const kb = this.input.keyboard;
    if (kb) {
      kb.on('keydown-ONE', () => this.setPlacing('arrow'));
      kb.on('keydown-TWO', () => this.setPlacing('cannon'));
      kb.on('keydown-THREE', () => this.setPlacing('frost'));
      kb.on('keydown-FOUR', () => this.setPlacing('sniper'));
      kb.on('keydown-ESC', () => {
        if (this.bestiaryOpen) this.toggleBestiary();
        else this.cancelAll();
      });
      kb.on('keydown-SPACE', () => this.startWave());
      kb.on('keydown-F', () => this.toggleSpeed());
      kb.on('keydown-M', () => this.toggleMute());
      kb.on('keydown-U', () => this.upgradeSelected());
      kb.on('keydown-S', () => this.sellSelected());
      kb.on('keydown-B', () => this.toggleBestiary());
      kb.on('keydown-P', () => this.togglePause());
    }

    this.game.events.on(HUD_CMD_EVENT, this.onCommand, this);
    this.game.events.on(HUD_NEED_STATE_EVENT, this.emitHud, this);
    this.game.events.on(LAYOUT_EVENT, this.applyLayout, this);

    // auto-pause safety net: a hidden tab or an unfocused window means the
    // player got pulled away (call, emergency, bathroom break) — freeze the
    // game. Resuming is always manual, never automatic.
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    window.addEventListener('blur', this.onWindowBlur);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off(HUD_CMD_EVENT, this.onCommand, this);
      this.game.events.off(HUD_NEED_STATE_EVENT, this.emitHud, this);
      this.game.events.off(LAYOUT_EVENT, this.applyLayout, this);
      this.game.canvas.removeEventListener('contextmenu', this.onContextMenu);
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
      window.removeEventListener('blur', this.onWindowBlur);
    });

    this.applyLayout();

    if (!this.scene.isActive('HUD')) this.scene.launch('HUD');
    this.emitHud();
  }

  private onContextMenu = (e: Event): void => {
    e.preventDefault();
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) this.autoPause();
  };

  private onWindowBlur = (): void => {
    this.autoPause();
  };

  // ---- board rendering -----------------------------------------------------

  private drawBoard(): void {
    const g = this.add.graphics().setDepth(DEPTH.board);

    // grass checker
    for (let c = 0; c < COLS; c++) {
      for (let r = 0; r < ROWS; r++) {
        const even = (c + r) % 2 === 0;
        g.fillStyle(even ? 0x79a865 : 0x71a05e, 1);
        g.fillRect(BOARD_X + c * TILE, BOARD_Y + r * TILE, TILE, TILE);
      }
    }

    // path
    for (const key of this.pathTiles) {
      const [c, r] = key.split(',').map(Number);
      const x = BOARD_X + c * TILE;
      const y = BOARD_Y + r * TILE;
      g.fillStyle(0xb08968, 1);
      g.fillRect(x, y, TILE, TILE);
      g.fillStyle(0xa67c52, 1);
      g.fillRect(x + 4, y + 4, TILE - 8, TILE - 8);
      // subtle pebbles (deterministic)
      const h = (c * 73856093) ^ (r * 19349663);
      g.fillStyle(0x8d6e63, 1);
      g.fillCircle(x + 12 + (Math.abs(h) % 30), y + 14 + (Math.abs(h >> 3) % 28), 2.5);
      g.fillCircle(x + 14 + (Math.abs(h >> 5) % 28), y + 30 + (Math.abs(h >> 7) % 16), 2);
    }

    // board border
    g.lineStyle(3, 0x3e5a3a, 1);
    g.strokeRect(BOARD_X - 2, BOARD_Y - 2, COLS * TILE + 4, ROWS * TILE + 4);

    // decorations: bushes and rocks on a few non-path tiles
    const decoSpots: Array<[number, number]> = [
      [1, 0], [5, 1], [9, 0], [14, 1], [0, 7], [6, 7], [10, 11], [14, 6], [1, 11], [8, 3], [13, 11], [5, 10],
    ];
    for (const [c, r] of decoSpots) {
      if (this.pathTiles.has(`${c},${r}`)) continue;
      const { x, y } = { x: BOARD_X + c * TILE + TILE / 2, y: BOARD_Y + r * TILE + TILE / 2 };
      const isRock = (c + r) % 3 === 0;
      if (isRock) {
        g.fillStyle(0x9e9e9e, 1);
        g.fillEllipse(x, y + 4, 20, 14);
        g.fillStyle(0xbdbdbd, 1);
        g.fillEllipse(x - 3, y + 1, 12, 8);
      } else {
        g.fillStyle(0x4e7a45, 1);
        g.fillCircle(x - 6, y + 2, 8);
        g.fillCircle(x + 6, y + 2, 8);
        g.fillCircle(x, y - 4, 9);
        g.fillStyle(0x5c8a50, 1);
        g.fillCircle(x - 2, y - 2, 5);
      }
    }

    // entry marker (green chevrons) and exit marker (red pad)
    const entry = this.points[0];
    g.fillStyle(0x2e7d32, 1);
    for (let i = 0; i < 2; i++) {
      const ex = BOARD_X + 6 + i * 14;
      g.fillTriangle(ex, entry.y - 10, ex, entry.y + 10, ex + 10, entry.y);
    }
    const exit = this.points[this.points.length - 1];
    const exX = BOARD_X + COLS * TILE - 20;
    g.fillStyle(0xc62828, 1);
    g.fillRoundedRect(exX - 14, exit.y - 14, 28, 28, 6);
    g.fillStyle(0xffffff, 1);
    g.fillTriangle(exX - 5, exit.y - 6, exX - 5, exit.y + 6, exX + 6, exit.y);

  }

  // ---- adaptive layout --------------------------------------------------------

  /**
   * Fit the board camera and backdrop to the active layout. Portrait zooms the
   * board into the area above the bottom panel; landscape/desktop keeps the
   * default full-view camera (identical to the original rendering).
   */
  private applyLayout(): void {
    const layout = currentLayout();
    const cam = this.cameras.main;
    if (layout.mode === 'portrait') {
      cam.setZoom(layout.zoom);
      cam.centerOn(layout.focusX, layout.focusY);
      this.backdropGfx.clear();
    } else {
      cam.setZoom(1);
      cam.centerOn(GAME_W / 2, GAME_H / 2);
      this.drawBackdrop();
    }
  }

  private drawBackdrop(): void {
    const bg = this.backdropGfx;
    bg.clear();
    if (currentLayout().mode === 'portrait') return; // camera clear color covers it
    // panel-side backdrop so the area right of the board is not empty
    bg.fillStyle(0x0e1526, 1);
    bg.fillRect(BOARD_X + COLS * TILE + 2, 0, GAME_W - (BOARD_X + COLS * TILE + 2), GAME_H);
    bg.fillStyle(0x0b1020, 1);
    bg.fillRect(0, 0, BOARD_X, GAME_H);
    bg.fillRect(0, 0, GAME_W, BOARD_Y);
    bg.fillRect(0, BOARD_Y + ROWS * TILE + 2, GAME_W, GAME_H - (BOARD_Y + ROWS * TILE + 2));
  }

  /** Scale factor for in-world text so floaters/banners stay legible when the
   *  portrait camera zooms the board down (always 1 in landscape). */
  private uiScale(): number {
    const layout = currentLayout();
    return layout.mode === 'portrait' ? layout.uiK : 1;
  }

  private worldPoint(pointer: Phaser.Input.Pointer): Phaser.Math.Vector2 {
    return this.cameras.main.getWorldPoint(pointer.x, pointer.y, this.tmpWorld);
  }

  // ---- input ---------------------------------------------------------------

  private tileAt(px: number, py: number): { c: number; r: number } | null {
    const c = Math.floor((px - BOARD_X) / TILE);
    const r = Math.floor((py - BOARD_Y) / TILE);
    if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return null;
    return { c, r };
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    sfx.unlock();
    if (this.paused) return;
    if (this.phase === 'won' || this.phase === 'lost') return;
    if (pointer.rightButtonDown()) {
      this.cancelAll();
      return;
    }
    const wp = this.worldPoint(pointer);
    if (wp.x >= PANEL_X || wp.y < BOARD_Y || wp.y > BOARD_Y + ROWS * TILE) return;
    const tile = this.tileAt(wp.x, wp.y);
    if (!tile) return;
    const key = `${tile.c},${tile.r}`;
    const existing = this.towerGrid.get(key);

    if (this.placing) {
      if (existing) {
        this.selectTower(existing);
        return;
      }
      this.tryPlace(tile.c, tile.r);
      return;
    }
    if (existing) {
      this.selectTower(existing);
    } else {
      this.deselect();
    }
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (this.paused) return;
    const wp = this.worldPoint(pointer);
    const tile = this.tileAt(wp.x, wp.y);
    const c = tile ? tile.c : -1;
    const r = tile ? tile.r : -1;
    if (c !== this.hoverC || r !== this.hoverR) {
      this.hoverC = c;
      this.hoverR = r;
      this.refreshOverlay();
    }
    this.updateGhost();
  }

  private onCommand(cmd: HudCommand): void {
    switch (cmd.cmd) {
      case 'selectType':
        sfx.unlock();
        this.setPlacing(cmd.tower);
        break;
      case 'upgrade':
        this.upgradeSelected();
        break;
      case 'sell':
        this.sellSelected();
        break;
      case 'deselect':
        this.cancelAll();
        break;
      case 'startWave':
        sfx.unlock();
        this.startWave();
        break;
      case 'toggleSpeed':
        this.toggleSpeed();
        break;
      case 'toggleMute':
        this.toggleMute();
        break;
      case 'toggleBestiary':
        this.toggleBestiary();
        break;
      case 'togglePause':
        this.togglePause();
        break;
      case 'restart':
        // keep the HUD scene alive across the restart; the fresh Game scene
        // re-emits full state, and stopping/restarting it here races with
        // Game.create's isActive check and leaves the HUD dead.
        this.scene.start('Game', { mode: this.mode });
        break;
      case 'menu':
        this.scene.stop('HUD');
        this.scene.start('Menu');
        break;
    }
  }

  // ---- placement / selection ------------------------------------------------

  private setPlacing(type: TowerType | null): void {
    if (this.paused) return;
    if (this.phase === 'won' || this.phase === 'lost') return;
    this.deselect();
    this.placing = this.placing === type ? null : type;
    if (this.placing) {
      this.ghost.setTexture(`turret-${this.placing}`);
    }
    this.ghost.setVisible(false);
    this.refreshOverlay();
    this.updateGhost();
    this.emitHud();
  }

  private cancelAll(): void {
    this.placing = null;
    this.ghost.setVisible(false);
    this.deselect();
    this.refreshOverlay();
    this.emitHud();
  }

  private tryPlace(c: number, r: number): void {
    if (!this.placing) return;
    const def = TOWERS[this.placing];
    const cost = def.levels[0].cost;
    const key = `${c},${r}`;
    const center = {
      x: BOARD_X + c * TILE + TILE / 2,
      y: BOARD_Y + r * TILE + TILE / 2,
    };

    if (this.pathTiles.has(key) || this.towerGrid.has(key)) {
      sfx.deny();
      this.floatText(center.x, center.y - 10, 'Blocked!', '#ef5350');
      return;
    }
    if (this.gold < cost) {
      sfx.deny();
      this.floatText(center.x, center.y - 10, 'Need gold', '#ef5350');
      return;
    }

    this.gold -= cost;
    const base = this.add.image(center.x, center.y, 'tower-base').setDepth(DEPTH.tower);
    const turret = this.add
      .image(center.x, center.y, `turret-${this.placing}`)
      .setDepth(DEPTH.tower + 1);
    this.tweens.add({
      targets: [base, turret],
      scale: { from: 0.4, to: 1 },
      duration: 180,
      ease: 'Back.Out',
    });

    const tower: Tower = {
      id: this.nextId++,
      type: this.placing,
      level: 1,
      col: c,
      row: r,
      x: center.x,
      y: center.y,
      base,
      turret,
      pips: [],
      cooldown: 0,
      invested: cost,
      kills: 0,
      angle: -Math.PI / 2,
    };
    this.updatePips(tower);
    this.towers.push(tower);
    this.towerGrid.set(key, tower);

    sfx.place();
    this.burst(center.x, center.y + 8, 0xd7ccc8, 10, 70);

    // stay in placing mode if we can still afford it, otherwise drop it
    if (this.gold < cost) this.placing = null;
    this.refreshOverlay();
    this.updateGhost();
    this.emitHud();
  }

  private selectTower(t: Tower): void {
    this.placing = null;
    this.ghost.setVisible(false);
    this.selectedTower = t;
    this.refreshOverlay();
    this.emitHud();
  }

  private deselect(): void {
    if (!this.selectedTower) return;
    this.selectedTower = null;
    this.refreshOverlay();
  }

  private selectedInfo(): SelectedTowerInfo | null {
    const t = this.selectedTower;
    if (!t) return null;
    const def = TOWERS[t.type];
    const stats = towerStats(t.type, t.level);
    const maxLevel = def.levels.length;
    return {
      id: t.id,
      type: t.type,
      name: def.name,
      level: t.level,
      maxLevel,
      damage: stats.damage,
      range: stats.range,
      rate: Math.round((1 / stats.rate) * 10) / 10,
      splash: stats.splash,
      slow: stats.slow,
      slowDur: stats.slowDur,
      kills: t.kills,
      upgradeCost: t.level < maxLevel ? def.levels[t.level].cost : null,
      sellValue: Math.floor(t.invested * SELL_RATIO),
    };
  }

  private upgradeSelected(): void {
    if (this.paused) return;
    const t = this.selectedTower;
    if (!t) return;
    const def = TOWERS[t.type];
    if (t.level >= def.levels.length) return;
    const cost = def.levels[t.level].cost;
    if (this.gold < cost) {
      sfx.deny();
      this.floatText(t.x, t.y - 24, 'Need gold', '#ef5350');
      return;
    }
    this.gold -= cost;
    t.invested += cost;
    t.level += 1;
    this.updatePips(t);
    this.tweens.add({
      targets: t.turret,
      scale: { from: t.turret.scale * 0.85, to: 1 + 0.09 * (t.level - 1) },
      duration: 220,
      ease: 'Back.Out',
    });
    sfx.upgrade();
    this.burst(t.x, t.y, 0xffd54f, 14, 90);
    this.ringFx(t.x, t.y, 0xffd54f, 40);
    this.refreshOverlay();
    this.emitHud();
  }

  private sellSelected(): void {
    if (this.paused) return;
    const t = this.selectedTower;
    if (!t) return;
    const refund = Math.floor(t.invested * SELL_RATIO);
    this.gold += refund;
    this.towerGrid.delete(`${t.col},${t.row}`);
    this.towers = this.towers.filter((x) => x !== t);
    t.base.destroy();
    t.turret.destroy();
    for (const p of t.pips) p.destroy();
    this.selectedTower = null;
    sfx.sell();
    this.floatText(t.x, t.y - 16, `+${refund}`, '#ffd54f');
    this.burst(t.x, t.y, 0xbdbdbd, 10, 70);
    this.refreshOverlay();
    this.emitHud();
  }

  private updatePips(t: Tower): void {
    for (const p of t.pips) p.destroy();
    t.pips = [];
    for (let i = 1; i < t.level; i++) {
      const pip = this.add
        .image(t.x - 12 + i * 12, t.y + 20, 'pip')
        .setDepth(DEPTH.tower + 2);
      t.pips.push(pip);
    }
    t.turret.setScale(1 + 0.09 * (t.level - 1));
  }

  // ---- waves ---------------------------------------------------------------

  /** Start the next wave — or, while a wave is still live, stack it in
   *  parallel: both waves spawn and fight at once for a scaling gold/score
   *  bonus. No cap on stack depth; the risk is the extra pressure. */
  startWave(): void {
    if (this.paused) return;
    if (this.phase !== 'build' && this.phase !== 'wave') return;
    if (this.mode === 'campaign' && this.wave >= TOTAL_WAVES) return;
    const stacking = this.phase === 'wave';
    this.wave += 1;
    this.phase = 'wave';
    this.autoCountdown = null;
    const queue = buildWaveQueue(this.wave, this.mode);
    this.tracks.push({ wave: this.wave, queue, time: 0 });
    sfx.waveStart();
    if (stacking) {
      const pct = Math.round((stackBonusMul(this.tracks.length) - 1) * 100);
      this.banner(`WAVE ${this.wave} STACKED · +${pct}% GOLD`);
    } else {
      const mutants = queue.some((item) => item.mutant !== null);
      this.banner(mutants ? `WAVE ${this.wave} · MUTANTS` : `WAVE ${this.wave}`);
    }
    this.emitHud();
  }

  /** Every stacked wave has finished spawning and the field is clean: award
   *  each cleared wave's bonus, scaled by the stack depth it cleared at. */
  private waveCleared(): void {
    const depth = this.tracks.length;
    const mul = stackBonusMul(depth);
    let bonus = 0;
    let waveScore = 0;
    for (const tr of this.tracks) {
      bonus += Math.round(waveBonus(tr.wave) * mul);
      if (this.mode === 'endless') waveScore += Math.round(endlessWaveScore(tr.wave) * mul);
    }
    this.tracks = [];
    this.gold += bonus;
    sfx.coin();
    const label = depth > 1 ? `WAVES CLEARED  +${bonus}g` : `WAVE CLEARED  +${bonus}g`;
    if (this.mode === 'endless') {
      // no win state: the waves simply keep coming
      this.score += waveScore;
      this.banner(label, 0x81c784);
      this.phase = 'build';
      this.autoCountdown = INTERMISSION;
      this.emitHud();
      return;
    }
    if (this.wave >= TOTAL_WAVES) {
      this.phase = 'won';
      sfx.win();
      this.banner('VICTORY!', 0xffd54f);
      this.emitHud();
      return;
    }
    this.banner(label, 0x81c784);
    this.phase = 'build';
    this.autoCountdown = INTERMISSION;
    this.emitHud();
  }

  private lose(): void {
    this.phase = 'lost';
    if (this.mode === 'endless') {
      const res = recordEndlessRun(this.wave, this.score);
      this.best = res.best;
      this.newBest = res.isNewBest;
    }
    sfx.lose();
    this.banner('DEFEATED', 0xef5350);
    this.emitHud();
  }

  private spawnEnemy(type: EnemyType, mutant: MutantKind | null, wave: number): void {
    const def = ENEMIES[type];
    const mul = mutant ? MUTANTS[mutant] : null;
    const hp = Math.round(def.hp * (mul ? mul.hpMul : 1) * hpScale(wave));
    const speed =
      def.speed *
      (mul ? mul.speedMul : 1) *
      (this.mode === 'endless' ? speedScale(wave) : 1);
    const start = this.points[0];
    this.addEnemy({
      type,
      mutant,
      gen: 0,
      hp,
      speed,
      gold: def.gold,
      score: def.score,
      livesCost: def.livesCost,
      armor: def.armor + (mul ? mul.armorAdd : 0),
      flying: !!def.flying,
      radius: def.radius,
      color: def.color,
      scale: def.scale,
      x: start.x,
      y: start.y,
      wp: 1,
      dist: 0,
    });
  }

  /** A dead splitter bursts into two smaller, weakened copies of itself.
   *  Copies never split again (gen 1), keeping the recursion bounded. */
  private spawnSplitChildren(e: Enemy): void {
    const def = ENEMIES[e.type];
    const { splitHpFrac, splitScale } = MUTANTS.splitter;
    for (let i = 0; i < 2; i++) {
      this.addEnemy({
        type: e.type,
        mutant: 'splitter',
        gen: 1,
        hp: Math.max(1, Math.round(e.maxHp * splitHpFrac)),
        speed: e.speed * 0.9,
        gold: Math.max(1, Math.round(e.gold * 0.3)),
        score: Math.max(1, Math.round(e.score * 0.3)),
        livesCost: e.type === 'boss' ? 2 : 1,
        armor: e.armor,
        flying: e.flying,
        radius: Math.max(8, Math.round(e.radius * splitScale)),
        color: def.color,
        scale: e.scale * splitScale,
        x: e.x + (i === 0 ? -10 : 10),
        y: e.y,
        wp: e.wp,
        dist: e.dist,
      });
    }
  }

  /** Create an enemy's display objects (sprite, shadow, mutant badge/aura)
   *  and register it in the live list. */
  private addEnemy(init: {
    type: EnemyType;
    mutant: MutantKind | null;
    gen: number;
    hp: number;
    speed: number;
    gold: number;
    score: number;
    livesCost: number;
    armor: number;
    flying: boolean;
    radius: number;
    color: number;
    scale: number;
    x: number;
    y: number;
    wp: number;
    dist: number;
  }): Enemy {
    const def = ENEMIES[init.type];
    const sprite = this.add.image(init.x, init.y, def.texture).setDepth(DEPTH.enemy);
    sprite.setScale(init.scale);
    if (init.mutant) sprite.setTint(MUTANTS[init.mutant].tint);
    let shadow: Phaser.GameObjects.Image | null = null;
    if (init.flying) {
      shadow = this.add.image(init.x, init.y + 14, 'shadow').setDepth(DEPTH.shadow);
    }
    // the badge is always visible, so every mutant is instantly identifiable
    let badge: Phaser.GameObjects.Image | null = null;
    let aura: Phaser.GameObjects.Image | null = null;
    if (init.mutant) {
      badge = this.add
        .image(init.x, init.y - init.radius - 22, `badge-${init.mutant}`)
        .setDepth(DEPTH.bars + 1)
        .setScale(Math.max(0.75, init.scale));
      aura = this.add
        .image(init.x, init.y, 'ring')
        .setTint(MUTANTS[init.mutant].tint)
        .setAlpha(0.55)
        .setScale((init.radius + 5) / 27)
        .setDepth(DEPTH.enemy - 1);
    }
    const e: Enemy = {
      id: this.nextId++,
      type: init.type,
      mutant: init.mutant,
      gen: init.gen,
      hp: init.hp,
      maxHp: init.hp,
      armor: init.armor,
      speed: init.speed,
      gold: init.gold,
      score: init.score,
      livesCost: init.livesCost,
      flying: init.flying,
      radius: init.radius,
      color: init.color,
      scale: init.scale,
      x: init.x,
      y: init.y,
      wp: init.wp,
      dist: init.dist,
      slowUntil: 0,
      slowPct: 0,
      flashUntil: 0,
      bob: Math.random() * Math.PI * 2,
      sprite,
      shadow,
      badge,
      aura,
      dead: false,
    };
    this.enemies.push(e);
    return e;
  }

  // ---- combat ----------------------------------------------------------------

  private findTarget(t: Tower, range: number, canHitFlying: boolean): Enemy | null {
    let best: Enemy | null = null;
    for (const e of this.enemies) {
      if (e.dead) continue;
      if (e.flying && !canHitFlying) continue;
      const dx = e.x - t.x;
      const dy = e.y - t.y;
      if (dx * dx + dy * dy > (range + e.radius) * (range + e.radius)) continue;
      if (!best || e.dist > best.dist) best = e;
    }
    return best;
  }

  private fire(t: Tower, target: Enemy): void {
    const def = TOWERS[t.type];
    const stats = towerStats(t.type, t.level);
    t.cooldown = stats.rate;

    const muzzleX = t.x + Math.cos(t.angle) * 20;
    const muzzleY = t.y + Math.sin(t.angle) * 20;
    this.burst(muzzleX, muzzleY, def.color, 4, 60);
    sfx.shoot(t.type);

    if (t.type === 'sniper') {
      // hitscan beam
      const beam = this.add.graphics().setDepth(DEPTH.fx);
      beam.lineStyle(4, 0xfff176, 0.35);
      beam.beginPath();
      beam.moveTo(muzzleX, muzzleY);
      beam.lineTo(target.x, target.y);
      beam.strokePath();
      beam.lineStyle(1.5, 0xffffb3, 0.9);
      beam.beginPath();
      beam.moveTo(muzzleX, muzzleY);
      beam.lineTo(target.x, target.y);
      beam.strokePath();
      this.tweens.add({ targets: beam, alpha: 0, duration: 110, onComplete: () => beam.destroy() });
      // recoil
      this.tweens.add({
        targets: t.turret,
        x: t.x - Math.cos(t.angle) * 4,
        y: t.y - Math.sin(t.angle) * 4,
        duration: 60,
        yoyo: true,
      });
      this.damageEnemy(target, stats.damage, t);
      this.burst(target.x, target.y, 0xfff176, 8, 110);
      return;
    }

    const texKey =
      t.type === 'arrow' ? 'proj-arrow' : t.type === 'cannon' ? 'proj-shell' : 'proj-frost';
    const sprite = this.add.image(muzzleX, muzzleY, texKey).setDepth(DEPTH.projectile);
    if (t.type === 'arrow') sprite.setRotation(t.angle);
    this.projectiles.push({
      kind: t.type,
      x: muzzleX,
      y: muzzleY,
      speed: def.projectileSpeed,
      damage: stats.damage,
      splash: stats.splash ?? 0,
      slow: stats.slow ?? 0,
      slowDur: stats.slowDur ?? 0,
      targetId: target.id,
      lastTx: target.x,
      lastTy: target.y,
      source: t,
      sprite,
      dead: false,
    });
  }

  private damageEnemy(e: Enemy, amount: number, source: Tower | null): void {
    if (e.dead) return;
    const dmg = Math.max(1, amount - e.armor);
    e.hp -= dmg;
    e.flashUntil = this.time.now + 70;
    if (e.hp <= 0) {
      this.killEnemy(e, source);
    } else {
      sfx.hit();
    }
  }

  private killEnemy(e: Enemy, source: Tower | null): void {
    if (e.dead) return;
    e.dead = true;
    // stacked waves pay a scaling bonus on every kill (gold in both modes,
    // score in endless); depth 1 (no stacking) pays the base reward
    const mul = stackBonusMul(Math.max(1, this.tracks.length));
    const gold = Math.round(e.gold * mul);
    this.gold += gold;
    if (this.mode === 'endless') this.score += Math.round(e.score * mul);
    if (source) source.kills += 1;
    sfx.death();
    sfx.coin();
    this.floatText(e.x, e.y - e.radius - 6, `+${gold}`, '#ffd54f');
    const fxColor = e.mutant ? MUTANTS[e.mutant].tint : e.color;
    const bigBoss = e.type === 'boss' && e.gen === 0;
    this.burst(e.x, e.y, fxColor, bigBoss ? 26 : 10, bigBoss ? 170 : 100);
    if (bigBoss) {
      this.ringFx(e.x, e.y, 0xff7043, 90);
      this.cameras.main.shake(160, 0.006);
    }
    if (e.mutant === 'splitter' && e.gen === 0) {
      this.spawnSplitChildren(e);
    }
    this.removeEnemy(e);
    this.emitHud();
  }

  private leakEnemy(e: Enemy): void {
    if (e.dead) return;
    e.dead = true;
    this.lives = Math.max(0, this.lives - e.livesCost);
    sfx.leak();
    this.cameras.main.shake(150, 0.01);
    const exit = this.points[this.points.length - 1];
    this.floatText(exit.x - 40, exit.y - 20, `-${e.livesCost} lives`, '#ef5350');
    this.removeEnemy(e);
    if (this.lives <= 0) this.lose();
    this.emitHud();
  }

  private removeEnemy(e: Enemy): void {
    e.sprite.destroy();
    e.shadow?.destroy();
    e.badge?.destroy();
    e.aura?.destroy();
    this.enemies = this.enemies.filter((x) => x !== e);
  }

  private explode(x: number, y: number, radius: number, damage: number, source: Tower | null): void {
    sfx.explosion();
    this.cameras.main.shake(90, 0.004);
    this.ringFx(x, y, 0xffab40, radius);
    this.burst(x, y, 0xff7043, 16, 150);
    this.burst(x, y, 0x9e9e9e, 8, 90);
    for (const e of [...this.enemies]) {
      if (e.dead || e.flying) continue;
      const dx = e.x - x;
      const dy = e.y - y;
      if (dx * dx + dy * dy <= (radius + e.radius) * (radius + e.radius)) {
        this.damageEnemy(e, damage, source);
      }
    }
  }

  // ---- fx helpers --------------------------------------------------------------

  private burst(x: number, y: number, color: number, count: number, speed: number): void {
    const emitter = this.add.particles(x, y, 'spark', {
      speed: { min: speed * 0.4, max: speed },
      scale: { start: 0.9, end: 0 },
      lifespan: { min: 180, max: 420 },
      tint: color,
      blendMode: 'ADD',
      emitting: false,
    });
    emitter.setDepth(DEPTH.fx);
    emitter.explode(count, x, y);
    this.time.delayedCall(700, () => emitter.destroy());
  }

  private ringFx(x: number, y: number, color: number, radius: number): void {
    const ring = this.add.image(x, y, 'ring').setTint(color).setDepth(DEPTH.fx);
    ring.setScale(0.25);
    this.tweens.add({
      targets: ring,
      scale: Math.max(0.3, radius / 27),
      alpha: 0,
      duration: 280,
      ease: 'Quad.Out',
      onComplete: () => ring.destroy(),
    });
  }

  private floatText(x: number, y: number, str: string, color: string): void {
    const k = this.uiScale();
    const t = this.add
      .text(x, y, str, {
        fontFamily: 'Verdana, Geneva, sans-serif',
        fontSize: `${Math.round(14 * k)}px`,
        fontStyle: 'bold',
        color,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.text);
    this.tweens.add({
      targets: t,
      y: y - 26 * k,
      alpha: 0,
      duration: 750,
      ease: 'Quad.Out',
      onComplete: () => t.destroy(),
    });
  }

  private banner(str: string, color = 0xffffff): void {
    const k = this.uiScale();
    const hex = `#${color.toString(16).padStart(6, '0')}`;
    const t = this.add
      .text(BOARD_X + (COLS * TILE) / 2, BOARD_Y + (ROWS * TILE) / 2 - 40 * k, str, {
        fontFamily: 'Verdana, Geneva, sans-serif',
        fontSize: `${Math.round(44 * k)}px`,
        fontStyle: 'bold',
        color: hex,
        stroke: '#000000',
        strokeThickness: Math.round(6 * k),
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.banner)
      .setScale(0.6)
      .setAlpha(0);
    this.tweens.add({
      targets: t,
      scale: 1,
      alpha: 1,
      duration: 220,
      ease: 'Back.Out',
      onComplete: () => {
        this.tweens.add({
          targets: t,
          alpha: 0,
          y: t.y - 20 * k,
          delay: 700,
          duration: 400,
          onComplete: () => t.destroy(),
        });
      },
    });
  }

  // ---- overlay / ghost -----------------------------------------------------------

  private refreshOverlay(): void {
    const g = this.overlayGfx;
    g.clear();
    if (this.phase === 'won' || this.phase === 'lost') return;

    if (this.selectedTower) {
      const t = this.selectedTower;
      const stats = towerStats(t.type, t.level);
      g.lineStyle(2, 0xffd54f, 0.75);
      g.strokeCircle(t.x, t.y, stats.range);
      g.fillStyle(0xffd54f, 0.07);
      g.fillCircle(t.x, t.y, stats.range);
      g.lineStyle(2, 0xffd54f, 0.9);
      g.strokeRect(
        BOARD_X + t.col * TILE + 2,
        BOARD_Y + t.row * TILE + 2,
        TILE - 4,
        TILE - 4,
      );
    }

    if (this.placing && this.hoverC >= 0) {
      const key = `${this.hoverC},${this.hoverR}`;
      const ok = !this.pathTiles.has(key) && !this.towerGrid.has(key);
      const cx = BOARD_X + this.hoverC * TILE + TILE / 2;
      const cy = BOARD_Y + this.hoverR * TILE + TILE / 2;
      const def = TOWERS[this.placing];
      if (ok) {
        g.lineStyle(2, 0xffffff, 0.55);
        g.strokeCircle(cx, cy, def.levels[0].range);
        g.fillStyle(0xffffff, 0.06);
        g.fillCircle(cx, cy, def.levels[0].range);
      }
      g.fillStyle(ok ? 0x66bb6a : 0xef5350, 0.3);
      g.fillRect(BOARD_X + this.hoverC * TILE + 2, BOARD_Y + this.hoverR * TILE + 2, TILE - 4, TILE - 4);
      g.lineStyle(2, ok ? 0x66bb6a : 0xef5350, 0.9);
      g.strokeRect(BOARD_X + this.hoverC * TILE + 2, BOARD_Y + this.hoverR * TILE + 2, TILE - 4, TILE - 4);
    }
  }

  private updateGhost(): void {
    if (!this.placing || this.hoverC < 0) {
      this.ghost.setVisible(false);
      return;
    }
    const key = `${this.hoverC},${this.hoverR}`;
    const ok = !this.pathTiles.has(key) && !this.towerGrid.has(key);
    this.ghost
      .setVisible(ok)
      .setPosition(
        BOARD_X + this.hoverC * TILE + TILE / 2,
        BOARD_Y + this.hoverR * TILE + TILE / 2,
      );
  }

  // ---- toggles ----------------------------------------------------------------------

  private toggleSpeed(): void {
    if (this.paused) return;
    this.speed = this.speed === 1 ? 2 : 1;
    this.time.timeScale = this.speed;
    this.tweens.timeScale = this.speed;
    sfx.click();
    this.emitHud();
  }

  private toggleMute(): void {
    this.muted = !this.muted;
    sfx.muted = this.muted;
    if (!this.muted) {
      sfx.unlock();
      sfx.click();
    }
    this.emitHud();
  }

  /** Toggle the bestiary overlay (B key). Purely informational: the game
   *  keeps running while it is open (and stays readable on top of the pause
   *  screen when paused). */
  private toggleBestiary(): void {
    this.bestiaryOpen = !this.bestiaryOpen;
    sfx.click();
    this.emitHud();
  }

  // ---- pause ---------------------------------------------------------------------

  /** Freeze or resume the whole battle. While paused, game time is fully
   *  frozen: no enemy movement, spawning, wave/stack timers, attack
   *  cooldowns, intermission countdown or gold accrual. Everything is
   *  preserved exactly — stacked waves, the speed setting, score, gold and
   *  bestiary state — and resuming restores the prior speed. */
  private setPaused(v: boolean, silent = false): void {
    if (this.phase === 'won' || this.phase === 'lost') return;
    if (v === this.paused) return;
    this.paused = v;
    if (v) {
      this.pauseAt = this.time.now;
      // scale the clock and tweens to zero (timer events and tweens stop)
      // and let update() below short-circuit, so the sim is fully frozen
      this.time.timeScale = 0;
      this.tweens.timeScale = 0;
      this.cameras.main.resetFX();
    } else {
      // this.time.now keeps advancing on the raw RAF clock even while the
      // clock is scaled to 0, so frost-slow / hit-flash timers keyed to it
      // would expire during a pause: shift them by the paused duration
      const elapsed = this.time.now - this.pauseAt;
      if (elapsed > 0) {
        for (const e of this.enemies) {
          e.slowUntil += elapsed;
          e.flashUntil += elapsed;
        }
      }
      this.time.timeScale = this.speed;
      this.tweens.timeScale = this.speed;
    }
    if (!silent) sfx.click();
    this.emitHud();
  }

  /** P key / pause button / Resume button: toggle pause during active play. */
  private togglePause(): void {
    this.setPaused(!this.paused);
  }

  /** Safety net for players pulled away unexpectedly (tab hidden, window
   *  unfocused): pause automatically, silently. Never auto-resumes — the
   *  player always resumes manually, so they never return mid-wave to
   *  something they didn't see. */
  private autoPause(): void {
    this.setPaused(true, true);
  }

  // ---- HUD sync ------------------------------------------------------------------------

  /** Mutant kinds queued for the upcoming wave (build-phase intel). The spawn
   *  queue is deterministic, so this is cached per (mode, wave, phase). */
  private nextWaveIntel(): MutantIntel[] {
    const key = `${this.mode}:${this.wave}:${this.phase}`;
    if (this.intelCache && this.intelCache.key === key) return this.intelCache.value;
    const next = this.wave + 1;
    let value: MutantIntel[] = [];
    if (this.phase === 'build' && (this.mode === 'endless' || next <= TOTAL_WAVES)) {
      value = waveMutantIntel(next, this.mode);
    }
    this.intelCache = { key, value };
    return value;
  }

  private emitHud(): void {
    const state: HudState = {
      gold: this.gold,
      lives: this.lives,
      maxLives: MAX_LIVES,
      wave: this.wave,
      totalWaves: TOTAL_WAVES,
      mode: this.mode,
      score: this.score,
      best: this.best,
      newBest: this.newBest,
      phase: this.phase,
      bestiary: this.bestiaryOpen,
      activeWaves: this.tracks.length,
      stackBonusPct: Math.round((stackBonusMul(Math.max(1, this.tracks.length)) - 1) * 100),
      nextMutants: this.nextWaveIntel(),
      countdown: this.autoCountdown === null ? null : Math.ceil(this.autoCountdown),
      speed: this.speed,
      muted: this.muted,
      paused: this.paused,
      placing: this.placing,
      selected: this.selectedInfo(),
    };
    this.game.events.emit(HUD_STATE_EVENT, state);
  }

  // ---- main loop -------------------------------------------------------------------------

  update(_time: number, delta: number): void {
    // paused: the whole simulation is frozen — no movement, spawning, wave
    // timers, cooldowns, countdown or HUD churn; the last state stays on screen
    if (this.paused) return;
    const dt = (Math.min(delta, 50) / 1000) * this.speed;

    // periodic HUD refresh (countdown text, affordability)
    this.hudAccum += delta;
    if (this.hudAccum >= 250) {
      this.hudAccum = 0;
      this.emitHud();
    }

    if (this.phase === 'won' || this.phase === 'lost') {
      this.barGfx.clear();
      return;
    }

    // intermission countdown
    if (this.phase === 'build' && this.autoCountdown !== null) {
      this.autoCountdown -= dt;
      if (this.autoCountdown <= 0) {
        this.autoCountdown = null;
        this.startWave();
      }
    }

    // spawning (every stacked wave runs its own timeline in parallel)
    if (this.phase === 'wave') {
      for (const tr of this.tracks) {
        tr.time += dt;
        while (tr.queue.length > 0 && tr.queue[0].t <= tr.time) {
          const item = tr.queue.shift()!;
          this.spawnEnemy(item.type, item.mutant, tr.wave);
        }
      }
    }

    this.updateEnemies(dt);
    this.updateTowers(dt);
    this.updateProjectiles(dt);
    this.drawBars();

    // wave cleared? (only once every stacked wave has finished spawning
    // and the field is completely clean)
    if (
      this.phase === 'wave' &&
      this.enemies.length === 0 &&
      this.tracks.every((tr) => tr.queue.length === 0)
    ) {
      this.waveCleared();
    }
  }

  private updateEnemies(dt: number): void {
    const now = this.time.now;
    for (const e of [...this.enemies]) {
      if (e.dead) continue;
      const slowed = now < e.slowUntil;
      const step = e.speed * (slowed ? 1 - e.slowPct : 1) * dt;
      let remaining = step;
      while (remaining > 0 && e.wp < this.points.length) {
        const target = this.points[e.wp];
        const dx = target.x - e.x;
        const dy = target.y - e.y;
        const d = Math.hypot(dx, dy);
        if (d <= remaining) {
          e.x = target.x;
          e.y = target.y;
          e.dist += d;
          remaining -= d;
          e.wp += 1;
        } else {
          e.x += (dx / d) * remaining;
          e.y += (dy / d) * remaining;
          e.dist += remaining;
          remaining = 0;
        }
      }
      if (e.wp >= this.points.length) {
        this.leakEnemy(e);
        continue;
      }

      // visuals
      let drawY = e.y;
      if (e.flying) {
        drawY = e.y - 14 + Math.sin(now * 0.006 + e.bob) * 3;
        e.shadow?.setPosition(e.x, e.y + 12);
      }
      e.sprite.setPosition(e.x, drawY);
      if (now < e.flashUntil) {
        e.sprite.setTintFill(0xffffff);
      } else if (e.mutant) {
        // mutant identity wins over the frost-slow tint: always identifiable
        e.sprite.setTint(MUTANTS[e.mutant].tint);
      } else if (slowed) {
        e.sprite.setTint(0x90caf9);
      } else {
        e.sprite.clearTint();
      }
      if (e.badge) e.badge.setPosition(e.x, drawY - e.radius - 22);
      if (e.aura) e.aura.setPosition(e.x, drawY);
    }
  }

  private updateTowers(dt: number): void {
    for (const t of this.towers) {
      t.cooldown -= dt;
      const def = TOWERS[t.type];
      const stats = towerStats(t.type, t.level);
      const target = this.findTarget(t, stats.range, def.canHitFlying);
      if (target) {
        const desired = Math.atan2(target.y - t.y, target.x - t.x);
        const diff = Phaser.Math.Angle.Wrap(desired - t.angle);
        t.angle += diff * Math.min(1, dt * 12);
        t.turret.setRotation(t.angle);
        if (t.cooldown <= 0) {
          this.fire(t, target);
        }
      }
    }
  }

  private updateProjectiles(dt: number): void {
    for (const p of this.projectiles) {
      if (p.dead) continue;
      const target = this.enemies.find((e) => e.id === p.targetId && !e.dead);
      if (target) {
        p.lastTx = target.x;
        p.lastTy = target.y - (target.flying ? 14 : 0);
      }
      const dx = p.lastTx - p.x;
      const dy = p.lastTy - p.y;
      const d = Math.hypot(dx, dy);
      const step = p.speed * dt;
      if (d <= Math.max(step, 8)) {
        // impact
        p.dead = true;
        p.sprite.destroy();
        if (p.kind === 'cannon') {
          this.explode(p.lastTx, p.lastTy, p.splash, p.damage, p.source);
        } else if (target) {
          if (p.slow > 0) {
            target.slowUntil = this.time.now + p.slowDur * 1000;
            target.slowPct = p.slow;
            this.burst(target.x, target.y, 0x81d4fa, 6, 70);
          }
          this.damageEnemy(target, p.damage, p.source);
          this.burst(p.lastTx, p.lastTy, p.kind === 'frost' ? 0x81d4fa : 0xffcc80, 5, 80);
        } else {
          // target died mid-flight: fizzle out
          this.burst(p.x, p.y, 0xb0bec5, 4, 50);
          p.sprite.destroy();
        }
        continue;
      }
      p.x += (dx / d) * step;
      p.y += (dy / d) * step;
      p.sprite.setPosition(p.x, p.y);
      if (p.kind === 'arrow') p.sprite.setRotation(Math.atan2(dy, dx));
      if (p.kind === 'frost') p.sprite.rotation += dt * 6;
    }
    this.projectiles = this.projectiles.filter((p) => !p.dead);
  }

  private drawBars(): void {
    const g = this.barGfx;
    g.clear();
    for (const e of this.enemies) {
      if (e.dead || e.hp >= e.maxHp) continue;
      const w = Math.max(24, e.radius * 2);
      const h = 4;
      const x = e.x - w / 2;
      const y = e.y - e.radius - (e.flying ? 20 : 12);
      const ratio = Math.max(0, e.hp / e.maxHp);
      g.fillStyle(0x000000, 0.55);
      g.fillRect(x - 1, y - 1, w + 2, h + 2);
      g.fillStyle(ratio > 0.6 ? 0x66bb6a : ratio > 0.3 ? 0xffca28 : 0xef5350, 1);
      g.fillRect(x, y, w * ratio, h);
    }
  }
}