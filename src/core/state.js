/* COREBALL shared mutable state, in three groups.
 * Modules read and write fields directly (run.hp, view.FLOOR, ...). */

/** One playthrough: reset by reset(), saved across app updates. */
export const run = {
  seed: 0,
  hp: undefined,
  wave: undefined,
  cleared: undefined,
  xp: 0,
  level: 1,
  pendingLevels: 0,
  pendingPerks: 0,
  perkOffer: null,
  levelOffer: null,
  /** Stats raised by level-up cards (see freshBonus in game/progression.js). */
  bonus: {},
  thornsApplied: false,
  scoreTotal: undefined,
  damage: undefined,
  size: undefined,
  extra: undefined,
  superLevels: {}, // boss perk levels by id (game/perks.js)
  perkState: {}, // per-perk counters, e.g. vampire kills
  coresAwarded: false, // this run's cores are already in the wallet (meta/wallet.js)
  coresEarned: 0,
  gems: [],
  balls: [],
  shards: [],
  coins: [],
  rings: [],
  rails: [],
  projectiles: [],
  healingTexts: [],
  origin: undefined,
  active: undefined,
  shotFrames: undefined,
  ended: false,
  spawnFramesRemaining: 0,
};

/** Input and flow for the current page: aiming, open menus, fast-forward, loop timing. */
export const session = {
  aim: undefined,
  shopOpen: false,
  superPaused: false,
  fastForward: false,
  fastNoHitMs: 0,
  last: undefined,
  acc: undefined,
  lastRender: undefined,
  lastSample: undefined,
  waitingVersion: undefined,
  checkingVersion: undefined,
  installingVersion: undefined,
};

/** Screen-derived values and render caches; recomputed from the device, never saved. */
export const view = {
  H: undefined,
  FLOOR: undefined,
  DPR: undefined,
  shake: 0,
  gemLayerDirty: undefined,
  lootLayout: undefined,
  lootWidth: undefined,
  lootHeight: undefined,
  lootDpr: undefined,
  walletFlash: undefined,
  perfOutput: undefined,
  frameSamples: undefined,
  cpuSamples: undefined,
  greyRenderWasReady: undefined,
};
