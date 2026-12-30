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
sound are generated at boot, in both visual themes).

## Themes

At the start menu, a **Look** toggle picks the game's visual theme; the choice
is remembered between runs (stored locally in your browser):

- **Cat** (default): every enemy, tower and projectile is re-skinned as a cat,
  drawn entirely in code — kittens, zoomies, chonkers, batcats and Overclaw
  bosses march against yarn-ball launchers, cat-paw cannons, ice-ear crystals
  and laser-pointer scopes (evolved fusion forms included), while yarn darts,
  fishy shells and snowballs fly. The grass gets light paw-print accents and
  the bestiary its own paw-marked corners. Enemy names in the bestiary match
  the cat look (see **Enemies** below).
- **Classic**: the original look — green grunts, swift sprites, armored
  juggernauts, shrieking flyers and warlord bosses, with the original tower
  and projectile art.

The toggle only swaps the art: both themes define the same texture keys and
identical gameplay, stats and balance. Shared UI icons (coin, heart, pause,
ability glyphs, mutant badges) are unchanged in both themes.

## How to play

- At the start, pick a mode: **Campaign** (survive all 20 waves to win) or
  **Endless** (waves keep coming forever — survive as long as you can and
  chase your best score), and pick a **Look** theme (Cat or Classic — see
  [Themes](#themes); the choice persists between runs).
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
  behavior note, plus the **Evolutions** section below. It never pauses the
  fight; close it with the **×** button, `B`, or `Esc`.
- **Tower fusion (endgame evolutions)**: two max-level (Lv3) towers of the
  *same type* can fuse into an evolved fourth form. Tap a maxed tower, tap
  **Fuse** in its panel (or press `E` — same thing, and a silent no-op when
  the selected tower can't fuse), then tap a second maxed tower of the same
  type
  (highlighted on the board): the evolution rises at the second tower's
  position and the first tower's tile is freed. Fusion charges a gold cost —
  Archer→**Storm Bow** 220g, Cannon→**Demolisher** 320g, Frost→**Glacial
  Prison** 280g, Sniper→**Railgun** 380g — a real late-game sink on top of the
  two maxed towers it consumes. Evolved forms are single level-4 shapes with
  no further upgrades: Storm Bow's arrows pierce 3 enemies, Demolisher's
  cluster shells scatter 4 bomblets over a bigger blast, Glacial Prison
  freezes everything in range solid for 1.2s every 6s, and Railgun's beam
  damages everything along its line. Works in Campaign and Endless; the
  bestiary marks an evolution discovered the first time you fuse it, and that
  discovery persists between runs.
- **Active abilities**: the ability bar under the Start Wave button holds
  three tappable spells, available from run start and frozen by pause like
  everything else. Each use costs gold *and* starts a per-ability cooldown
  (shown as a draining overlay with the seconds left). **Meteor** (70g, 20s
  cooldown): tap to enter aiming mode, then tap the board to call down
  wave-scaled area damage (`80 + 8 × wave`, radius 110px, hits flyers too);
  re-tap the button, tap Cancel-side controls, or press `Esc` to cancel the
  aim. **Glacial Call** (55g, 30s cooldown): every enemy on the field is
  slowed 80% for 4s. **Overcharge** (80g, 40s cooldown): all towers fire at
  double speed for 6s.
- **Records**: the game persists your personal bests in the browser — best
  wave and score (Endless), deepest wave stack and most evolutions fused in a
  single run (both modes) — plus which evolutions you have discovered. The
  menu shows them; a run that beats a personal best celebrates with a
  generated confetti fanfare and a "NEW RECORD!" line on the end screen.
- **Stacked waves**: while a wave is still live (spawning or enemies still on
  the field), the start-wave control can be triggered again — the button now
  reads "Stack Wave" and `Space` works too — summoning the next wave in
  parallel. Every wave stacked on top of the live one adds **+25% gold and
  score** from kills and wave-clear bonuses, diminishing to **+3% per wave
  beyond depth 20**: deep stacks still pay meaningfully, but the reward curve
  stays under control. More reward, but also more enemies pressing all at
  once. The HUD shows how many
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

## Evolutions (tower fusion)

| Evolved form   | From      | Behavior                                  | Fusion cost |
| -------------- | --------- | ----------------------------------------- | ----------- |
| Storm Bow      | Archer    | Arrows pierce through up to 3 enemies     | 220g        |
| Demolisher     | Cannon    | Cluster shells: big blast + 4 bomblets    | 320g        |
| Glacial Prison | Frost     | Full freeze in range (1.2s) every 6s      | 280g        |
| Railgun        | Sniper    | Piercing beam hits everything along it    | 380g        |

## Enemies

Under the default **Cat** theme the bestiary calls them **Kittens** (baseline
litter), quick **Zoomies**, armored **Chonkers**, flying **Batcats** (cannons
can't touch them), and **Overclaw** bosses. Under **Classic** they are the
original Grunts, Sprites, Juggernauts, Shriekers and Warlords. Stats and
behavior are identical in both themes. On mutant waves, any of these can
arrive as a Swift, Bulwark or Splitter variant.