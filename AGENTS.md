# COREBALL — notes for coding agents

Mobile-first browser game (PWA): aim, release, and balls bounce through descending crystal waves.
Plain HTML/CSS/JS as native ES modules. No framework. Vite is used only as the dev server and an optional bundler.

## Play it on a phone

- **Live build:** https://iotuz.github.io/Coreball_Proto/ (GitHub Pages serves the `main` branch of
  `iotuz/Coreball_Proto`, the `origin` remote, from the repo root, unbuilt). This is the repo all updates go
  to; `upstream` (askemilling) is no longer used for releases. Open the link on the phone, then:
  - iPhone (Safari): Share → **Add to Home Screen**.
  - Android (Chrome): ⋮ → **Install app** / **Add to Home screen**.
- **Test local changes on a phone (same Wi-Fi):** `npm run dev` prints a `Network:` URL such as
  `http://192.168.x.x:5173/`. Open it on the phone.
- **Sound on iPhone, or the installed-app/offline behaviour:** these need HTTPS. Use a tunnel:
  `npx cloudflared tunnel --url http://localhost:5173` and open the `https://….trycloudflare.com` URL.
- `?seed=123` in the URL replays a specific run. The seed is shown on the game-over screen, so it can be
  quoted in bug reports.

## Commands

| Command                                  | What it does                                                                                  |
| ---------------------------------------- | --------------------------------------------------------------------------------------------- |
| `npm install`                            | Install dev tools (Playwright, Vite, Prettier).                                               |
| `npx playwright install chromium webkit` | Browsers for the tests. WebKit also needs `sudo npx playwright install-deps webkit` on Linux. |
| `npm run dev`                            | Vite dev server, reachable from other devices on the network.                                 |
| `npm test`                               | Game rules + audio tests, then phone-layout tests. Must pass before handing work back.        |
| `npm run test:game`                      | Only `tests/game.test.cjs` (rules, physics, perks, seeds, audio).                             |
| `npm run test:devices`                   | Only `tests/devices.test.cjs` (iPhone SE/13/15 Pro Max, Pixel 7, Galaxy S9+).                 |
| `npm run build`                          | Bundle to `dist/` (relative paths, works under any sub-path).                                 |
| `npm run format`                         | Prettier. `npm run format:check` must be clean.                                               |

Without WebKit the iPhone presets run in Chromium with a warning. Set `COREBALL_REQUIRE_WEBKIT=1` to fail
instead. `COREBALL_SCREENSHOT_DIR=out/` saves a screenshot per device.

## Architecture

`index.html` (markup) → `styles.css` → `src/main.js` imports everything in a fixed order and starts the game.

```
src/
  core/     state.js (run / session / view), rng.js (seeded), events.js (on/emit)
  game/     rules: run.js (reset, endShot, finishGame), physics.js, combat.js, spawning.js,
            placement.js, gems.js, balls.js, arena.js (W, CEILING), progression.js (XP, levels, boss perk
            picks), perks.js, bosses.js (boss types), difficulty.js, super.js (projectiles), effects.js, config.js
  render/   canvas drawing: renderer.js, gem-layer.js, sprites, loot, crystals3d.js (WebGL/software 3D)
  meta/     wallet.js (cores, owned skins; localStorage), skins.js (ball skin list)
  ui/       DOM: hud.js, progression.js (level-up + boss perk screens), ball-shop.js, screens.js, controls.js, music-fader.js
  input/    aim.js (pointer drag → shot)
  audio/    audio.js (Web Audio + iOS handling, window.COREBALL_AUDIO), sfx.js
  app/      loop.js (fixed-tick loop, frame), updates.js (auto-update + save/resume)
  debug/    globals.js — exposes engine names on window for tests and the console
```

Progression (decided with the user; don't bring back an in-run currency shop without asking — the
cosmetic ball shop below is the only shop):

- Destroyed crystals drop coins that fly to the level badge and become **XP** (`gainXp`). The top bar under
  HP / wave is the XP bar. Each level (`xpToNext`, rising cost) offers **3 random cards** from `UPGRADES`
  (damage, ball size, extra ball, heal, armor, XP boost, bomb luck, critical hits, slow descent, bigger
  blasts, luck, max HP, first strike, ricochet, thorns, reroll, lucky shot, executioner,
  bomb power, long sight, second wind). Rerolls replace the three level cards without spending a pick.
- **Difficulty** lives in `game/difficulty.js`. New crystals (and bosses) get HP = base tier HP ×
  `crystalScale()`: `waveScale()` compounds every wave (`WAVE_GROWTH`), and `buildPower()` estimates how
  hard the build hits, of which HP follows `POWER_SHARE`. Upgrades always pay off, but the board can't
  collapse. Damage not dealt by the ball itself (bombs, perk projectiles, blasts, thorns) is multiplied by
  `waveScale()`. A new card or perk that adds damage must be counted in `buildPower()`.
