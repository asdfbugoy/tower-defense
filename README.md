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

- Pick a tower from the build panel (or keys `1`-`4`), then click/tap a grass
  tile to place it. Right-click or `Esc` cancels.
- Click a built tower to open its panel: upgrade (3 levels) or sell (70% refund).
- `Space` starts the next wave, `F` toggles 2x speed, `M` mutes.
- Survive all 20 waves. Bosses arrive on waves 10, 15 and 20.

## Towers

| Tower  | Role                                      |
| ------ | ----------------------------------------- |
| Archer | Cheap, fast single-target                 |
| Cannon | Splash damage, cannot hit flyers          |
| Frost  | Slows enemies                             |
| Sniper | Extreme range, heavy single hits          |

## Enemies

Grunts, fast Sprites, armored Juggernauts, flying Shriekers (cannons can't
touch them), and Warlord bosses.