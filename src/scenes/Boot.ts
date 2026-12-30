import Phaser from 'phaser';
import { buildTextures } from '../textures';
import { loadTheme } from '../theme';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    buildTextures(this, loadTheme());
    this.scene.start('Menu');
  }
}