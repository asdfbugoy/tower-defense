import Phaser from 'phaser';
import { sfx } from '../audio';
import {
  ABILITIES,
  ABILITY_ORDER,
  ENEMIES,
  ENEMY_ORDER,
  enemyDisplay,
  EVOLVED,
  EVOLVED_ORDER,
  GAME_H,
  GAME_W,
  MUTANTS,
  MUTANT_ORDER,
  PANEL_X,
  STACK_BONUS_PER_WAVE,
  START_GOLD,
  TOWERS,
  TOWER_ORDER,
} from '../balance';
import {
  HUD_CMD_EVENT,
  HUD_NEED_STATE_EVENT,
  HUD_STATE_EVENT,
  type AbilityKey,
  type HudCommand,
  type HudState,
  type TowerType,
} from '../types';
import { LAYOUT_EVENT, currentPortrait, type PortraitLayout } from '../layout';
import { buildHelpOverlay } from '../help';
import { loadTheme } from '../theme';

const FONT = 'Verdana, Geneva, sans-serif';
const PANEL_W = GAME_W - PANEL_X - 8; // 356
const INNER_X = PANEL_X + 16;
const INNER_W = PANEL_W - 32;

interface ButtonRef {
  rect: Phaser.GameObjects.Rectangle;
  text: Phaser.GameObjects.Text;
  /** generated-art glyph shown left of the label, when the button has one */
  icon?: Phaser.GameObjects.Image;
  setEnabled(v: boolean): void;
  setLabel(s: string): void;
}

interface CardRef {
  type: TowerType;
  bg: Phaser.GameObjects.Rectangle;
  icon: Phaser.GameObjects.Image;
  name: Phaser.GameObjects.Text;
  cost: Phaser.GameObjects.Text;
  hotkey: Phaser.GameObjects.Text;
}

/** One ability-bar button: icon + name + cost, with a cooldown overlay. */
interface AbilityRef {
  key: AbilityKey;
  bg: Phaser.GameObjects.Rectangle;
  icon: Phaser.GameObjects.Image;
  name: Phaser.GameObjects.Text;
  cost: Phaser.GameObjects.Text;
  cdRect: Phaser.GameObjects.Rectangle;
  cdText: Phaser.GameObjects.Text;
  fullW: number;
  fullH: number;
  cx: number;
  top: number;
}

/** One bestiary row in the Evolutions section (updated from HUD state so the
 *  discovered/locked styling refreshes live after a fusion). Portrait rows
 *  use line1/line2; landscape rows also use the optional stats line. */
interface EvoRowRef {
  icon: Phaser.GameObjects.Image;
  line1: Phaser.GameObjects.Text;
  line2: Phaser.GameObjects.Text;
  stats?: Phaser.GameObjects.Text;
}

export class HUDScene extends Phaser.Scene {
  private goldText!: Phaser.GameObjects.Text;
  private livesText!: Phaser.GameObjects.Text;
  private waveText!: Phaser.GameObjects.Text;
  private scoreBox!: Phaser.GameObjects.Container;
  private scoreText!: Phaser.GameObjects.Text;
  private bestText!: Phaser.GameObjects.Text;

  private cards: CardRef[] = [];

  private hintBox!: Phaser.GameObjects.Text;
  private placeBox!: Phaser.GameObjects.Container;
  private placeName!: Phaser.GameObjects.Text;
  private placeCost!: Phaser.GameObjects.Text;
  private placeDesc!: Phaser.GameObjects.Text;

  private intelBox!: Phaser.GameObjects.Container;
  private intelHead!: Phaser.GameObjects.Text;
  private intelBody!: Phaser.GameObjects.Text;

  /** stacked-wave indicator: how many waves are live and the bonus they pay */
  private stackText!: Phaser.GameObjects.Text;
  /** bestiary overlay (B key), built once and toggled from HUD state */
  private bestiaryBox!: Phaser.GameObjects.Container;
  /** its subtitle, reworded while the game is paused */
  private bestiarySub!: Phaser.GameObjects.Text;
  /** in-game help ("How to Play") overlay; built once, toggled from HUD state */
  private helpBox!: Phaser.GameObjects.Container;
  /** the small ? button that opens the help overlay by tap */
  private helpBtn!: ButtonRef;
  /** PAUSED overlay with the big Resume button (depth 90: above the HUD
   *  controls, below the bestiary so the bestiary stays readable on top) */
  private pauseBox!: Phaser.GameObjects.Container;

  private towerBox!: Phaser.GameObjects.Container;
  private towerTitle!: Phaser.GameObjects.Text;
  private towerStats!: Phaser.GameObjects.Text;
  private towerKills!: Phaser.GameObjects.Text;
  private upgradeBtn!: ButtonRef;
  private sellBtn!: ButtonRef;
  /** fusion action on the selected-tower panel (max-level base towers only);
   *  occupies the upgrade button's slot when visible */
  private fuseBtn!: ButtonRef;
  /** hint text inside the placing/fusion info box (reworded per mode) */
  private placeHint!: Phaser.GameObjects.Text;

  /** the three ability-bar buttons (both layouts) */
  private abilityRefs: AbilityRef[] = [];
  /** bestiary Evolutions-section rows (both layouts) */
  private evoRows: EvoRowRef[] = [];

  private waveBtn!: ButtonRef;
  private speedBtn!: ButtonRef;
  private muteBtn!: ButtonRef;
  /** opens the bestiary overlay by tap (the B key keeps working) */
  private bestiaryBtn!: ButtonRef;
  /** pause/resume toggle (the P key's tappable equivalent): icon-only square
   *  button at the right end of the bottom control row, thumb-reachable */
  private pauseBtn!: ButtonRef;
  /** current pause glyph key, so setTexture only runs when it actually flips */
  private pauseGlyph = 'pause';

  private overlay!: Phaser.GameObjects.Container;
  private overlayTitle!: Phaser.GameObjects.Text;
  private overlaySub!: Phaser.GameObjects.Text;

  /** non-null when the portrait bottom-panel layout is active */
  private portrait: PortraitLayout | null = null;

  constructor() {
    super('HUD');
  }

