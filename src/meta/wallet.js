/* The cores wallet: what carries over between runs. Kept in localStorage, not in `run`.
 *
 *   run ends ──▶ coresForRun() added to the balance (once per run, even after a resume)
 *   ball shop ──▶ buySkin(id) spends cores, equipSkin(id) picks the ball you play with
 *
 * Emits 'walletChanged' after every change so the UI can redraw.
 */
import { emit, on } from '../core/events.js';
import { run } from '../core/state.js';
import { DEFAULT_SKIN, skinById } from './skins.js';

const KEY = 'coreball-wallet';
/** Score points per core earned at the end of a run. */
export const SCORE_PER_CORE = 10;

export const wallet = { cores: 0, owned: [DEFAULT_SKIN], equipped: DEFAULT_SKIN };

function load() {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!data) return;
    if (Number.isFinite(data.cores) && data.cores >= 0) wallet.cores = Math.floor(data.cores);
    if (Array.isArray(data.owned))
      wallet.owned = [
        DEFAULT_SKIN,
        ...data.owned.filter((id) => skinById(id) && id !== DEFAULT_SKIN),
      ];
    if (wallet.owned.includes(data.equipped)) wallet.equipped = data.equipped;
  } catch {
    // A broken save just means a fresh wallet.
  }
}

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(wallet));
  } catch {
    // Private mode / storage full: the wallet still works for this session.
  }
  emit('walletChanged');
}

/** Cores a finished run is worth. */
export const coresForRun = (score = run.scoreTotal) =>
  Math.floor(Math.max(0, score) / SCORE_PER_CORE);

export const owns = (id) => wallet.owned.includes(id);

/** Buy skin `id`. Returns true if bought (false if unknown, owned, or too expensive). */
export function buySkin(id) {
  const skin = skinById(id);
  if (!skin || owns(id) || wallet.cores < skin.price) return false;
  wallet.cores -= skin.price;
  wallet.owned.push(id);
  wallet.equipped = id;
  save();
  return true;
}

/** Play with an owned skin. */
export function equipSkin(id) {
  if (!owns(id)) return false;
  wallet.equipped = id;
  save();
  return true;
}

/** Back to a fresh wallet (tests and a future "reset progress" option). */
export function resetWallet() {
  Object.assign(wallet, { cores: 0, owned: [DEFAULT_SKIN], equipped: DEFAULT_SKIN });
  save();
}

// Pay out once per run. `run.coresAwarded` is saved with the run, so reloading an ended run
// (which ends it again) doesn't pay twice.
on('runStart', () => {
  run.coresAwarded = false;
  run.coresEarned = 0;
});
on('runEnd', () => {
  if (run.coresAwarded) return;
  run.coresAwarded = true;
  run.coresEarned = coresForRun();
  wallet.cores += run.coresEarned;
  save();
});

load();
