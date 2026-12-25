# Tower Defense

Browser tower defense game (TypeScript + Phaser): place/upgrade towers, enemy waves, polish, responsive.

## Run it

```sh
npm install
npm run dev      # dev server with hot reload
npm run build    # typecheck + production build into dist/
npm run preview  # serve the production build
```

The game is fully self-contained (no backend, no binary assets — all art and
sound are generated at boot).

## How to play

- At the start, pick a mode: **Campaign** (survive all 20 waves to win) or
  **Endless** (waves keep coming forever — survive as long as you can and
  chase your best score).
- Pick a tower from the build panel (or keys `1`-`4`), then click/tap a grass
  tile to place it. Right-click or `Esc` cancels.
- Click a built tower to open its panel: upgrade (3 levels) or sell (70% refund).
- `Space` starts the next wave, `F` toggles 2x speed, `M` mutes, `U` upgrades the
  selected tower (same as its panel's upgrade button).
- Campaign: survive all 20 waves. Bosses arrive on waves 10, 15 and 20.
- **Mutant Invaders**: some enemies arrive mutated — **Swift** (magenta,
  much faster but fragile), **Bulwark** (amber, slow and heavily armored) or
  **Splitter** (cyan, bursts into two smaller weakened copies on death).
  Every mutant is instantly identifiable by its tint and the badge floating
  above it. In Endless, mutants start joining from wave 5 and their share
  grows with the wave; in Campaign, only the boss waves (10, 15, 20) spawn
  mutants and the bosses themselves arrive mutated. Before you start a wave,
  the HUD shows mutant intel for the one coming next.
- Endless: enemy HP, speed and counts keep scaling without a cap and bosses
  keep coming. The HUD shows your wave, score and persisted best record
  (stored locally in your browser); the game-over screen compares your run
  against that best.

## Towers

| Tower  | Role                                      |
| ------ | ----------------------------------------- |
| Archer | Cheap, fast single-target                 |
| Cannon | Splash damage, cannot hit flyers          |
| Frost  | Slows enemies                             |
| Sniper | Extreme range, heavy single hits          |

## Enemies

Grunts, fast Sprites, armored Juggernauts, flying Shriekers (cannons can't
touch them), and Warlord bosses. On mutant waves, any of these can arrive as
a Swift, Bulwark or Splitter variant.