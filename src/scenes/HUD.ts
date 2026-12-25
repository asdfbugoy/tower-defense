import Phaser from 'phaser';
import { sfx } from '../audio';
import {
  ENEMIES,
  ENEMY_ORDER,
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
  type HudCommand,
  type HudState,
  type TowerType,
} from '../types';
import { LAYOUT_EVENT, currentPortrait, type PortraitLayout } from '../layout';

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
  /** PAUSED overlay with the big Resume button (depth 90: above the HUD
   *  controls, below the bestiary so the bestiary stays readable on top) */
  private pauseBox!: Phaser.GameObjects.Container;

  private towerBox!: Phaser.GameObjects.Container;
  private towerTitle!: Phaser.GameObjects.Text;
  private towerStats!: Phaser.GameObjects.Text;
  private towerKills!: Phaser.GameObjects.Text;
  private upgradeBtn!: ButtonRef;
  private sellBtn!: ButtonRef;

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
      'Tap a grass tile to build.\nRetap the card, tap Cancel,\nright-click, or Esc.',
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
      560,
      INNER_W,
      50,
      0x1565c0,
      0x1976d2,
      'Start Wave',
      18,
      () => this.send({ cmd: 'startWave' }),
    );

    // bottom control row: speed / mute / bestiary / pause — four tap targets,
    // the pause button a square icon-only glyph at the right end (thumb side)
    const pauseW = 42;
    const rowGap = 8;
    const speedW = 80;
    const soundW = 80;
    const bestW = INNER_W - pauseW - 3 * rowGap - speedW - soundW;
    this.speedBtn = this.makeButton(
      INNER_X,
      624,
      speedW,
      42,
      0x37474f,
      0x455a64,
      'Speed 1x',
      12,
      () => this.send({ cmd: 'toggleSpeed' }),
    );
    this.muteBtn = this.makeButton(
      INNER_X + speedW + rowGap,
      624,
      soundW,
      42,
      0x37474f,
      0x455a64,
      'Sound: on',
      12,
      () => this.send({ cmd: 'toggleMute' }),
    );
    this.bestiaryBtn = this.makeButton(
      INNER_X + speedW + soundW + 2 * rowGap,
      624,
      bestW,
      42,
      0x37474f,
      0x455a64,
      'Bestiary',
      12,
      () => this.send({ cmd: 'toggleBestiary' }),
      'book',
    );
    this.pauseBtn = this.makeButton(
      INNER_X + speedW + soundW + bestW + 3 * rowGap,
      624,
      pauseW,
      42,
      0x37474f,
      0x455a64,
      '',
      12,
      () => this.send({ cmd: 'togglePause' }),
      'pause',
    );

    this.add
      .text(INNER_X + INNER_W / 2, 690, '1-4 towers · Space wave · S sell · B info · F speed · M mute', {
        fontFamily: FONT,
        fontSize: '11px',
        color: '#4a5878',
      })
      .setOrigin(0.5);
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
    const cancelH = (p.compact ? 34 : 38) * u;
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
      'Tap a grass tile to build.\nRetap the card or tap Cancel.',
      {
        fontFamily: FONT,
        fontSize: `${Math.round(11.5 * u)}px`,
        color: '#5c6b8a',
        lineSpacing: 3 * u,
        wordWrap: { width: w - cancelW - 10 * u },
      },
    ).setOrigin(0, 0.5);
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
  }

  private buildOverlay(): void {
    const p = this.portrait;
    const W = p ? p.worldW : GAME_W;
    const H = p ? p.worldH : GAME_H;
    const u = p ? p.ss : 1;

    const dim = this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.72);
    const titleY = p ? H * 0.34 : 270;
    const subY = p ? titleY + 48 * u : 340;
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
    this.overlaySub = this.add.text(W / 2, subY, '', subStyle).setOrigin(0.5);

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
        againY = titleY + 96 * u;
        menuY = againY;
      } else {
        btnW = Math.min(Math.round(300 * u), W - Math.round(72 * u));
        againX = W / 2 - btnW / 2;
        menuX = againX;
        againY = titleY + 88 * u;
        menuY = againY + btnH + Math.round(12 * u);
      }
    } else {
      btnW = 220;
      btnH = 56;
      btnFont = 20;
      againX = GAME_W / 2 - 236;
      menuX = GAME_W / 2 + 16;
      againY = 400;
      menuY = 400;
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
    const rowH = (p ? 40 : 48) * u;
    const panelW = Math.min(880 * u, W - 16 * u);
    const panelH = (p ? 500 : 576) * u;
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

    // base enemies: stats straight from the ENEMIES definitions
    for (const type of ENEMY_ORDER) {
      const def = ENEMIES[type];
      const src = this.textures.get(def.texture).getSourceImage();
      const iconScale = ((p ? 26 : 36) * u) / Math.max(src.width, src.height);
      objs.push(
        this.add.image(iconX, y + rowH / 2, def.texture).setScale(iconScale),
      );
      const stats = p
        ? `HP ${def.hp} · Spd ${def.speed} · Arm ${def.armor} · +${def.gold}g`
        : `HP ${def.hp} · Speed ${def.speed} · Armor ${def.armor} · +${def.gold}g · ${def.livesCost} ${def.livesCost === 1 ? 'life' : 'lives'}`;
      if (p) {
        addText(textX, y + 2 * u, `${def.name} — ${stats}`, 11.5, '#e3f2fd', { wrap: true });
        addText(textX, y + 20 * u, def.desc, 10.5, '#8fa1c0', { wrap: true });
      } else {
        addText(textX, y + 3 * u, def.name, 15, '#e3f2fd', { bold: true });
        addText(textX + 140 * u, y + 6 * u, stats, 12.5, '#b0bec5');
        addText(textX, y + 26 * u, def.desc, 11.5, '#8fa1c0', { wrap: true });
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

    addText(
      W / 2,
      y0 + panelH - 22 * u,
      'Stats are base values — HP and speed scale with the wave on the field',
      10.5,
      '#5c6b8a',
      { originX: 0.5 },
    );

    this.bestiaryBox = this.add.container(0, 0, objs).setDepth(110);
    this.bestiaryBox.setVisible(false);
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
    this.bestText.setVisible(endless && s.best !== null);
    if (endless) {
      this.scoreText.setText(s.score.toLocaleString());
      if (s.best) {
        this.bestText.setText(`BEST  W${s.best.wave} · ${s.best.score.toLocaleString()}`);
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

    // info area
    const placing = s.placing !== null;
    const hasSel = s.selected !== null;
    this.hintBox.setVisible(!placing && !hasSel);
    this.placeBox.setVisible(placing);
    this.towerBox.setVisible(hasSel);

    // mutant intel readout (build phase, shown while the info area is idle)
    const showIntel =
      !placing && !hasSel && s.phase === 'build' && s.nextMutants.length > 0;
    this.intelBox.setVisible(showIntel);
    if (showIntel) {
      const parts = s.nextMutants.map((m) => `${MUTANTS[m.kind].name} ×${m.count}`);
      this.intelBody.setText(
        this.portrait ? `MUTANT INTEL: ${parts.join(' · ')}` : parts.join('  ·  '),
      );
    }

    if (placing && s.placing) {
      const def = TOWERS[s.placing];
      this.placeName.setText(def.name);
      this.placeCost.setText(`${def.levels[0].cost}g`);
      this.placeDesc.setText(def.desc);
    }

    if (hasSel && s.selected) {
      const sel = s.selected;
      this.towerTitle.setText(`${sel.name}  ·  Lv ${sel.level}/${sel.maxLevel}`);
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
      this.towerStats.setText(stats);
      this.towerKills.setText(`Kills: ${sel.kills}`);
      if (sel.upgradeCost === null) {
        this.upgradeBtn.setLabel('Max level');
        this.upgradeBtn.setEnabled(false);
      } else {
        this.upgradeBtn.setLabel(`Upgrade  ${sel.upgradeCost}g`);
        this.upgradeBtn.setEnabled(s.gold >= sel.upgradeCost);
      }
      this.sellBtn.setLabel(`Sell  +${sel.sellValue}g`);
    }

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
        this.overlaySub.setText(
          `All ${s.totalWaves} waves cleared with ${s.lives} lives to spare.`,
        );
      } else if (s.mode === 'endless') {
        this.overlayTitle.setText('GAME OVER');
        this.overlayTitle.setColor('#ef5350');
        const lines = [
          `You held the line to wave ${s.wave} with a score of ${s.score.toLocaleString()}.`,
        ];
        if (s.newBest) {
          lines.push('NEW BEST RECORD!');
        } else if (s.best) {
          lines.push(
            `Best record: wave ${s.best.wave} · ${s.best.score.toLocaleString()} pts`,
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
}