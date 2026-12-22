import Phaser from 'phaser';
import { GAME_H, GAME_W } from './balance';
import { BootScene } from './scenes/Boot';
import { GameScene } from './scenes/Game';
import { HUDScene } from './scenes/HUD';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: GAME_W,
  height: GAME_H,
  backgroundColor: '#0b1020',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [BootScene, GameScene, HUDScene],
});

// expose for debugging / automated smoke tests
(window as unknown as { game: Phaser.Game }).game = game;