- Floor damage uses a crystal's remaining share of its _base_ tier HP (`floorDamage()` in
  `game/difficulty.js`), so scaled HP never turns one crystal into a 40-HP hit.
- Level-up offers are drawn by `OFFER_WEIGHTS` in `game/progression.js` (default 1). DAMAGE has 2.2, so
  it shows up in about 28% of level-ups.
- There is deliberately **no ball speed card**: the 4× button already speeds shots up.
- Every card rolls a **rarity**: common (white) · uncommon (green) · rare (blue) · epic (purple) · legendary
  (gold). Weights are in `RARITIES`, and the effect strength comes from each card's `amounts[rarity]`.
  Card types differ, so the rarest card is often, but not always, the best pick. Luck shifts the odds up.
- A **boss every 10 waves** (`BOSS_EVERY`). Defeating it offers 3 perk cards from `PERKS` (sideguns, saw
  blades, regen, chain lightning, blast core, giant slayer, shield, vampire, splitter, homing,
  frost, gravity well, phoenix, twin cannon), always rare or better. Rarity
  decides how many perk levels a pick adds (rare 1, epic 2, legendary 3). A new perk only needs an entry in
  `game/perks.js` with `name`, `description`, `effect(level)` and an emoji `icon` (or an SVG `art`
  template `perkart-<id>` in `index.html`). Counters a perk keeps go in `run.perkState[id]`. New level-up
  cards only need an entry in `UPGRADES`, and their effect goes into the rules via `run.bonus`.
- **Boss types** live in `game/bosses.js` (`BOSS_TYPES`): plain, spawner, armored, splitter, shielded.
  The first boss is always plain, later ones roll a type from the seeded RNG. A splitter's perk pick only
  comes when its last mini-boss (`g.mini`, same `g.family`) dies. Their effects are drawn in
  `render/boss-effects.js` from `g.bossType`, `g.armored`, and rings flagged `armorBlock`, `spawnPulse` or
  `split`.
- Synergies in `game/perks.js` activate automatically. Saw + chain gives Storm Saw, core + Bigger Blasts
  gives Chain Reaction, vampire + shield gives Blood Shield, guns + homing gives Smart Rounds, and
  slayer + frost gives Shatter. The pick that completes a pair displays a gold hint.
- Both choice screens pop up **the moment** a pick is earned, even mid-shot, and pause the game
  (`session.shopOpen`) until a card is chosen. There is no close button. Several pending picks come one after
  another, level-ups first, then boss perks (`promptChoice` in `ui/progression.js`).

Ball shop (cosmetic only, between and during runs):

- At the end of a run its score becomes **cores** (`coresForRun`, score ÷ `SCORE_PER_CORE`), paid once per
  run (`run.coresAwarded`, saved). The wallet (`meta/wallet.js`) lives in localStorage key
  `coreball-wallet`, not in `run`, and emits `walletChanged`.
- Skins are data in `meta/skins.js` (id, name, price, rarity, blurb). Each needs art in
  `render/ball-skins.js` as `BALL_ART[id](ctx, x, y, r, t)`; `drawOrb` draws the equipped skin. Skins never
  change the rules.
- The shop (`ui/ball-shop.js`) opens from **◆ SHOP** in the bottom row (pauses via `session.superPaused`)
  or from the game-over screen. It never opens over a level-up / boss-perk pick.

Rules of the road:

- **State:** `run` is one playthrough. `reset()` resets it and it is saved across updates. `session` holds
  input and flow. `view` holds screen-derived values. Mutate the fields directly (`run.hp -= 5`).
- **Randomness:** gameplay uses `rand / ri / chance / random` from `core/rng.js` (seeded). Purely visual
  randomness uses `fxRand / fxRi`. Never use `Math.random()` in game rules, or seeds stop reproducing runs.
- **Dependencies point downward:** `game/` must not import `ui/`, `render/` or `app/`. Announce changes with
  `emit('changed')` or another event (see the list in `core/events.js`) and let the UI subscribe. There
  should be no import cycles.
- **Perks** live in `game/perks.js` as data: `hooks` (react to events) and `modifiers` (adjust values via
  `modify(stat, value, context)`, e.g. `hitDamage`, `floorDamage`, `pierces`, `ballRadius`). Add new upgrades there rather than inside physics.
- The tests drive the game through the globals in `debug/globals.js`. A new export is picked up only if that
  file imports the module, so keep its import list complete when adding a module.

## Shipping

- The version lives **only** in `index.html` (`<title>COREBALL · CRYSTAL STORM V14.5</title>` and the `.sub`
  line). Installed copies compare that title with the live one and reload between shots when it is newer,
  so **bump it for every release**.
- `sw.js` is network-first (always fresh online, cached for offline). It needs no edits for normal releases
  and does not register on localhost.
- Don't commit or push unless the user asks. Pushing to `main` on `origin` (iotuz) deploys to everyone
  within a minute or two.
