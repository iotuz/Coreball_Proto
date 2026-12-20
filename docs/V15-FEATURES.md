# V15 feature spec: more cards, perks, synergies and bosses

Read `AGENTS.md` first. It describes the architecture, the progression rules and how to ship. This
document lists what to build next and where it goes in the code. Build it in the phases below, keep
`npm test` and `npm run format:check` passing after each phase, and bump the version in `index.html`
(title and `.sub` line) once at the end.

**Out of scope (the owner decided):** no magnet perk or coin-magnet card, no slow motion on boss kills,
no currency shop, and **no new sounds** (no new audio files or audio code; existing sounds may play as
they do today). Every new feature **must get graphics** that fit the game, as described in "Graphics"
below.

## Ground rules

- **Level-up cards** go in `UPGRADES` in `src/game/progression.js`. Each one needs `name`, `icon`,
  `amounts` (5 values, common → legendary), `effect(a)` text and `apply(a)`, and optionally
  `available()`, `minRarity` and `cap`. Store lasting effects in `run.bonus` and add the field to
  `freshBonus()`. Saves merge `bonus` with `freshBonus()`, so old saves keep working.
- **Boss perks** go in `PERKS` in `src/game/perks.js`. Each one needs `name`, `description`,
  `effect(level)` and an emoji `icon`. Use `hooks` (events from `core/events.js`) and `modifiers` (read
  through `modify(stat, value, context)`). Keep counters in `run.perkState[id]`. Don't write perk logic
  into physics. Add a new modifier call site in the rules instead.
- Gameplay randomness must use `rand / ri / chance` from `core/rng.js`, never `Math.random()`.
  Visual-only randomness uses `fxRand`.
- `game/` must not import `ui/`, `render/` or `app/`. Announce changes with `emit(...)`.
- Each new card or perk needs a check in `tests/game.test.cjs`, in the same style as `slayerPerk`,
  `shieldPerk` and the other perk checks.
- After adding a module, run the debug bridge again: `src/debug/globals.js` must import every module.

## Phase 1: new level-up cards

| id           | Name         | Amounts (common → legendary) | Effect                                                                         |
| ------------ | ------------ | ---------------------------- | ------------------------------------------------------------------------------ |
| `maxhp`      | MAX HP       | +10 … +50                    | Raises the HP cap. Also heals by the same amount.                              |
| `first`      | FIRST STRIKE | ×1.5 … ×3                    | The first crystal each ball hits per shot takes extra damage.                  |
| `bounce`     | RICOCHET     | +0.25 … +1 per wall bounce   | Each wall bounce adds damage to that ball for the rest of the shot.            |
| `thorns`     | THORNS       | 3 … 15 damage                | At the end of each wave, crystals in the bottom 20% of the board take damage.  |
| `reroll`     | REROLL       | 1 … 3 rerolls                | Adds rerolls. The level-up screen gets a REROLL button while you have rerolls. |
| `lucky`      | LUCKY SHOT   | 3% … 15%                     | A chance that a shot fires twice as many balls.                                |
| `execute`    | EXECUTIONER  | 5% … 20% of max HP           | A ball hit kills a crystal whose remaining HP is below the threshold.          |
| `bombdmg`    | BOMB POWER   | +20% … +100%                 | Bomb explosion damage (`advanceExplosions` uses `ring.damage ?? 24`).          |
| `aim`        | LONG SIGHT   | +15% … +60%                  | A longer aim prediction line (in `input/aim.js` / render).                     |
| `secondwind` | SECOND WIND  | 10 … 40 HP                   | Heal after every boss kill.                                                    |

Notes:

- **The HP cap of 100 is hard-coded.** It appears in `heal()` (`game/perks.js`) and in `heal.available`
  (`progression.js`). Replace it with a `maxHp()` helper (100 + `run.bonus.maxhp`) and use it in the HUD
  too.
- **Normal crystals have no `maxHp` field.** Only bosses do. For EXECUTIONER, set `g.maxHp = g.hp` when a
  crystal spawns (`game/spawning.js`), and give old saves a fallback of `g.hp`.
- **Show the REROLL button only when `run.bonus.reroll > 0`.** A reroll calls a new
  `rerollUpgrades()` in `progression.js`, which re-rolls `run.levelOffer` and emits `changed`. The level
  screen must stay mandatory: rerolling replaces the cards but never closes the screen.
