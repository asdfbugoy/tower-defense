import Phaser from 'phaser';
import { sfx } from '../audio';
import {
  GAME_H,
  GAME_W,
  PANEL_X,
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

const FONT = 'Verdana, Geneva, sans-serif';
const PANEL_W = GAME_W - PANEL_X - 8; // 356
const INNER_X = PANEL_X + 16;
const INNER_W = PANEL_W - 32;

interface ButtonRef {
  rect: Phaser.GameObjects.Rectangle;
  text: Phaser.GameObjects.Text;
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

  private towerBox!: Phaser.GameObjects.Container;
  private towerTitle!: Phaser.GameObjects.Text;
  private towerStats!: Phaser.GameObjects.Text;
  private towerKills!: Phaser.GameObjects.Text;
  private upgradeBtn!: ButtonRef;
  private sellBtn!: ButtonRef;

  private waveBtn!: ButtonRef;
  private speedBtn!: ButtonRef;
  private muteBtn!: ButtonRef;

  private overlay!: Phaser.GameObjects.Container;
  private overlayTitle!: Phaser.GameObjects.Text;
  private overlaySub!: Phaser.GameObjects.Text;

  constructor() {
    super('HUD');
  }

  create(): void {
    // create() can run more than once per scene instance (stop -> launch
    // cycles); reset accumulating state so stale references to destroyed
    // game objects from a previous run can't leak into the new one.
    this.cards = [];
    this.buildPanel();
    this.buildCards();
    this.buildInfoArea();
    this.buildControls();
    this.buildOverlay();

    this.game.events.on(HUD_STATE_EVENT, this.applyState, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off(HUD_STATE_EVENT, this.applyState, this);
    });
    // ask the Game scene for the current state (it may have emitted before we existed)
    this.game.events.emit(HUD_NEED_STATE_EVENT);
  }

  private send(cmd: HudCommand): void {
    this.game.events.emit(HUD_CMD_EVENT, cmd);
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
    const placeHint = this.add.text(INNER_X, y0 + 110, 'Tap a grass tile to build.\nRight-click or Esc to cancel.', {
      fontFamily: FONT,
      fontSize: '13px',
      color: '#5c6b8a',
    });
    this.placeBox = this.add.container(0, 0, [
      this.placeName,
      this.placeCost,
      this.placeDesc,
      placeHint,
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

    this.speedBtn = this.makeButton(
      INNER_X,
      624,
      156,
      42,
      0x37474f,
      0x455a64,
      'Speed 1x',
      15,
      () => this.send({ cmd: 'toggleSpeed' }),
    );
    this.muteBtn = this.makeButton(
      INNER_X + 168,
      624,
      156,
      42,
      0x37474f,
      0x455a64,
      'Sound: on',
      15,
      () => this.send({ cmd: 'toggleMute' }),
    );

    this.add
      .text(INNER_X + INNER_W / 2, 690, '1-4 towers · Space wave · F speed · M mute', {
        fontFamily: FONT,
        fontSize: '11px',
        color: '#4a5878',
      })
      .setOrigin(0.5);
  }

  private buildOverlay(): void {
    const dim = this.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x000000, 0.72);
    this.overlayTitle = this.add
      .text(GAME_W / 2, 270, '', {
        fontFamily: FONT,
        fontSize: '58px',
        fontStyle: 'bold',
        color: '#ffd54f',
        stroke: '#000000',
        strokeThickness: 8,
      })
      .setOrigin(0.5);
    this.overlaySub = this.add
      .text(GAME_W / 2, 340, '', {
        fontFamily: FONT,
        fontSize: '20px',
        color: '#cfd8dc',
        align: 'center',
      })
      .setOrigin(0.5);
    const again = this.makeButton(
      GAME_W / 2 - 236,
      400,
      220,
      56,
      0x1565c0,
      0x1976d2,
      'Play Again',
      20,
      () => this.send({ cmd: 'restart' }),
    );
    const menu = this.makeButton(
      GAME_W / 2 + 16,
      400,
      220,
      56,
      0x455a64,
      0x546e7a,
      'Mode Select',
      20,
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
  ): ButtonRef {
    const rect = this.add
      .rectangle(x + w / 2, y + h / 2, w, h, fill)
      .setStrokeStyle(2, 0x0d1321)
      .setInteractive({ useHandCursor: true });
    const text = this.add
      .text(x + w / 2, y + h / 2, label, {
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
      setEnabled(v: boolean): void {
        enabled = v;
        rect.setData('disabled', !v);
        rect.setFillStyle(v ? fill : 0x263244);
        text.setAlpha(v ? 1 : 0.45);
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

    if (placing && s.placing) {
      const def = TOWERS[s.placing];
      this.placeName.setText(def.name);
      this.placeCost.setText(`${def.levels[0].cost}g`);
      this.placeDesc.setText(def.desc);
    }

    if (hasSel && s.selected) {
      const sel = s.selected;
      this.towerTitle.setText(`${sel.name}  ·  Lv ${sel.level}/${sel.maxLevel}`);
      let stats = `Damage ${sel.damage}    Range ${sel.range}\nRate ${sel.rate}/s`;
      if (sel.splash) stats += `\nSplash radius ${sel.splash}`;
      if (sel.slow) {
        stats += `\nSlow ${Math.round(sel.slow * 100)}% for ${sel.slowDur}s`;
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

    // wave button
    const over = s.phase === 'won' || s.phase === 'lost';
    this.waveBtn.rect.setVisible(!over);
    this.waveBtn.text.setVisible(!over);
    if (!over) {
      if (s.phase === 'wave') {
        this.waveBtn.setLabel(`Wave ${s.wave} — incoming…`);
        this.waveBtn.setEnabled(false);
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