  create(): void {
    // create() can run more than once per scene instance (stop -> launch
    // cycles); reset accumulating state so stale references to destroyed
    // game objects from a previous run can't leak into the new one.
    this.cards = [];
    this.abilityRefs = [];
    this.evoRows = [];
    this.portrait = currentPortrait();
    this.pauseGlyph = 'pause';
    if (this.portrait) {
      this.buildPortraitPanel();
      this.buildPortraitCards();
      this.buildPortraitInfo();
      this.buildPortraitControls();
    } else {
      this.buildPanel();
      this.buildCards();
      this.buildInfoArea();
      this.buildControls();
    }
    this.buildOverlay();
    this.buildBestiary();
    this.buildPauseOverlay();
    this.buildHelp();

    this.game.events.on(HUD_STATE_EVENT, this.applyState, this);
    this.game.events.on(LAYOUT_EVENT, this.onLayoutChange, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off(HUD_STATE_EVENT, this.applyState, this);
      this.game.events.off(LAYOUT_EVENT, this.onLayoutChange, this);
    });
    // ask the Game scene for the current state (it may have emitted before we existed)
    this.game.events.emit(HUD_NEED_STATE_EVENT);
  }

  private send(cmd: HudCommand): void {
    this.game.events.emit(HUD_CMD_EVENT, cmd);
  }

  private onLayoutChange(): void {
    // orientation/viewport changed: rebuild the HUD for the new layout
    this.scene.restart();
  }

  // ---- construction ----------------------------------------------------------

  private buildPanel(): void {
    const bg = this.add
      .rectangle(PANEL_X + PANEL_W / 2, GAME_H / 2, PANEL_W, GAME_H - 16, 0x141c2e, 0.97)
      .setStrokeStyle(2, 0x2c3e5d);
    bg.setInteractive(); // swallow clicks aimed at the panel

    this.add
      .text(PANEL_X + PANEL_W / 2, 28, 'TOWER DEFENSE', {
        fontFamily: FONT,
        fontSize: '22px',
        fontStyle: 'bold',
        color: '#ffd54f',
      })
      .setOrigin(0.5);

    // stats row 1: gold + lives
    this.add.image(INNER_X + 10, 60, 'coin');
    this.goldText = this.add.text(INNER_X + 26, 60, `${START_GOLD}`, {
      fontFamily: FONT,
      fontSize: '19px',
      fontStyle: 'bold',
      color: '#ffe082',
    }).setOrigin(0, 0.5);

    this.add.image(INNER_X + 118, 60, 'heart');
    this.livesText = this.add.text(INNER_X + 134, 60, '20', {
      fontFamily: FONT,
      fontSize: '19px',
      fontStyle: 'bold',
      color: '#ef9a9a',
    }).setOrigin(0, 0.5);

    // best endless record, right side of the first stats row (endless only)
    this.bestText = this.add.text(INNER_X + INNER_W, 60, '', {
      fontFamily: FONT,
      fontSize: '12px',
      fontStyle: 'bold',
      color: '#7986cb',
    }).setOrigin(1, 0.5);
    this.bestText.setVisible(false);

    // stats row 2: wave (+ score and best record in endless mode)
    this.add.image(INNER_X + 10, 90, 'flag');
    this.waveText = this.add.text(INNER_X + 26, 90, '0/20', {
      fontFamily: FONT,
      fontSize: '19px',
      fontStyle: 'bold',
      color: '#90caf9',
    }).setOrigin(0, 0.5);

    const star = this.add.image(INNER_X + 150, 90, 'star');
    this.scoreText = this.add.text(INNER_X + 166, 90, '0', {
      fontFamily: FONT,
      fontSize: '17px',
      fontStyle: 'bold',
      color: '#ffe082',
    }).setOrigin(0, 0.5);
    this.scoreBox = this.add.container(0, 0, [star, this.scoreText]);
    this.scoreBox.setVisible(false);

    const divider = this.add.graphics();
    divider.lineStyle(1, 0x2c3e5d, 1);
    divider.lineBetween(INNER_X, 108, INNER_X + INNER_W, 108);

    this.add.text(INNER_X, 116, 'BUILD', {
      fontFamily: FONT,
      fontSize: '13px',
      fontStyle: 'bold',
      color: '#7986cb',
    });

    // stacked-wave indicator, right-aligned on the BUILD label row
    this.stackText = this.add
      .text(INNER_X + INNER_W, 116, '', {
        fontFamily: FONT,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#ffab40',
      })
      .setOrigin(1, 0);
    this.stackText.setVisible(false);
  }

  private buildCards(): void {
    const cw = 156;
    const ch = 84;
    TOWER_ORDER.forEach((type, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = INNER_X + col * (cw + 12);
      const y = 136 + row * (ch + 12);
      const def = TOWERS[type];

      const bg = this.add
        .rectangle(x + cw / 2, y + ch / 2, cw, ch, 0x1d2a44)
        .setStrokeStyle(2, 0x33456b)
        .setInteractive({ useHandCursor: true });
      const icon = this.add.image(x + 26, y + ch / 2, `turret-${type}`).setScale(0.95);
      const name = this.add.text(x + 50, y + 22, def.name, {
        fontFamily: FONT,
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#e3f2fd',
      }).setOrigin(0, 0.5);
      const cost = this.add.text(x + 50, y + 52, `${def.levels[0].cost}g`, {
        fontFamily: FONT,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#ffe082',
      }).setOrigin(0, 0.5);
      const hotkey = this.add.text(x + cw - 12, y + 12, `${i + 1}`, {
        fontFamily: FONT,
        fontSize: '12px',
        color: '#5c6b8a',
      }).setOrigin(1, 0.5);

      bg.on('pointerover', () => {
        if (!bg.getData('disabled')) bg.setFillStyle(0x24345a);
      });
      bg.on('pointerout', () => {
        if (!bg.getData('selected')) bg.setFillStyle(0x1d2a44);
      });
      bg.on('pointerdown', () => {
        sfx.unlock();
        sfx.click();
        this.send({ cmd: 'selectType', tower: type });
      });

      this.cards.push({ type, bg, icon, name, cost, hotkey });
    });
  }

  private buildInfoArea(): void {
    const y0 = 330;

    // default hint
    this.hintBox = this.add
      .text(
        INNER_X + INNER_W / 2,
        y0 + 60,
        'Pick a tower to build,\nor tap a built tower\nto upgrade or sell it.',
        {
          fontFamily: FONT,
          fontSize: '15px',
          color: '#8fa1c0',
          align: 'center',
        },
      )
      .setOrigin(0.5, 0);

    // placing box
    this.placeName = this.add.text(INNER_X, y0, '', {
      fontFamily: FONT,
      fontSize: '18px',
      fontStyle: 'bold',
      color: '#e3f2fd',
    });
    this.placeCost = this.add.text(INNER_X + INNER_W, y0, '', {
      fontFamily: FONT,
      fontSize: '16px',
      fontStyle: 'bold',
      color: '#ffe082',
    }).setOrigin(1, 0);
    this.placeDesc = this.add.text(INNER_X, y0 + 30, '', {
      fontFamily: FONT,
      fontSize: '14px',
      color: '#8fa1c0',
      wordWrap: { width: INNER_W },
    });
    const placeHint = this.add.text(
      INNER_X,
      y0 + 120,
      'Tap or drag onto a grass tile.\nRetap the card, tap Cancel,\nright-click, or Esc.',
      {
        fontFamily: FONT,
        fontSize: '13px',
        color: '#5c6b8a',
        wordWrap: { width: INNER_W - 104 },
        lineSpacing: 3,
      },
    ).setOrigin(0, 0.5);
    // tap-only cancel path for placement (matches the HUD secondary-button style)
    const cancelBtn = this.makeButton(
      INNER_X + INNER_W - 96,
      y0 + 100,
      96,
      40,
      0x37474f,
      0x455a64,
      'Cancel',
      14,
      () => this.send({ cmd: 'deselect' }),
    );
    this.placeHint = placeHint;
    this.placeBox = this.add.container(0, 0, [
      this.placeName,
      this.placeCost,
      this.placeDesc,
      placeHint,
      cancelBtn.rect,
      cancelBtn.text,
    ]);
    this.placeBox.setVisible(false);

    // selected-tower box
    this.towerTitle = this.add.text(INNER_X, y0, '', {
      fontFamily: FONT,
      fontSize: '18px',
      fontStyle: 'bold',
      color: '#e3f2fd',
    });
    this.towerStats = this.add.text(INNER_X, y0 + 30, '', {
      fontFamily: FONT,
      fontSize: '14px',
      color: '#b0bec5',
      lineSpacing: 6,
    });
    this.towerKills = this.add.text(INNER_X, y0 + 118, '', {
      fontFamily: FONT,
      fontSize: '13px',
      color: '#7986cb',
    });

    this.upgradeBtn = this.makeButton(
      INNER_X,
      y0 + 148,
      196,
      46,
      0x2e7d32,
      0x388e3c,
      'Upgrade',
      15,
      () => this.send({ cmd: 'upgrade' }),
    );
    // fusion action: takes the upgrade button's slot for max-level base
    // towers (touch-first flow: select a maxed tower, tap Fuse, tap a partner)
    this.fuseBtn = this.makeButton(
      INNER_X,
      y0 + 148,
      196,
      46,
      0x6a1b9a,
      0x7b1fa2,
      'Fuse',
      15,
      () => this.send({ cmd: 'fuse' }),
    );
    this.fuseBtn.rect.setVisible(false);
    this.fuseBtn.text.setVisible(false);
    this.sellBtn = this.makeButton(
      INNER_X + 208,
      y0 + 148,
      116,
      46,
      0xb34700,
      0xc85500,
      'Sell',
      15,
      () => this.send({ cmd: 'sell' }),
    );

    this.towerBox = this.add.container(0, 0, [
      this.towerTitle,
      this.towerStats,
      this.towerKills,
      this.upgradeBtn.rect,
      this.upgradeBtn.text,
      this.fuseBtn.rect,
      this.fuseBtn.text,
      this.sellBtn.rect,
      this.sellBtn.text,
    ]);
    this.towerBox.setVisible(false);

    // mutant intel readout: which mutants the upcoming wave holds (build phase)
    this.intelHead = this.add.text(INNER_X, y0 + 130, 'MUTANT INTEL', {
      fontFamily: FONT,
      fontSize: '11px',
      fontStyle: 'bold',
      color: '#ce93d8',
    });
    this.intelBody = this.add.text(INNER_X, y0 + 146, '', {
      fontFamily: FONT,
      fontSize: '13px',
      color: '#b0bec5',
      wordWrap: { width: INNER_W },
    });
    this.intelBox = this.add.container(0, 0, [this.intelHead, this.intelBody]);
    this.intelBox.setVisible(false);
  }

  private buildControls(): void {
    this.waveBtn = this.makeButton(
      INNER_X,
      536,
      INNER_W,
      44,
      0x1565c0,
      0x1976d2,
      'Start Wave',
      17,
      () => this.send({ cmd: 'startWave' }),
    );

    // ability bar: Meteor / Glacial Call / Overcharge — tappable, cost on the
    // button, cooldown as a draining overlay (frozen by pause like everything)
    this.buildAbilityBar(INNER_X, 586, INNER_W, 52, 1);

    // bottom control row: speed / mute / bestiary / pause — four tap targets,
    // the pause button a square icon-only glyph at the right end (thumb side)
    const pauseW = 42;
    const rowGap = 8;
    const speedW = 80;
    const soundW = 80;
    const bestW = INNER_W - pauseW - 3 * rowGap - speedW - soundW;
    this.speedBtn = this.makeButton(
      INNER_X,
      644,
      speedW,
      40,
      0x37474f,
      0x455a64,
      'Speed 1x',
      12,
      () => this.send({ cmd: 'toggleSpeed' }),
    );
    this.muteBtn = this.makeButton(
      INNER_X + speedW + rowGap,
      644,
      soundW,
      40,
      0x37474f,
      0x455a64,
      'Sound: on',
      12,
      () => this.send({ cmd: 'toggleMute' }),
    );
    this.bestiaryBtn = this.makeButton(
      INNER_X + speedW + soundW + 2 * rowGap,
      644,
      bestW,
      40,
      0x37474f,
      0x455a64,
      'Bestiary',
      12,
      () => this.send({ cmd: 'toggleBestiary' }),
      'book',
    );
    this.pauseBtn = this.makeButton(
      INNER_X + speedW + soundW + bestW + 3 * rowGap,
      644,
      pauseW,
      40,
      0x37474f,
      0x455a64,
      '',
      12,
      () => this.send({ cmd: 'togglePause' }),
      'pause',
    );

    this.add
      .text(INNER_X, 696, '1-4 towers · Space wave · U up · S sell · E fuse\nB info · F speed · M mute · P pause · Esc cancel', {
        fontFamily: FONT,
        fontSize: '10px',
        color: '#4a5878',
        lineSpacing: 3,
      })
      .setOrigin(0, 0.5);

    // small ? button: opens the in-game help overlay by tap
    this.helpBtn = this.makeButton(
      INNER_X + INNER_W - 34,
      680,
      32,
      32,
      0x37474f,
      0x455a64,
      '?',
      16,
      () => this.send({ cmd: 'toggleHelp' }),
    );
  }

  /** The ability bar: one button per ability with a generated glyph, the gold
   *  cost, and a cooldown overlay that drains as the cooldown recovers.
   *  Shared by both layouts (portrait passes its supersample factor). */
  private buildAbilityBar(x: number, y: number, totalW: number, h: number, u: number): void {
    const gap = 8 * u;
    const n = ABILITY_ORDER.length;
    const w = (totalW - (n - 1) * gap) / n;
    ABILITY_ORDER.forEach((key, i) => {
      const def = ABILITIES[key];
      const bx = x + i * (w + gap);
      const bg = this.add
        .rectangle(bx + w / 2, y + h / 2, w, h, 0x1d2a44)
        .setStrokeStyle(2, 0x33456b)
        .setInteractive({ useHandCursor: true });
      const box = Math.min(h - 8 * u, h * 0.45);
      const pad = h * 0.1;
      const icon = this.add
        .image(bx + pad + box / 2, y + h / 2 - 7 * u, `icon-${key}`)
        .setScale(box / 22);
      const name = this.add
        .text(bx + pad + box + 6 * u, y + h * 0.32, def.name, {
          fontFamily: FONT,
          fontSize: `${Math.round(9.5 * u)}px`,
          fontStyle: 'bold',
          color: '#e3f2fd',
        })
        .setOrigin(0, 0.5);
      const cost = this.add
        .text(bx + pad + box + 6 * u, y + h * 0.72, `${def.cost}g`, {
          fontFamily: FONT,
          fontSize: `${Math.round(9.5 * u)}px`,
          fontStyle: 'bold',
          color: '#ffe082',
        })
        .setOrigin(0, 0.5);
      const cdRect = this.add
        .rectangle(bx + w / 2, y + h / 2, w, h, 0x0d1321, 0.68)
        .setVisible(false);
      const cdText = this.add
        .text(bx + w / 2, y + h / 2, '', {
          fontFamily: FONT,
          fontSize: `${Math.round(13 * u)}px`,
          fontStyle: 'bold',
          color: '#ffffff',
        })
        .setOrigin(0.5)
        .setVisible(false);

      bg.on('pointerover', () => {
        if (!bg.getData('disabled')) bg.setFillStyle(0x24345a);
      });
      bg.on('pointerout', () => bg.setFillStyle(0x1d2a44));
      bg.on('pointerdown', () => {
        sfx.unlock();
        sfx.click();
        this.send({ cmd: 'ability', ability: key });
      });

      this.abilityRefs.push({ key, bg, icon, name, cost, cdRect, cdText, fullW: w, fullH: h, cx: bx + w / 2, top: y });
    });
  }

  // ---- portrait bottom panel ---------------------------------------------------

  private buildPortraitPanel(): void {
    const p = this.portrait as PortraitLayout;
    const u = p.ss;

    this.add
      .rectangle(p.worldW / 2, p.panelTop + p.panelH / 2, p.worldW, p.panelH, 0x141c2e, 0.97)
      .setInteractive(); // swallow clicks aimed at the panel
    const edge = this.add.graphics();
    edge.lineStyle(2 * u, 0x2c3e5d, 1);
    edge.lineBetween(0, p.panelTop, p.worldW, p.panelTop);

    // stats row: gold / lives / wave in three even slots
    const slotW = p.contentW / 3;
    const iconScale = 1.05 * u;
    const statStyle = {
      fontFamily: FONT,
      fontSize: `${Math.round(19 * u)}px`,
      fontStyle: 'bold',
    };

    this.add.image(p.contentX + 14 * u, p.statsY, 'coin').setScale(iconScale);
    this.goldText = this.add.text(p.contentX + 30 * u, p.statsY, `${START_GOLD}`, {
      ...statStyle,
      color: '#ffe082',
    }).setOrigin(0, 0.5);

    this.add.image(p.contentX + slotW + 14 * u, p.statsY, 'heart').setScale(iconScale);
    this.livesText = this.add.text(p.contentX + slotW + 30 * u, p.statsY, '20', {
      ...statStyle,
      color: '#ef9a9a',
    }).setOrigin(0, 0.5);

    this.add.image(p.contentX + 2 * slotW + 14 * u, p.statsY, 'flag').setScale(iconScale);
    this.waveText = this.add.text(p.contentX + 2 * slotW + 30 * u, p.statsY, '0/20', {
      ...statStyle,
      color: '#90caf9',
    }).setOrigin(0, 0.5);

    // endless row: score (left) and persisted best (right)
    const star = this.add.image(p.contentX + 10 * u, p.endlessY, 'star').setScale(0.95 * u);
    this.scoreText = this.add.text(p.contentX + 26 * u, p.endlessY, '0', {
      fontFamily: FONT,
      fontSize: `${Math.round(14 * u)}px`,
      fontStyle: 'bold',
      color: '#ffe082',
    }).setOrigin(0, 0.5);
    this.scoreBox = this.add.container(0, 0, [star, this.scoreText]);
    this.scoreBox.setVisible(false);

    this.bestText = this.add.text(p.contentX + p.contentW, p.endlessY, '', {
      fontFamily: FONT,
      fontSize: `${Math.round(11.5 * u)}px`,
      fontStyle: 'bold',
      color: '#7986cb',
    }).setOrigin(1, 0.5);
    this.bestText.setVisible(false);
  }

  private buildPortraitCards(): void {
    const p = this.portrait as PortraitLayout;
    const u = p.ss;
    TOWER_ORDER.forEach((type, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = p.contentX + col * (p.cardW + p.cardGap);
      const y = p.cardsY + row * (p.cardH + p.cardGap);
      const def = TOWERS[type];

      const bg = this.add
        .rectangle(x + p.cardW / 2, y + p.cardH / 2, p.cardW, p.cardH, 0x1d2a44)
        .setStrokeStyle(2 * u, 0x33456b)
        .setInteractive({ useHandCursor: true });
      const icon = this.add
        .image(x + p.cardH * 0.44, y + p.cardH / 2, `turret-${type}`)
        .setScale(u);
      const name = this.add.text(x + p.cardH * 0.8, y + p.cardH * 0.34, def.name, {
        fontFamily: FONT,
        fontSize: `${Math.round(16.5 * u)}px`,
        fontStyle: 'bold',
        color: '#e3f2fd',
      }).setOrigin(0, 0.5);
      const cost = this.add
        .text(x + p.cardH * 0.8, y + p.cardH * 0.68, `${def.levels[0].cost}g`, {
          fontFamily: FONT,
          fontSize: `${Math.round(15 * u)}px`,
          fontStyle: 'bold',
          color: '#ffe082',
        })
        .setOrigin(0, 0.5);
      const hotkey = this.add.text(x + p.cardW - 10 * u, y + 11 * u, `${i + 1}`, {
        fontFamily: FONT,
        fontSize: `${Math.round(11 * u)}px`,
        color: '#5c6b8a',
      }).setOrigin(1, 0.5);

      bg.on('pointerover', () => {
        if (!bg.getData('disabled')) bg.setFillStyle(0x24345a);
      });
      bg.on('pointerout', () => {
        if (!bg.getData('selected')) bg.setFillStyle(0x1d2a44);
      });
      bg.on('pointerdown', () => {
        sfx.unlock();
        sfx.click();
        this.send({ cmd: 'selectType', tower: type });
      });

      this.cards.push({ type, bg, icon, name, cost, hotkey });
    });
  }

  private buildPortraitInfo(): void {
    const p = this.portrait as PortraitLayout;
    const u = p.ss;
    const x0 = p.contentX;
    const w = p.contentW;
    const y0 = p.infoY;

    // default hint
    this.hintBox = this.add
      .text(
        x0 + w / 2,
        y0 + p.infoH / 2,
        'Pick a tower to build,\nor tap a built tower\nto upgrade or sell it.',
        {
          fontFamily: FONT,
          fontSize: `${Math.round(13.5 * u)}px`,
          color: '#8fa1c0',
          align: 'center',
          lineSpacing: 4 * u,
        },
      )
      .setOrigin(0.5);

    // placing box
    this.placeName = this.add.text(x0, y0, '', {
      fontFamily: FONT,
      fontSize: `${Math.round(16.5 * u)}px`,
      fontStyle: 'bold',
      color: '#e3f2fd',
    });
    this.placeCost = this.add.text(x0 + w, y0, '', {
      fontFamily: FONT,
      fontSize: `${Math.round(15 * u)}px`,
      fontStyle: 'bold',
      color: '#ffe082',
    }).setOrigin(1, 0);
    this.placeDesc = this.add.text(x0, y0 + 26 * u, '', {
      fontFamily: FONT,
      fontSize: `${Math.round(12.5 * u)}px`,
      color: '#8fa1c0',
      wordWrap: { width: w },
      lineSpacing: 3 * u,
    });
    // tap-only cancel path: Cancel button pinned bottom-right of the info
    // slot, with the hint text centered beside it
    const cancelW = 88 * u;
    const cancelH = (p.compact ? 40 : 44) * u;
    const cancelBtn = this.makeButton(
      x0 + w - cancelW,
      y0 + p.infoH - cancelH - 2 * u,
      cancelW,
      cancelH,
      0x37474f,
      0x455a64,
      'Cancel',
      Math.round(12.5 * u),
      () => this.send({ cmd: 'deselect' }),
    );
    const placeHint = this.add.text(
      x0,
      y0 + p.infoH - cancelH / 2 - 2 * u,
      'Tap or drag onto a grass tile.\nRetap the card or tap Cancel.',
      {
        fontFamily: FONT,
        fontSize: `${Math.round(11.5 * u)}px`,
        color: '#5c6b8a',
        lineSpacing: 3 * u,
        wordWrap: { width: w - cancelW - 10 * u },
      },
    ).setOrigin(0, 0.5);
    this.placeHint = placeHint;
    this.placeBox = this.add.container(0, 0, [
      this.placeName,
      this.placeCost,
      this.placeDesc,
      placeHint,
      cancelBtn.rect,
      cancelBtn.text,
    ]);
    this.placeBox.setVisible(false);

    // selected-tower box (kills inline with the title to save vertical space)
    this.towerTitle = this.add.text(x0, y0, '', {
      fontFamily: FONT,
      fontSize: `${Math.round(15.5 * u)}px`,
      fontStyle: 'bold',
      color: '#e3f2fd',
    });
    this.towerKills = this.add.text(x0 + w, y0 + 2 * u, '', {
      fontFamily: FONT,
      fontSize: `${Math.round(11.5 * u)}px`,
      color: '#7986cb',
    }).setOrigin(1, 0);
    this.towerStats = this.add.text(x0, y0 + 24 * u, '', {
      fontFamily: FONT,
      fontSize: `${Math.round(12 * u)}px`,
      color: '#b0bec5',
      lineSpacing: 4 * u,
    });

    const btnH = (p.compact ? 40 : 44) * u;
    const btnY = y0 + p.infoH - btnH;
    const upW = w * 0.62;
    this.upgradeBtn = this.makeButton(
      x0,
      btnY,
      upW,
      btnH,
      0x2e7d32,
      0x388e3c,
      'Upgrade',
      Math.round(14.5 * u),
      () => this.send({ cmd: 'upgrade' }),
    );
    // fusion action: takes the upgrade button's slot for max-level base towers
    this.fuseBtn = this.makeButton(
      x0,
      btnY,
      upW,
      btnH,
      0x6a1b9a,
      0x7b1fa2,
      'Fuse',
      Math.round(13.5 * u),
      () => this.send({ cmd: 'fuse' }),
    );
    this.fuseBtn.rect.setVisible(false);
    this.fuseBtn.text.setVisible(false);
    this.sellBtn = this.makeButton(
      x0 + upW + 8 * u,
      btnY,
      w - upW - 8 * u,
      btnH,
      0xb34700,
      0xc85500,
      'Sell',
      Math.round(13.5 * u),
      () => this.send({ cmd: 'sell' }),
    );

    this.towerBox = this.add.container(0, 0, [
      this.towerTitle,
      this.towerStats,
      this.towerKills,
      this.upgradeBtn.rect,
      this.upgradeBtn.text,
      this.fuseBtn.rect,
      this.fuseBtn.text,
      this.sellBtn.rect,
      this.sellBtn.text,
    ]);
    this.towerBox.setVisible(false);

    // mutant intel readout: one compact line pinned to the bottom of the slot
    this.intelBody = this.add.text(
      x0 + w / 2,
      y0 + p.infoH - 4 * u,
      '',
      {
        fontFamily: FONT,
        fontSize: `${Math.round(11.5 * u)}px`,
        fontStyle: 'bold',
        color: '#b0bec5',
        align: 'center',
        wordWrap: { width: w },
      },
    ).setOrigin(0.5, 1);
    this.intelBox = this.add.container(0, 0, [this.intelBody]);
    this.intelBox.setVisible(false);

    // stacked-wave indicator pinned to the info slot (mutually exclusive with
    // the build-phase mutant intel line: one lives in build, one in combat)
    this.stackText = this.add
      .text(
        x0 + w / 2,
        y0 + p.infoH - 4 * u,
        '',
        {
          fontFamily: FONT,
          fontSize: `${Math.round(11.5 * u)}px`,
          fontStyle: 'bold',
          color: '#ffab40',
          align: 'center',
          wordWrap: { width: w },
        },
      )
      .setOrigin(0.5, 1);
    this.stackText.setVisible(false);
  }

  private buildPortraitControls(): void {
    const p = this.portrait as PortraitLayout;
    const u = p.ss;
    this.waveBtn = this.makeButton(
      p.contentX,
      p.waveY,
      p.contentW,
      p.waveH,
      0x1565c0,
      0x1976d2,
      'Start Wave',
      Math.round(17 * u),
      () => this.send({ cmd: 'startWave' }),
    );
    // ability bar: Meteor / Glacial Call / Overcharge (thumb-reachable row)
    this.buildAbilityBar(p.contentX, p.abY, p.contentW, p.abH, u);
    // bottom control row: speed / mute / bestiary / pause — four tap targets,
    // the pause button a square icon-only glyph at the right end (thumb side)
    const pauseW = p.smH;
    const rowGap = p.gap;
    const textW = (p.contentW - pauseW - 3 * rowGap) / 3;
    this.speedBtn = this.makeButton(
      p.contentX,
      p.smY,
      textW,
      p.smH,
      0x37474f,
      0x455a64,
      'Speed 1x',
      Math.round(13 * u),
      () => this.send({ cmd: 'toggleSpeed' }),
    );
    this.muteBtn = this.makeButton(
      p.contentX + textW + rowGap,
      p.smY,
      textW,
      p.smH,
      0x37474f,
      0x455a64,
      'Sound: on',
      Math.round(13 * u),
      () => this.send({ cmd: 'toggleMute' }),
    );
    this.bestiaryBtn = this.makeButton(
      p.contentX + 2 * (textW + rowGap),
      p.smY,
      textW,
      p.smH,
      0x37474f,
      0x455a64,
      'Bestiary',
      Math.round(13 * u),
      () => this.send({ cmd: 'toggleBestiary' }),
      'book',
    );
    this.pauseBtn = this.makeButton(
      p.contentX + 3 * (textW + rowGap),
      p.smY,
      pauseW,
      pauseW,
      0x37474f,
      0x455a64,
      '',
      Math.round(13 * u),
      () => this.send({ cmd: 'togglePause' }),
      'pause',
    );

    // key-hint line (compact, both rows) + the small ? help button beside it
    this.add
      .text(p.contentX, p.hintY, '1-4 build · Space wave · U up · S sell\nE fuse · P pause · B info · F speed · M mute', {
        fontFamily: FONT,
        fontSize: `${Math.round(10.5 * u)}px`,
        color: '#4a5878',
        lineSpacing: 3 * u,
      })
      .setOrigin(0, 0.5);
    const helpW = 38 * u;
    this.helpBtn = this.makeButton(
      p.contentX + p.contentW - helpW,
      p.hintY - helpW / 2,
      helpW,
      helpW,
      0x37474f,
      0x455a64,
      '?',
      Math.round(19 * u),
      () => this.send({ cmd: 'toggleHelp' }),
    );
  }

  private buildOverlay(): void {
    const p = this.portrait;
    const W = p ? p.worldW : GAME_W;
    const H = p ? p.worldH : GAME_H;
    const u = p ? p.ss : 1;

    const dim = this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.72);
    const titleY = p ? H * 0.34 : 270;
    // sub-text grows downward from here (origin top) so long record lists
    // never ride up into the title
    const subY = p ? titleY + 34 * u : 320;
    this.overlayTitle = this.add
      .text(W / 2, titleY, '', {
        fontFamily: FONT,
        fontSize: `${Math.round((p ? 44 : 58) * u)}px`,
        fontStyle: 'bold',
        color: '#ffd54f',
        stroke: '#000000',
        strokeThickness: p ? Math.round(6 * u) : 8,
      })
      .setOrigin(0.5);
    const subStyle: Phaser.Types.GameObjects.Text.TextStyle = {
      fontFamily: FONT,
      fontSize: `${Math.round((p ? 16 : 20) * u)}px`,
      color: '#cfd8dc',
      align: 'center',
    };
    if (p) subStyle.wordWrap = { width: W - 64 * u };
    this.overlaySub = this.add.text(W / 2, subY, '', subStyle).setOrigin(0.5, 0);

    let btnW: number;
    let btnH: number;
    let btnFont: number;
    let againX: number;
    let againY: number;
    let menuX: number;
    let menuY: number;
    if (p) {
      btnH = Math.round(54 * u);
      btnFont = Math.round(17 * u);
      if (W / u >= 520) {
        btnW = Math.round(210 * u);
        const gap = 16 * u;
        againX = W / 2 - btnW - gap / 2;
        menuX = W / 2 + gap / 2;
        againY = titleY + 164 * u;
        menuY = againY;
      } else {
        btnW = Math.min(Math.round(300 * u), W - Math.round(72 * u));
        againX = W / 2 - btnW / 2;
        menuX = againX;
        againY = titleY + 150 * u;
        menuY = againY + btnH + Math.round(12 * u);
      }
    } else {
      btnW = 220;
      btnH = 56;
      btnFont = 20;
      againX = GAME_W / 2 - 236;
      menuX = GAME_W / 2 + 16;
      againY = 470;
      menuY = 470;
    }
    const again = this.makeButton(
      againX,
      againY,
      btnW,
      btnH,
      0x1565c0,
      0x1976d2,
      'Play Again',
      btnFont,
      () => this.send({ cmd: 'restart' }),
    );
    const menu = this.makeButton(
      menuX,
      menuY,
      btnW,
      btnH,
      0x455a64,
      0x546e7a,
      'Mode Select',
      btnFont,
      () => this.send({ cmd: 'menu' }),
    );
    this.overlay = this.add
      .container(0, 0, [
        dim,
        this.overlayTitle,
        this.overlaySub,
        again.rect,
        again.text,
        menu.rect,
        menu.text,
      ])
      .setDepth(100);
    this.overlay.setVisible(false);
  }

  // ---- bestiary overlay ---------------------------------------------------------

  /**
   * Full-screen bestiary (B key): every base enemy plus every mutant variant,
   * with stats read live from the game's own ENEMIES/MUTANTS definitions and a
   * one-line behavior note. Purely informational — it never pauses the game.
   */
  private buildBestiary(): void {
    const p = this.portrait;
    const W = p ? p.worldW : GAME_W;
    const H = p ? p.worldH : GAME_H;
    const u = p ? p.ss : 1;
    // the panel now covers enemies + mutants + evolutions (12 rows); row
    // height flexes so everything fits even on short portrait screens
    const panelH = p ? Math.min(660 * u, H - 24 * u) : 660 * u;
    const rowH = Math.min(40 * u, (panelH - 200 * u) / 12);
    const panelW = Math.min(880 * u, W - 16 * u);
    const x0 = W / 2 - panelW / 2;
    const y0 = H / 2 - panelH / 2;
    const iconX = x0 + (p ? 30 : 44) * u;
    const textX = x0 + (p ? 54 : 78) * u;
    const textW = x0 + panelW - 24 * u - textX;

    const objs: Phaser.GameObjects.GameObject[] = [
      // interactive dim: swallows taps so nothing behind the overlay reacts
      // while it is open (the battle itself keeps running)
      this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.78).setInteractive(),
      this.add
        .rectangle(W / 2, H / 2, panelW, panelH, 0x141c2e, 0.98)
        .setStrokeStyle(2 * u, 0x2c3e5d),
    ];

    const addText = (
      x: number,
      y: number,
      str: string,
      size: number,
      color: string,
      opts: { bold?: boolean; originX?: number; wrap?: boolean } = {},
    ): Phaser.GameObjects.Text => {
      const style: Phaser.Types.GameObjects.Text.TextStyle = {
        fontFamily: FONT,
        fontSize: `${Math.round(size * u)}px`,
        color,
      };
      if (opts.bold) style.fontStyle = 'bold';
      if (opts.wrap) style.wordWrap = { width: textW };
      const t = this.add.text(x, y, str, style);
      t.setOrigin(opts.originX ?? 0, 0);
      objs.push(t);
      return t;
    };

    // title + close hint (the hint is reworded while the game is paused)
    addText(W / 2, y0 + 18 * u, 'BESTIARY', 26, '#ffd54f', { bold: true, originX: 0.5 });
    this.bestiarySub = addText(
      W / 2,
      y0 + 48 * u,
      '× / B / Esc closes · fight keeps running',
      11.5,
      '#8fa1c0',
      { originX: 0.5 },
    );

    // visible × close button (≥44px touch target), same close path as B/Esc
    const closeSize = 44 * u;
    const closeBtn = this.makeButton(
      x0 + panelW - closeSize - 10 * u,
      y0 + 10 * u,
      closeSize,
      closeSize,
      0x37474f,
      0x455a64,
      '×',
      Math.round(26 * u),
      () => this.send({ cmd: 'toggleBestiary' }),
    );
    objs.push(closeBtn.rect, closeBtn.text);

    let y = y0 + 74 * u;
    addText(x0 + 24 * u, y, 'ENEMIES', 12, '#7986cb', { bold: true });
    y += 18 * u;

    // base enemies: stats straight from the ENEMIES definitions; the display
    // name/note are theme-aware (cat names under the cat theme)
    for (const type of ENEMY_ORDER) {
      const def = ENEMIES[type];
      const disp = enemyDisplay(type);
      const src = this.textures.get(def.texture).getSourceImage();
      const iconScale = ((p ? 26 : 36) * u) / Math.max(src.width, src.height);
      objs.push(
        this.add.image(iconX, y + rowH / 2, def.texture).setScale(iconScale),
      );
      const stats = p
        ? `HP ${def.hp} · Spd ${def.speed} · Arm ${def.armor} · +${def.gold}g`
        : `HP ${def.hp} · Speed ${def.speed} · Armor ${def.armor} · +${def.gold}g · ${def.livesCost} ${def.livesCost === 1 ? 'life' : 'lives'}`;
      if (p) {
        addText(textX, y + 2 * u, `${disp.name} — ${stats}`, 11.5, '#e3f2fd', { wrap: true });
        addText(textX, y + 20 * u, disp.desc, 10.5, '#8fa1c0', { wrap: true });
      } else {
        addText(textX, y + 3 * u, disp.name, 15, '#e3f2fd', { bold: true });
        addText(textX + 140 * u, y + 6 * u, stats, 12.5, '#b0bec5');
        addText(textX, y + 26 * u, disp.desc, 11.5, '#8fa1c0', { wrap: true });
      }
      y += rowH;
    }

    // mutant variants: modifiers straight from the MUTANTS definitions
    addText(
      x0 + 24 * u,
      y + 6 * u,
      'MUTANT INVADERS · any enemy can arrive mutated',
      12,
      '#ce93d8',
      { bold: true },
    );
    y += 24 * u;
    for (const kind of MUTANT_ORDER) {
      const def = MUTANTS[kind];
      const src = this.textures.get(`badge-${kind}`).getSourceImage();
      const iconScale = ((p ? 20 : 26) * u) / Math.max(src.width, src.height);
      objs.push(
        this.add.image(iconX, y + rowH / 2, `badge-${kind}`).setScale(iconScale),
      );
      const tintHex = `#${def.tint.toString(16).padStart(6, '0')}`;
      const mods = p
        ? `HP ×${def.hpMul} · Spd ×${def.speedMul} · Arm +${def.armorAdd}`
        : `HP ×${def.hpMul} · Speed ×${def.speedMul} · Armor +${def.armorAdd}`;
      const split =
        def.splitHpFrac > 0
          ? ` · splits into 2 at ${Math.round(def.splitHpFrac * 100)}% HP`
          : '';
      if (p) {
        // narrow panel: keep the stats line short and fold the split detail
        // into the note line so nothing wraps into the next row
        const splitNote =
          def.splitHpFrac > 0 ? ` (2 × ${Math.round(def.splitHpFrac * 100)}% HP)` : '';
        addText(textX, y + 2 * u, `${def.name} — ${mods}`, 11.5, tintHex, {
          bold: true,
          wrap: true,
        });
        addText(textX, y + 20 * u, def.desc + splitNote, 10.5, '#8fa1c0', { wrap: true });
      } else {
        addText(textX, y + 3 * u, def.name, 15, tintHex, { bold: true });
        addText(textX + 140 * u, y + 6 * u, `${mods}${split}`, 12.5, '#b0bec5');
        addText(textX, y + 26 * u, def.desc, 11.5, '#8fa1c0', { wrap: true });
      }
      y += rowH;
    }

    // evolved forms: fusion fourth forms. Locked rows show as "???" until the
    // evolution has been fused in any run (discovered state persists).
    addText(
      x0 + 24 * u,
      y + 6 * u,
      'EVOLUTIONS · fuse two max-level towers of the same type',
      12,
      '#ffd54f',
      { bold: true },
    );
    y += 24 * u;
    for (const kind of EVOLVED_ORDER) {
      const src = this.textures.get(`turret-${kind}`).getSourceImage();
      const iconScale = ((p ? 24 : 30) * u) / Math.max(src.width, src.height);
      const icon = this.add.image(iconX, y + rowH / 2, `turret-${kind}`).setScale(iconScale);
      objs.push(icon);
      if (p) {
        const line1 = addText(textX, y + 2 * u, '???', 11.5, '#e3f2fd', {
          bold: true,
          wrap: true,
        });
        const line2 = addText(textX, y + 20 * u, '', 10.5, '#8fa1c0', { wrap: true });
        this.evoRows.push({ icon, line1, line2 });
      } else {
        const line1 = addText(textX, y + 3 * u, '???', 15, '#e3f2fd', { bold: true });
        const stats = addText(textX + 140 * u, y + 6 * u, '', 12.5, '#b0bec5');
        const line2 = addText(textX, y + 26 * u, '', 11.5, '#8fa1c0', { wrap: true });
        this.evoRows.push({ icon, line1, line2, stats });
      }
      y += rowH;
    }

    addText(
      W / 2,
      y0 + panelH - 22 * u,
      'Stats are base values — HP and speed scale with the wave on the field',
      10.5,
      '#5c6b8a',
      { originX: 0.5 },
    );

    this.addBestiaryPaws(objs);

    this.bestiaryBox = this.add.container(0, 0, objs).setDepth(110);
    this.bestiaryBox.setVisible(false);
  }

  /** Subtle paw-print accents in the bestiary panel corners (cat theme only;
   *  the shared UI icons themselves stay unchanged across themes). */
  private addBestiaryPaws(objs: Phaser.GameObjects.GameObject[]): void {
    if (loadTheme() !== 'cat') return;
    const p = this.portrait;
    const u = p ? p.ss : 1;
    const W = p ? p.worldW : GAME_W;
    const H = p ? p.worldH : GAME_H;
    const panelH = p ? Math.min(660 * u, H - 24 * u) : 660 * u;
    const panelW = Math.min(880 * u, W - 16 * u);
    const x0 = W / 2 - panelW / 2;
    const y0 = H / 2 - panelH / 2;
    const pg = this.add.graphics();
    const paw = (px: number, py: number, s: number): void => {
      pg.fillStyle(0x2c3e5d, 0.9);
      pg.fillEllipse(px, py + 3 * s, 9 * s, 7 * s);
      pg.fillCircle(px - 4.5 * s, py - 3 * s, 2 * s);
      pg.fillCircle(px, py - 4.5 * s, 2 * s);
      pg.fillCircle(px + 4.5 * s, py - 3 * s, 2 * s);
    };
    paw(x0 + 24 * u, y0 + panelH - 26 * u, u);
    paw(x0 + panelW - 24 * u, y0 + panelH - 26 * u, u);
    objs.push(pg);
  }

  // ---- in-game help overlay ----------------------------------------------------

  /**
   * "How to Play" overlay: the game's depth (stacked waves, fusion,
   * abilities, pause & records) adapted from the README into short scannable
   * sections. Scrollable when it overflows; closes via ×, Esc or B.
   */
  private buildHelp(): void {
    const p = this.portrait;
    const W = p ? p.worldW : GAME_W;
    const H = p ? p.worldH : GAME_H;
    const u = p ? p.ss : 1;
    this.helpBox = buildHelpOverlay({
      scene: this,
      W,
      H,
      u,
      note: '× / Esc / B closes · fight keeps running',
      onClose: () => this.send({ cmd: 'toggleHelp' }),
    });
  }

  // ---- pause overlay -----------------------------------------------------------

  /**
   * PAUSED overlay: a clear frozen-game state with a large touch-friendly
   * Resume button. Sits at depth 90 — above the HUD controls, below the
   * bestiary (110), so the bestiary stays readable on top of it. The dim is
   * deliberately non-interactive: the pause button, the bestiary button and
   * the keyboard (P / B / Esc) keep working while paused, and board taps are
   * blocked by the Game scene's own paused guard.
   */
  private buildPauseOverlay(): void {
    const p = this.portrait;
    const W = p ? p.worldW : GAME_W;
    const H = p ? p.worldH : GAME_H;
    const u = p ? p.ss : 1;

    const dim = this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.66);
    // portrait: keep the overlay inside the board area above the bottom panel
    const titleY = p ? p.panelTop * 0.4 : 290;
    const title = this.add
      .text(W / 2, titleY, 'PAUSED', {
        fontFamily: FONT,
        fontSize: `${Math.round((p ? 46 : 64) * u)}px`,
        fontStyle: 'bold',
        color: '#ffd54f',
        stroke: '#000000',
        strokeThickness: p ? Math.round(6 * u) : 8,
      })
      .setOrigin(0.5);
    const subText = p
      ? 'The battle is frozen — take your time.\nResume with the button or the pause button.'
      : 'The battle is frozen — take your time.\nResume with the button, P, or the pause button.';
    const sub = this.add
      .text(W / 2, titleY + 64 * u, subText, {
        fontFamily: FONT,
        fontSize: `${Math.round((p ? 14.5 : 17) * u)}px`,
        color: '#cfd8dc',
        align: 'center',
        lineSpacing: 4 * u,
      })
      .setOrigin(0.5);

    let btnW: number;
    let btnH: number;
    let btnFont: number;
    if (p) {
      btnW = Math.min(Math.round(280 * u), W - Math.round(64 * u));
      btnH = Math.round(54 * u);
      btnFont = Math.round(17 * u);
    } else {
      btnW = 240;
      btnH = 56;
      btnFont = 20;
    }
    const resume = this.makeButton(
      W / 2 - btnW / 2,
      titleY + (p ? 100 : 116) * u,
      btnW,
      btnH,
      0x2e7d32,
      0x388e3c,
      'Resume',
      btnFont,
      () => this.send({ cmd: 'togglePause' }),
      'play',
    );

    const objs: Phaser.GameObjects.GameObject[] = [
      dim,
      title,
      sub,
      resume.rect,
      resume.text,
    ];
    if (resume.icon) objs.push(resume.icon);
    this.pauseBox = this.add.container(0, 0, objs).setDepth(90);
    this.pauseBox.setVisible(false);
  }

  private makeButton(
    x: number,
    y: number,
    w: number,
    h: number,
    fill: number,
    hoverFill: number,
    label: string,
    fontSize: number,
    cb: () => void,
    iconKey?: string,
  ): ButtonRef {
    const rect = this.add
      .rectangle(x + w / 2, y + h / 2, w, h, fill)
      .setStrokeStyle(2, 0x0d1321)
      .setInteractive({ useHandCursor: true });

    // optional generated-art glyph left of the label; the label centers in
    // whatever space remains. An empty label makes it an icon-only button
    // with the glyph centered in the whole button. Sizes scale with the
    // button so the portrait supersampled layout keeps proportions.
    let icon: Phaser.GameObjects.Image | null = null;
    let textX = x + w / 2;
    if (iconKey) {
      const src = this.textures.get(iconKey).getSourceImage();
      const box = Math.min(h - 10, h * 0.55);
      const pad = h * 0.14;
      const iconX = label === '' ? x + w / 2 : x + pad + box / 2;
      icon = this.add
        .image(iconX, y + h / 2, iconKey)
        .setScale(box / Math.max(src.width, src.height));
      if (label !== '') textX = x + (w + pad + box) / 2;
    }

    const text = this.add
      .text(textX, y + h / 2, label, {
        fontFamily: FONT,
        fontSize: `${fontSize}px`,
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5);

    let enabled = true;
    rect.on('pointerover', () => {
      if (enabled) rect.setFillStyle(hoverFill);
    });
    rect.on('pointerout', () => {
      if (enabled) rect.setFillStyle(fill);
    });
    rect.on('pointerdown', () => {
      if (!enabled) return;
      sfx.unlock();
      sfx.click();
      cb();
    });

    return {
      rect,
      text,
      icon: icon ?? undefined,
      setEnabled(v: boolean): void {
        enabled = v;
        rect.setData('disabled', !v);
        rect.setFillStyle(v ? fill : 0x263244);
        text.setAlpha(v ? 1 : 0.45);
        icon?.setAlpha(v ? 1 : 0.45);
        if (v) rect.setFillStyle(fill);
      },
      setLabel(s: string): void {
        text.setText(s);
      },
    };
  }

  // ---- state application -------------------------------------------------------

  private applyState(s: HudState): void {
    this.goldText.setText(`${s.gold}`);
    this.livesText.setText(`${s.lives}`);
    const endless = s.mode === 'endless';
    this.waveText.setText(endless ? `${s.wave}/∞` : `${s.wave}/${s.totalWaves}`);
    this.scoreBox.setVisible(endless);
    const rec = s.records;
    const hasRec = rec.bestWave > 0 || rec.bestScore > 0;
    this.bestText.setVisible(endless && hasRec);
    if (endless) {
      this.scoreText.setText(s.score.toLocaleString());
      if (hasRec) {
        this.bestText.setText(`BEST  W${rec.bestWave} · ${rec.bestScore.toLocaleString()}`);
      }
    }

    // tower cards
    for (const card of this.cards) {
      const def = TOWERS[card.type];
      const affordable = s.gold >= def.levels[0].cost;
      const selected = s.placing === card.type;
      card.bg.setData('selected', selected);
      card.bg.setStrokeStyle(2, selected ? 0xffd54f : 0x33456b);
      card.bg.setFillStyle(selected ? 0x2a3a63 : 0x1d2a44);
      card.cost.setColor(affordable ? '#ffe082' : '#ef5350');
      const alpha = affordable ? 1 : 0.55;
      card.icon.setAlpha(alpha);
      card.name.setAlpha(alpha);
      card.cost.setAlpha(alpha);
    }

    // info area: placement, fusion mode, and the selected-tower panel share
    // the slot (fusion mode takes it over while a source tower is chosen)
    const placing = s.placing !== null;
    const hasSel = s.selected !== null;
    const fusing = s.fusion !== null;
    this.hintBox.setVisible(!placing && !hasSel && !fusing);
    this.placeBox.setVisible((placing && !hasSel) || fusing);
    this.towerBox.setVisible(hasSel && !fusing);

    // mutant intel readout (build phase, shown while the info area is idle)
    const showIntel =
      !placing && !hasSel && !fusing && s.phase === 'build' && s.nextMutants.length > 0;
    this.intelBox.setVisible(showIntel);
    if (showIntel) {
      const parts = s.nextMutants.map((m) => `${MUTANTS[m.kind].name} ×${m.count}`);
      this.intelBody.setText(
        this.portrait ? `MUTANT INTEL: ${parts.join(' · ')}` : parts.join('  ·  '),
      );
    }

    if (fusing && s.fusion) {
      const f = s.fusion;
      this.placeName.setText(`FUSE · ${f.name}`);
      this.placeCost.setText(`${f.cost}g`);
      this.placeDesc.setText(
        this.portrait
          ? `Tap the highlighted tower — another max-level ${f.name} — to fuse both into an evolved form.`
          : `Tap the highlighted tower — another max-level ${f.name} — to fuse both halves into an evolved fourth form. The first tower's tile is freed.`,
      );
      this.placeHint.setText(
        this.portrait
          ? 'Tap the glowing partner tower.\nOr tap Cancel.'
          : 'Tap the glowing partner tower.\nTap Cancel, right-click,\nor Esc to stop.',
      );
    } else if (placing && s.placing) {
      const def = TOWERS[s.placing];
      this.placeName.setText(def.name);
      this.placeCost.setText(`${def.levels[0].cost}g`);
      this.placeDesc.setText(def.desc);
      this.placeHint.setText(
        this.portrait
          ? 'Tap or drag onto a grass tile.\nRetap the card or tap Cancel.'
          : 'Tap or drag onto a grass tile.\nRetap the card, tap Cancel,\nright-click, or Esc.',
      );
    }

    if (hasSel && s.selected) {
      const sel = s.selected;
      this.towerTitle.setText(
        sel.evolved ? `${sel.name}  ·  EVOLVED` : `${sel.name}  ·  Lv ${sel.level}/${sel.maxLevel}`,
      );
      let stats: string;
      if (this.portrait) {
        // compact format for the narrow bottom panel
        stats = `Damage ${sel.damage} · Range ${sel.range} · ${sel.rate}/s`;
        if (sel.splash) stats += `\nSplash ${sel.splash}`;
        if (sel.slow) stats += `\nSlow ${Math.round(sel.slow * 100)}% / ${sel.slowDur}s`;
      } else {
        stats = `Damage ${sel.damage}    Range ${sel.range}\nRate ${sel.rate}/s`;
        if (sel.splash) stats += `\nSplash radius ${sel.splash}`;
        if (sel.slow) {
          stats += `\nSlow ${Math.round(sel.slow * 100)}% for ${sel.slowDur}s`;
        }
      }
      if (sel.special) stats += `\n${sel.special}`;
      this.towerStats.setText(stats);
      this.towerKills.setText(`Kills: ${sel.kills}`);
      // fusion takes the upgrade button's slot for max-level base towers;
      // evolved forms have no further upgrades at all
      const showFuse = sel.canFuse;
      this.fuseBtn.rect.setVisible(showFuse);
      this.fuseBtn.text.setVisible(showFuse);
      this.upgradeBtn.rect.setVisible(!showFuse);
      this.upgradeBtn.text.setVisible(!showFuse);
      if (showFuse) {
        const fuseCost = sel.fuseCost ?? 0;
        this.fuseBtn.setLabel(
          sel.hasFusePair ? `Fuse  ${fuseCost}g` : `Fuse — need max ${TOWERS[sel.type as TowerType].name}`,
        );
        this.fuseBtn.setEnabled(sel.hasFusePair && s.gold >= fuseCost);
      } else if (sel.evolved) {
        this.upgradeBtn.setLabel('Fused form');
        this.upgradeBtn.setEnabled(false);
      } else if (sel.upgradeCost === null) {
        this.upgradeBtn.setLabel('Max level');
        this.upgradeBtn.setEnabled(false);
      } else {
        this.upgradeBtn.setLabel(`Upgrade  ${sel.upgradeCost}g`);
        this.upgradeBtn.setEnabled(s.gold >= sel.upgradeCost);
      }
      this.sellBtn.setLabel(`Sell  +${sel.sellValue}g`);
    }

    this.applyAbilities(s);
    this.applyEvolutions(s);

    // stacked-wave indicator: live wave count + the bonus they pay
    const stacked = s.activeWaves >= 2;
    this.stackText.setVisible(stacked);
    if (stacked) {
      this.stackText.setText(`×${s.activeWaves} WAVES LIVE · +${s.stackBonusPct}% GOLD`);
    }

    // wave button (and the bestiary/pause buttons: hidden on the end screen,
    // like the other in-run controls)
    const over = s.phase === 'won' || s.phase === 'lost';
    this.waveBtn.rect.setVisible(!over);
    this.waveBtn.text.setVisible(!over);
    this.bestiaryBtn.rect.setVisible(!over);
    this.bestiaryBtn.text.setVisible(!over);
    this.bestiaryBtn.icon?.setVisible(!over);
    this.pauseBtn.rect.setVisible(!over);
    this.pauseBtn.icon?.setVisible(!over);
    this.helpBtn.rect.setVisible(!over);
    this.helpBtn.text.setVisible(!over);
    if (!over) {
      if (s.phase === 'wave') {
        // stacking: another wave can be summoned in parallel for bonus gold
        const canStack = s.mode === 'endless' || s.wave < s.totalWaves;
        if (canStack) {
          const nextPct = Math.round(s.activeWaves * STACK_BONUS_PER_WAVE * 100);
          this.waveBtn.setLabel(`Stack Wave ${s.wave + 1}  +${nextPct}% gold`);
          this.waveBtn.setEnabled(true);
        } else {
          this.waveBtn.setLabel(`Wave ${s.wave} — incoming…`);
          this.waveBtn.setEnabled(false);
        }
      } else if (s.countdown !== null) {
        this.waveBtn.setLabel(`Start Wave ${s.wave + 1}  (${s.countdown}s)`);
        this.waveBtn.setEnabled(true);
      } else {
        this.waveBtn.setLabel(`Start Wave ${s.wave + 1}`);
        this.waveBtn.setEnabled(true);
      }
    }

    this.speedBtn.setLabel(`Speed ${s.speed}x`);
    this.muteBtn.setLabel(`Sound: ${s.muted ? 'off' : 'on'}`);

    // bestiary overlay: usable while paused too, on top of the pause screen
    this.bestiaryBox.setVisible(s.bestiary);
    // in-game help overlay (depth 120: above the bestiary and the end screen)
    this.helpBox.setVisible(s.help);
    this.bestiarySub.setText(
      s.paused
        ? '× / B / Esc closes · game is paused'
        : '× / B / Esc closes · fight keeps running',
    );

    // pause overlay + pause button (the glyph flips to play while paused)
    this.pauseBox.setVisible(s.paused && !over);
    const glyph = s.paused ? 'play' : 'pause';
    if (this.pauseGlyph !== glyph) {
      this.pauseGlyph = glyph;
      this.pauseBtn.icon?.setTexture(glyph);
    }

    // end overlay
    this.overlay.setVisible(over);
    if (over) {
      if (s.phase === 'won') {
        this.overlayTitle.setText('VICTORY!');
        this.overlayTitle.setColor('#ffd54f');
        const lines = [
          `All ${s.totalWaves} waves cleared with ${s.lives} lives to spare.`,
        ];
        if (s.recordLines.length > 0) {
          lines.push('', 'NEW RECORD!', ...s.recordLines);
        }
        this.overlaySub.setText(lines.join('\n'));
      } else if (s.mode === 'endless') {
        this.overlayTitle.setText('GAME OVER');
        this.overlayTitle.setColor('#ef5350');
        const lines = [
          `You held the line to wave ${s.wave} with a score of ${s.score.toLocaleString()}.`,
        ];
        if (s.recordLines.length > 0) {
          lines.push('', 'NEW RECORD!', ...s.recordLines);
        } else if (rec.bestWave > 0 || rec.bestScore > 0) {
          lines.push(
            `Best record: wave ${rec.bestWave} · ${rec.bestScore.toLocaleString()} pts`,
          );
        }
        this.overlaySub.setText(lines.join('\n'));
      } else {
        this.overlayTitle.setText('DEFEATED');
        this.overlayTitle.setColor('#ef5350');
        this.overlaySub.setText(`The enemies broke through on wave ${s.wave}.`);
      }
    }
  }

  /** Ability bar refresh: cost affordability, cooldown overlay + countdown,
   *  and the meteor-aiming / overcharge-active highlight strokes. */
  private applyAbilities(s: HudState): void {
    const over = s.phase === 'won' || s.phase === 'lost';
    for (const ref of this.abilityRefs) {
      const a = s.abilities[ref.key];
      const cooling = a.cooldownLeft > 0;
      const afford = s.gold >= a.cost;
      const dim = cooling || !afford;
      // the ability bar retires with the other in-run controls on the end screen
      ref.bg.setVisible(!over);
      ref.icon.setVisible(!over);
      ref.name.setVisible(!over);
      ref.cost.setVisible(!over);
      ref.cdRect.setVisible(!over && cooling);
      ref.cdText.setVisible(!over && cooling);
      if (over) continue;
      ref.cost.setText(`${a.cost}g`);
      ref.cost.setColor(afford ? '#ffe082' : '#ef5350');
      ref.name.setAlpha(dim ? 0.5 : 1);
      ref.icon.setAlpha(dim ? 0.5 : 1);
      if (cooling) {
        const ch = Math.max(2, ref.fullH * Math.min(1, a.cooldownLeft / a.cooldownTotal));
        ref.cdRect.setVisible(true);
        ref.cdRect.setSize(ref.fullW, ch);
        ref.cdRect.setPosition(ref.cx, ref.top + ch / 2);
        ref.cdText.setVisible(true);
        ref.cdText.setText(`${Math.ceil(a.cooldownLeft)}`);
      } else {
        ref.cdRect.setVisible(false);
        ref.cdText.setVisible(false);
      }
      let stroke = 0x33456b;
      if (a.active) stroke = 0xffd54f;
      if (s.aiming && ref.key === 'meteor') stroke = 0xff7043;
      ref.bg.setStrokeStyle(2, stroke);
    }
  }

  /** Bestiary Evolutions-section refresh: discovered forms show full stats
   *  and their behavior note; undiscovered ones stay a locked "???" row. */
  private applyEvolutions(s: HudState): void {
    const found = new Set(s.records.discovered);
    this.evoRows.forEach((row, i) => {
      const kind = EVOLVED_ORDER[i];
      const def = EVOLVED[kind];
      const st = def.stats;
      const rate = `${(1 / st.rate).toFixed(1)}/s`;
      if (found.has(kind)) {
        const tint = `#${def.color.toString(16).padStart(6, '0')}`;
        row.icon.setAlpha(1);
        if (this.portrait) {
          row.line1.setText(`${def.name} — DMG ${st.damage} · Rng ${st.range} · ${rate}`);
          row.line1.setColor(tint);
          row.line2.setText(def.special);
          row.line2.setColor('#8fa1c0');
        } else {
          row.line1.setText(def.name);
          row.line1.setColor(tint);
          row.stats?.setText(`DMG ${st.damage} · Range ${st.range} · ${rate}`);
          row.line2.setText(def.special);
          row.line2.setColor('#8fa1c0');
        }
      } else {
        row.icon.setAlpha(0.22);
        const baseName = TOWERS[def.base].name;
        if (this.portrait) {
          row.line1.setText(`??? — fuse two max-level ${baseName} towers`);
          row.line1.setColor('#5c6b8a');
          row.line2.setText('Undiscovered evolution');
          row.line2.setColor('#5c6b8a');
        } else {
          row.line1.setText('???');
          row.line1.setColor('#5c6b8a');
          row.stats?.setText('Not yet discovered');
          row.line2.setText(`Fuse two max-level ${baseName} towers to reveal`);
          row.line2.setColor('#5c6b8a');
        }
      }
    });
  }
}