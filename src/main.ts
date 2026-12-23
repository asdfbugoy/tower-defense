import Phaser from 'phaser';
import { LAYOUT_EVENT, currentLayout, watchLayout } from './layout';
import { BootScene } from './scenes/Boot';
import { GameScene } from './scenes/Game';
import { HUDScene } from './scenes/HUD';
import { MenuScene } from './scenes/Menu';

// Adaptive layout: landscape/desktop uses the fixed 1280x720 design (Scale.FIT,
// unchanged); portrait uses a dynamic game size matched to the viewport so the
// board sits on top with the tower selector + HUD in a bottom panel. Scenes
// re-layout through LAYOUT_EVENT when the viewport changes.
const initial = currentLayout();

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: initial.worldW,
  height: initial.worldH,
  backgroundColor: '#0b1020',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [BootScene, MenuScene, GameScene, HUDScene],
});

// expose for debugging / automated smoke tests
(window as unknown as { game: Phaser.Game }).game = game;
Object.defineProperty(window, 'tdLayout', {
  configurable: true,
  get: () => currentLayout(),
});

watchLayout((layout) => {
  game.scale.setGameSize(layout.worldW, layout.worldH);
  game.events.emit(LAYOUT_EVENT, layout);
});