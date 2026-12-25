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
  tile to place it. Cancel placement by re-tapping the selected card, the
  panel's **Cancel** button, right-click, or `Esc`.
- Click a built tower to open its panel: upgrade (3 levels) or sell (70% refund).
- Every control is tappable — no keyboard required. The bottom row of the
  build panel holds **Speed**, **Sound**, a **Bestiary** button (book icon)
  that opens the enemy info overlay by tap, and a **Pause** button (the
  pause glyph ⏸ at the right end); the bestiary overlay has its own **×**
  close button. Works in both the landscape and the adaptive portrait
  layout.
- **Pause at any moment**: press `P` or tap the pause button to freeze the
  battle — enemy movement, spawns, wave and stacked-wave timers, attack
  cooldowns, gold accrual and the intermission countdown all stop, with no
  penalty. A **PAUSED** overlay with a big Resume button appears; resume from
  it, from `P`, or from the pause button (its glyph flips to ▶ while paused).
  Everything is preserved exactly — stacked waves, the speed setting, the
  bestiary, score and gold — and the bestiary can still be opened on top of
  the pause screen. The game also **auto-pauses** whenever the tab or window
  loses focus or is hidden (an incoming call, a bathroom break, an
  emergency): resuming is always manual, so you never come back mid-wave to
  something you didn't see.
- `Space` starts the next wave, `F` toggles 2x speed, `M` mutes, `U` upgrades the
  selected tower (same as its panel's upgrade button), and `S` sells it (same
  70% refund as the panel's sell button). With nothing selected, `U`/`S` do nothing.
- `B` opens the **bestiary** (the HUD's Bestiary button does the same): every
  enemy in the game — the base types plus the Swift/Bulwark/Splitter mutant
  variants — with its stats (HP, speed, armor, gold reward) and a one-line
  behavior note. It never pauses the fight; close it with the **×** button,
  `B`, or `Esc`.
- **Stacked waves**: while a wave is still live (spawning or enemies still on
  the field), the start-wave control can be triggered again — the button now
  reads "Stack Wave" and `Space` works too — summoning the next wave in
  parallel. Every wave stacked on top of the live one adds **+25% gold and
  score** from kills and wave-clear bonuses, with no cap on stack depth: more
  reward, but also more enemies pressing all at once. The HUD shows how many
  waves are live and the bonus they pay. Works in Campaign and Endless;
  stacking advances through the 20-wave campaign sequence and the win
  condition (survive all 20) is unchanged.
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