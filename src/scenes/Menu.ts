import Phaser from 'phaser';
import { sfx } from '../audio';
import { GAME_H, GAME_W } from '../balance';
import { LAYOUT_EVENT, currentLayout, type PortraitLayout } from '../layout';
import { loadEndlessBest } from '../records';
import type { GameMode } from '../types';

const FONT = 'Verdana, Geneva, sans-serif';

/** Mode select shown before a run: Campaign (20 waves, win condition) or
 *  Endless (unbounded waves, score chase). */
export class MenuScene extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  create(): void {
    const layout = currentLayout();
    if (layout.mode === 'portrait') {
      this.buildPortrait(layout);
    } else {
      this.buildLandscape();
    }
    this.game.events.on(LAYOUT_EVENT, this.onLayoutChange, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off(LAYOUT_EVENT, this.onLayoutChange, this);
    });
  }

  private onLayoutChange(): void {
    // orientation/viewport changed: rebuild for the new layout
    this.scene.restart();
  }

  private buildLandscape(): void {
    this.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x0b1020);

    this.add
      .text(GAME_W / 2, 128, 'TOWER DEFENSE', {
        fontFamily: FONT,
        fontSize: '56px',
        fontStyle: 'bold',
        color: '#ffd54f',
        stroke: '#000000',
        strokeThickness: 8,
      })
      .setOrigin(0.5);

    this.add
      .text(GAME_W / 2, 188, 'Choose your mode', {
        fontFamily: FONT,
        fontSize: '18px',
        color: '#8fa1c0',
      })
      .setOrigin(0.5);

    const best = loadEndlessBest();
    const bestLine = best
      ? `Endless best  ·  wave ${best.wave}  ·  ${best.score.toLocaleString()} pts`
      : 'Endless best  ·  no record yet — set one!';
    this.add
      .text(GAME_W / 2, 230, bestLine, {
        fontFamily: FONT,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#7986cb',
      })
      .setOrigin(0.5);

    this.modeCard(
      GAME_W / 2 - 175,
      296,
      300,
      200,
      28,
      52,
      15,
      118,
      'CAMPAIGN',
      'Survive all 20 waves\nto claim victory.',
      0x1565c0,
      0x1976d2,
      'campaign',
    );
    this.modeCard(
      GAME_W / 2 + 175,
      296,
      300,
      200,
      28,
      52,
      15,
      118,
      'ENDLESS',
      'Waves forever, harder\nand harder. Chase your best.',
      0x6a1b9a,
      0x8e24aa,
      'endless',
    );

    this.add
      .text(
        GAME_W / 2,
        560,
        'Bosses arrive on waves 10, 15 and 20 — in endless, they keep coming.',
        {
          fontFamily: FONT,
          fontSize: '13px',
          color: '#4a5878',
        },
      )
      .setOrigin(0.5);
  }

  private buildPortrait(p: PortraitLayout): void {
    const u = p.ss;
    const W = p.worldW;
    const H = p.worldH;

    this.add.rectangle(W / 2, H / 2, W, H, 0x0b1020);

    const cssW = W / u;
    const titleFont = Math.round(Math.min(44, cssW / 8.5) * u);
    const titleY = p.insets.top + 64 * u;
    this.add
      .text(W / 2, titleY, 'TOWER DEFENSE', {
        fontFamily: FONT,
        fontSize: `${titleFont}px`,
        fontStyle: 'bold',
        color: '#ffd54f',
        stroke: '#000000',
        strokeThickness: Math.round(6 * u),
      })
      .setOrigin(0.5);

    this.add
      .text(W / 2, titleY + 38 * u, 'Choose your mode', {
        fontFamily: FONT,
        fontSize: `${Math.round(15 * u)}px`,
        color: '#8fa1c0',
      })
      .setOrigin(0.5);

    const best = loadEndlessBest();
    const bestLine = best
      ? `Endless best  ·  wave ${best.wave}  ·  ${best.score.toLocaleString()} pts`
      : 'Endless best  ·  no record yet — set one!';
    this.add
      .text(W / 2, titleY + 72 * u, bestLine, {
        fontFamily: FONT,
        fontSize: `${Math.round(12.5 * u)}px`,
        fontStyle: 'bold',
        color: '#7986cb',
        align: 'center',
        wordWrap: { width: W - 32 * u },
      })
      .setOrigin(0.5);

    // mode cards stacked vertically, centered in the space above the footer
    const cardW = Math.min(W - 48 * u, 420 * u);
    const cardH = (p.compact ? 112 : 132) * u;
    const cardGap = 14 * u;
    const footerY = H - p.insets.bottom - 16 * u;
    const startY = titleY + 72 * u + 44 * u;
    const availH = footerY - 24 * u - startY;
    const totalH = 2 * cardH + cardGap;
    const cardsY = startY + Math.max(0, (availH - totalH) / 2);

    this.modeCard(
      W / 2,
      cardsY,
      cardW,
      cardH,
      Math.round(23 * u),
      cardH * 0.33,
      Math.round(13 * u),
      cardH * 0.64,
      'CAMPAIGN',
      'Survive all 20 waves\nto claim victory.',
      0x1565c0,
      0x1976d2,
      'campaign',
    );
    this.modeCard(
      W / 2,
      cardsY + cardH + cardGap,
      cardW,
      cardH,
      Math.round(23 * u),
      cardH * 0.33,
      Math.round(13 * u),
      cardH * 0.64,
      'ENDLESS',
      'Waves forever, harder\nand harder. Chase your best.',
      0x6a1b9a,
      0x8e24aa,
      'endless',
    );

    this.add
      .text(
        W / 2,
        footerY,
        'Bosses arrive on waves 10, 15 and 20 — in endless, they keep coming.',
        {
          fontFamily: FONT,
          fontSize: `${Math.round(11.5 * u)}px`,
          color: '#4a5878',
          align: 'center',
          wordWrap: { width: W - 40 * u },
        },
      )
      .setOrigin(0.5, 1);
  }

  private modeCard(
    centerX: number,
    y: number,
    w: number,
    h: number,
    titleFont: number,
    titleOff: number,
    subFont: number,
    subOff: number,
    title: string,
    sub: string,
    fill: number,
    hoverFill: number,
    mode: GameMode,
  ): void {
    const rect = this.add
      .rectangle(centerX, y + h / 2, w, h, fill)
      .setStrokeStyle(2, 0x0d1321)
      .setInteractive({ useHandCursor: true });
    this.add
      .text(centerX, y + titleOff, title, {
        fontFamily: FONT,
        fontSize: `${titleFont}px`,
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5);
    this.add
      .text(centerX, y + subOff, sub, {
        fontFamily: FONT,
        fontSize: `${subFont}px`,
        color: '#e3f2fd',
        align: 'center',
        lineSpacing: 6,
      })
      .setOrigin(0.5);

    rect.on('pointerover', () => rect.setFillStyle(hoverFill));
    rect.on('pointerout', () => rect.setFillStyle(fill));
    rect.on('pointerdown', () => {
      sfx.unlock();
      sfx.click();
      this.scene.start('Game', { mode });
    });
  }
}