- **Cap the strong cards**, for example `lucky` at 40%.
- **No ball speed card** (removed by the owner): the 4× button covers it.
- **Balance:** every card or perk that adds damage must be counted in `buildPower()` in
  `game/difficulty.js`, so crystal HP keeps up with it.

## Phase 2: new boss perks

Each perk's level comes from rarity (rare 1, epic 2, legendary 3) and can stack across bosses.

| id         | Name         | Effect per level                                                                                         |
| ---------- | ------------ | -------------------------------------------------------------------------------------------------------- |
| `splitter` | SPLITTER     | A crystal broken by a ball has a 10%×level chance to split that ball in two (max 30 live balls).         |
| `homing`   | HOMING       | Balls steer slightly toward the nearest crystal (a small velocity nudge per tick in `ballTick`).         |
| `frost`    | FROST        | Crystals hit during the shot don't move down at the end of the wave. Cap the number per wave at 4×level. |
| `well`     | GRAVITY WELL | At the start of each shot, a point in the upper board pulls crystals up to 6×level px toward it once.    |
| `phoenix`  | PHOENIX      | Once per run per level, a killing blow leaves you at 30 HP instead (check in `endShot`).                 |
| `twin`     | TWIN CANNON  | A second launch point mirrored on the board fires 1 ball per level each shot.                            |

Notes:

- **SPLITTER and TWIN CANNON add balls.** They must respect the end-of-shot check in `physics.js`, which
  ends the shot when no live balls, projectiles or explosions remain.
- **FROST and GRAVITY WELL move crystals.** They must not overlap rails or other crystals. Use the helpers
  in `game/placement.js`.
- **PHOENIX** needs `run.perkState.phoenix.used`, and must show a visual effect when it
  triggers.

## Phase 3: synergies

When a player owns two specific boss perks, a bonus switches on. Put them in a `SYNERGIES` table in
`game/perks.js` (`{ id, needs: [a, b], name, description }`). Implement each synergy as hooks or
modifiers, just like the perks.

| Needs                       | Name           | Bonus                                                       |
| --------------------------- | -------------- | ----------------------------------------------------------- |
| `saw` + `chain`             | STORM SAW      | Each saw pierce also fires a chain-lightning zap.           |
| `core` + level card `blast` | CHAIN REACTION | Blast-core blasts that hit a bomb set it off.               |
| `vampire` + `shield`        | BLOOD SHIELD   | Healing above max HP is stored as shield for the next wave. |
| `guns` + `homing`           | SMART ROUNDS   | Sidegun projectiles home in as well.                        |
| `slayer` + `frost`          | SHATTER        | Frozen crystals take +50% damage.                           |

UI:

- **Banner:** when a synergy turns on, show a gold "SYNERGY: <NAME>" banner for about 2 seconds. Emit a
  `synergy` event from game code and draw the banner in `ui/`.
- **Card hint:** a boss perk card that would complete a synergy shows a small "⚡ SYNERGY" tag.

## Phase 4: boss variations

`spawnBoss()` in `game/spawning.js` picks a `g.bossType` with the seeded RNG. The first boss (wave 10) is
always `plain`. Store the type in saves (it lives on the gem, which is already saved).

| type       | Behaviour                                                                                            |
| ---------- | ---------------------------------------------------------------------------------------------------- |
| `plain`    | As today.                                                                                            |
| `spawner`  | Every wave, adds 2 small crystals next to itself (free positions only).                              |
| `armored`  | Ignores the first hit each shot. Show a visible shield ring while armored.                           |
| `splitter` | On death, splits into 3 mini-bosses with 25% HP each. Only the last one killed grants the perk pick. |
| `shielded` | Takes half damage from hits coming from below (ball `vy < 0`).                                       |

The boss name should show in the `#remaining` HUD text, for example "BOSS: ARMORED".

## Phase 5: special crystals

Add them as gem flags in `spawning.js`. Spawn them rarely (each well under 5% of crystals), only from
wave 5 on, and draw each one as described in "Graphics".

- **Ice:** a ball that hits it is slowed by 30% for 1 second.
- **Mirror:** reflects balls at a sharp random (seeded) angle.
- **Gold:** worth 5× XP. Disappears after 2 waves if not broken.
- **Ghost:** solid only on even waves, drawn faded on odd waves.

## Phase 6: daily challenge and records

- **Daily challenge:** a "DAILY" button on the start or game-over screen runs `reset(seedForToday())`,
  where the seed comes from the date (YYYYMMDD). Two people playing the same day get the same run.
