import Phaser from 'phaser';
import { sfx } from '../audio';
import { GAME_H, GAME_W } from '../balance';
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
      'CAMPAIGN',
      'Survive all 20 waves\nto claim victory.',
      0x1565c0,
      0x1976d2,
      'campaign',
    );
    this.modeCard(
      GAME_W / 2 + 175,
      296,
      'ENDLESS',
      'Waves forever, harder\nand harder. Chase your best.',
      0x6a1b9a,
      0x8e24aa,
      'endless',
    );

    this.add
      .text(GAME_W / 2, 560, 'Bosses arrive on waves 10, 15 and 20 — in endless, they keep coming.', {
        fontFamily: FONT,
        fontSize: '13px',
        color: '#4a5878',
      })
      .setOrigin(0.5);
  }

  private modeCard(
    centerX: number,
    y: number,
    title: string,
    sub: string,
    fill: number,
    hoverFill: number,
    mode: GameMode,
  ): void {
    const w = 300;
    const h = 200;
    const rect = this.add
      .rectangle(centerX, y + h / 2, w, h, fill)
      .setStrokeStyle(2, 0x0d1321)
      .setInteractive({ useHandCursor: true });
    this.add
      .text(centerX, y + 52, title, {
        fontFamily: FONT,
        fontSize: '28px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5);
    this.add
      .text(centerX, y + 118, sub, {
        fontFamily: FONT,
        fontSize: '15px',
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