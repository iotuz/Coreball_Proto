/* COREBALL engine module (split from the former single-file engine). */
import { restoreRng, rngState } from '../core/rng.js';
import { run, session, view } from '../core/state.js';
import { CEILING } from '../game/arena.js';
import { launchY } from '../game/balls.js';
import { PERKS, freshPerkLevels } from '../game/perks.js';
import { railAboveLaunchZone } from '../game/placement.js';
import { freshBonus, offerPerks, offerUpgrades } from '../game/progression.js';
import { finishGame, reset } from '../game/run.js';
import { resolveRailOverlaps } from '../game/spawning.js';
import { $ } from '../ui/dom.js';
import { textValue, update } from '../ui/hud.js';

export const UPDATE_RESUME_KEY = 'coreball-update-resume-v1';

session.waitingVersion = null;
session.checkingVersion = false;
session.installingVersion = false;

export function saveForUpdate() {
  const data = {
    schema: 2,
    savedAt: Date.now(),
    floor: view.FLOOR,
    hp: run.hp,
    wave: run.wave,
    cleared: run.cleared,
    scoreTotal: run.scoreTotal,
    damage: run.damage,
    size: run.size,
    extra: run.extra,
    xp: run.xp,
    level: run.level,
    pendingLevels: run.pendingLevels,
    pendingPerks: run.pendingPerks,
    perkOffer: run.perkOffer,
    levelOffer: run.levelOffer,
    bonus: run.bonus,
    origin: run.origin,
    gems: run.gems.filter((g) => !g.dead),
    rails: run.rails,
    coins: run.coins,
    superLevels: run.superLevels,
    perkState: run.perkState,
    coresAwarded: run.coresAwarded,
    coresEarned: run.coresEarned,
    ended: run.ended,
    rng: rngState(),
  };
  sessionStorage.setItem(UPDATE_RESUME_KEY, JSON.stringify(data));
}

/** Convert a V14.0 save (◆ shop economy) to the XP/level economy. */
function migrateSchema1(data) {
  const upgrades = data.damage - 1 + Math.round((data.size - 5) / 0.7) + (data.extra - 1);
  return {
    ...data,
    schema: 2,
    xp: 0,
    level: 1 + Math.max(0, upgrades),
    pendingLevels: 0,
    pendingPerks: data.pendingSuper || 0,
    perkOffer: null,
  };
}

export function resumeAfterUpdate() {
  try {
    const raw = sessionStorage.getItem(UPDATE_RESUME_KEY);
    if (!raw) return;
    let data = JSON.parse(raw);
    if (data.schema === 1) data = migrateSchema1(data);
    if (
      data.schema !== 2 ||
      Date.now() - data.savedAt > 300000 ||
      ![
        'hp',
        'wave',
        'cleared',
        'damage',
        'size',
        'extra',
        'xp',
        'level',
        'pendingLevels',
        'pendingPerks',
        'floor',
      ].every((k) => Number.isFinite(data[k])) ||
      !Array.isArray(data.gems) ||
      !Array.isArray(data.rails) ||
      !data.superLevels
    )
      return;
    ({
      hp: run.hp,
      wave: run.wave,
      cleared: run.cleared,
      damage: run.damage,
      size: run.size,
      extra: run.extra,
      xp: run.xp,
      level: run.level,
      pendingLevels: run.pendingLevels,
      pendingPerks: run.pendingPerks,
      origin: run.origin,
      gems: run.gems,
      rails: run.rails,
      coins: run.coins,
      ended: run.ended,
    } = data);
    run.superLevels = { ...freshPerkLevels(), ...data.superLevels };
    run.coresAwarded = !!data.coresAwarded;
    run.coresEarned = Number.isFinite(data.coresEarned) ? data.coresEarned : 0;
    run.perkState = data.perkState && typeof data.perkState === 'object' ? data.perkState : {};
    // Offers are lists of cards ({ id | type, rarity }); anything else is re-rolled below.
    const cards = (list) =>
      Array.isArray(list) && list.every((c) => c && Number.isInteger(c.rarity));
    run.perkOffer =
      cards(data.perkOffer) && data.perkOffer.every((c) => c.id in PERKS) ? data.perkOffer : null;
    run.levelOffer = cards(data.levelOffer) ? data.levelOffer : null;
    run.bonus = { ...freshBonus(), ...(data.bonus || {}) };
    for (const g of run.gems) g.maxHp ??= g.hp;
    // Continue the same random sequence (older saves have no rng: keep the fresh seed).
    if (restoreRng(data.rng)) run.seed = data.rng.seed >>> 0;
    if (run.pendingPerks > 0 && !run.perkOffer) run.perkOffer = offerPerks();
    if (run.pendingLevels > 0 && !run.levelOffer) run.levelOffer = offerUpgrades();
    run.scoreTotal = Number.isFinite(data.scoreTotal) ? data.scoreTotal : 0;
    const scale = (view.FLOOR - CEILING) / (data.floor - CEILING);
    for (const list of [run.gems, run.rails, run.coins])
      for (const item of list) item.y = CEILING + (item.y - CEILING) * scale;
    run.rails = run.rails.filter(railAboveLaunchZone);
    resolveRailOverlaps();
    run.origin.y = launchY();
    run.active = false;
    session.aim = null;
    session.shopOpen = false;
    session.superPaused = false;
    if (run.ended || run.hp <= 0) finishGame();
    view.gemLayerDirty = true;
    update();
  } catch (error) {
    /* A failed restore must leave the reset game usable. */ reset();
  } finally {
    try {
      sessionStorage.removeItem(UPDATE_RESUME_KEY);
    } catch (error) {}
  }
}

export async function checkForUpdate() {
  if (session.checkingVersion || session.waitingVersion || document.hidden) return;
  session.checkingVersion = true;
  try {
    const url = new URL('./index.html', location.href);
    url.searchParams.set('_update', Date.now());
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) return;
    const html = await response.text(),
      match = html.match(/<title>COREBALL[^<]*V(\d+\.\d+)<\/title>/i),
      current = document.title.match(/V(\d+\.\d+)/);
    if (match && current) {
      const parts = match[1].split('.').map(Number),
        old = current[1].split('.').map(Number);
      if (parts[0] > old[0] || (parts[0] === old[0] && parts[1] > old[1])) {
        session.waitingVersion = match[1];
        textValue('update-notice', 'UPDATE READY · INSTALLING BETWEEN SHOTS');
        $('update-notice').hidden = false;
      }
    }
  } catch (error) {
    /* Keep playing when offline. */
  } finally {
    session.checkingVersion = false;
  }
}

export function installWaitingUpdate() {
  if (
    !session.waitingVersion ||
    session.installingVersion ||
    run.active ||
    session.shopOpen ||
    session.aim ||
    run.spawnFramesRemaining ||
    run.coins.length ||
    run.healingTexts.length ||
    run.rings.some((r) => r.explosion)
  )
    return false;
  try {
    saveForUpdate();
  } catch (error) {
    return false;
  }
  session.installingVersion = true;
  const url = new URL(location.href);
  url.searchParams.set('v', session.waitingVersion);
  location.replace(url.href);
  return true;
}

window.addEventListener('pageshow', checkForUpdate);

window.addEventListener('focus', checkForUpdate);

document.addEventListener?.('visibilitychange', () => {
  if (!document.hidden) checkForUpdate();
});

setInterval(checkForUpdate, 60000);