- **Records:** store the best wave, the best daily wave per date, and total boss kills in `localStorage`.
  Show "BEST WAVE n" on the game-over screen.

## Phase 7: feel

- **Combo counter:** "x12 COMBO!" text when one shot breaks 10 or more crystals. Draw it as canvas text,
  similar to `healingTexts`.
- **Legendary card flash:** a short gold screen flash when a legendary card is offered (no sound).
- **No slow motion anywhere.**

## Graphics

Every new card, perk, synergy, boss type and crystal needs graphics. They must look like they belong in
the game: a dark cosmic background, glowing crystals, and light that is blue, purple and white.

**Style rules**

- Draw on the game canvas in `src/render/`, the same way `render/super.js` draws projectiles: additive
  glow (`globalCompositeOperation = 'screen'`), a coloured `shadowBlur` halo scaled by `view.DPR`, and a
  thin white-hot core line. Use no flat, unlit shapes and no outlines without glow.
- Use the game's palette: `cols` in `game/config.js` (#8596ab, #ffffff, #32e8a6, #36caff, #b46bff, …) and
  the rarity colours in `styles.css` (common #e8eef7, uncommon #3fe08a, rare #3ea6ff, epic #b46bff,
  legendary #ffb342). Pick a new colour only if no existing one fits.
- Effects are short and readable on a phone. Most last 0.2–1 s, and nothing hides the crystals' HP
  numbers. Reuse `run.rings` (with flags), `run.shards` and `view.shake` before inventing new systems.
- Visual randomness uses `fxRand`, never the gameplay RNG.
- Keep it fast: draw no more than a few dozen extra particles at once, and pre-render a sprite to an
  offscreen canvas (as `render/gem-sprites.js` does) instead of re-drawing complex shapes every frame.
- Pick screens use emoji icons on the existing `.card` style (see `PERKS[id].icon`). A synergy tag or
  banner uses the legendary gold and the existing `legendary-glow` animation in `styles.css`.

**What each feature shows**

| Feature                     | Graphics                                                                                                                                   |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| FIRST STRIKE / EXECUTIONER  | A bright white burst ring on the hit (executions also give an extra shard burst).                                                          |
| RICOCHET                    | The ball's glow gets brighter and moves toward gold with each bounce.                                                                      |
| THORNS                      | A short row of crystal spikes flashing along the floor when it triggers.                                                                   |
| LUCKY SHOT                  | The launch point flashes green for the doubled volley.                                                                                     |
| LONG SIGHT                  | The aim line is just longer, same style.                                                                                                   |
| MAX HP / SECOND WIND        | The existing floating "+N" heal text.                                                                                                      |
| SPLITTER                    | A small flash and two balls flying apart.                                                                                                  |
| HOMING                      | A faint violet tint on the balls.                                                                                                          |
| FROST                       | Frozen crystals get an icy blue overlay and frost sparkles until the wave ends.                                                            |
| GRAVITY WELL                | A swirling dark-violet vortex with a glowing rim while it pulls.                                                                           |
| PHOENIX                     | A big gold-orange ring and burst from the launch point, plus a camera shake.                                                               |
| TWIN CANNON                 | A second launcher drawn like the first one.                                                                                                |
| Synergies                   | A gold "SYNERGY: NAME" banner, and the combined effect drawn in both perks' colours.                                                       |
| Boss types                  | Each type looks different: spawner pulses, armored has a hex shield ring, splitter shows cracks, shielded has a glowing lower half.        |
| Ice / mirror / gold / ghost | Ice: frosted pale blue. Mirror: silver with a moving shine. Gold: gold glow with a countdown pip. Ghost: about 35% opacity when not solid. |
| Combo counter               | Glowing text that pops in and fades, coloured by combo size (white → blue → purple → gold).                                                |

Before calling a phase done, take phone-sized screenshots (`COREBALL_SCREENSHOT_DIR=out/ npm run
test:devices`, or a Playwright script) and check that each new effect is visible and fits the game.

## Done when

- Every new card and perk can show up in offers, works at every rarity, and has a passing check in
  `tests/game.test.cjs`.
- `npm test` passes, including the phone-layout tests, and `npm run format:check` is clean.
- The same `?seed=` still gives the same run. Run it twice and compare, as the `seededRuns` check does.
- Every new feature has graphics that follow the style rules above, and no new sound was added.
- `AGENTS.md` lists the new cards and perks in its progression section.
- The version in `index.html` is bumped.
