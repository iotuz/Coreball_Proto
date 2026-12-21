/* COREBALL engine module (split from the former single-file engine). */
import { emit } from '../core/events.js';
import { rand, randomSeed, seedRng } from '../core/rng.js';
import { run, session, view } from '../core/state.js';
import { CEILING } from './arena.js';
import { launchY } from './balls.js';
import { hitGem, shardsAt } from './combat.js';
import { gemRadius } from './gems.js';
import { freshPerkLevels, modify } from './perks.js';
import { distanceToRail, railAboveLaunchZone, railOnBoard } from './placement.js';
import { BOSS_EVERY, freshBonus } from './progression.js';
import { floorDamage } from './difficulty.js';
import { addGems, crystalDescent, resolveRailOverlaps, spawnBoss, spawnCount } from './spawning.js';

/**
 * Start a new run. Pass a whole-number seed to replay a specific run; anything else
 * (e.g. a click event when wired to a button) starts a fresh random one.
 */
export function reset(seed) {
  run.seed = Number.isInteger(seed) && seed > 0 ? seed >>> 0 : randomSeed();
  seedRng(run.seed);
  view.walletFlash = 0;
  run.healingTexts = [];
  run.superLevels = freshPerkLevels();
  run.perkState = {};
  session.superPaused = false;
  session.shopOpen = false;
  run.projectiles = [];
  view.gemLayerDirty = true;
  session.fastForward = false;
  session.fastNoHitMs = 0;
  run.spawnFramesRemaining = 0;
  run.thornsApplied = false;
  run.hp = 100;
  run.wave = 1;
  run.cleared = 0;
  run.xp = 0;
  run.level = 1;
  run.pendingLevels = 0;
  run.pendingPerks = 0;
  run.perkOffer = null;
  run.levelOffer = null;
  run.bonus = freshBonus();
  run.scoreTotal = 0;
  run.damage = 1;
  run.size = 5;
  run.extra = 1;
  run.origin = { x: 180, y: launchY() };
  run.balls = [];
  run.shards = [];
  run.coins = [];
  run.rings = [];
  run.gems = [];
  run.rails = [
    { x: 68, y: 214, len: 68, angle: -0.28 },
    { x: 245, y: 330, len: 76, angle: 0.23 },
  ];
  run.rails = run.rails.filter(railOnBoard);
  session.aim = null;
  run.active = false;
  run.shotFrames = 0;
  run.ended = false;
  view.shake = 0;
  addGems(52, CEILING + 20, view.FLOOR - 88);
  emit('runStart', { seed: run.seed });
  emit('changed');
}

export function finishGame() {
  run.hp = 0;
  run.ended = true;
  run.active = false;
  session.fastForward = false;
  session.aim = null;
  run.balls = [];
  run.projectiles = [];
  session.shopOpen = false;
  session.superPaused = false;
  emit('runEnd');
}

export function endShot() {
  if (run.ended) return;
  if (run.bonus.thorns && !run.thornsApplied) {
    run.thornsApplied = true;
    const bottom = view.FLOOR - (view.FLOOR - CEILING) * 0.2;
    const targets = run.gems.filter((g) => !g.dead && g.y >= bottom);
    if (targets.length) run.rings.push({ thorns: true, life: 24, r: 0, glow: '#36caff' });
    for (const g of targets) hitGem(g, run.bonus.thorns);
    // Let chained explosions and mandatory picks resolve before descent.
    if (session.shopOpen || run.rings.some((r) => r.explosion)) {
      run.active = true;
      run.balls = [];
      run.projectiles = [];
      session.fastForward = false;
      return;
    }
  }
  run.thornsApplied = false;
  run.projectiles = [];
  view.gemLayerDirty = true;
  run.active = false;
  session.fastForward = false;
  session.fastNoHitMs = 0;
  run.balls = [];
  run.gems = run.gems.filter((g) => !g.dead);
  run.wave++;
  let lost = 0;
  for (const g of run.gems) {
    g.y += modify('descent', crystalDescent(g), g);
    if (g.y + gemRadius(g) >= view.FLOOR) {
      lost += floorDamage(g); // game/difficulty.js
      g.dead = true;
    }
  }
  lost = Math.round(modify('floorDamage', lost) * (1 - run.bonus.armor)); // SHIELD, ARMOR
  run.gems = run.gems.filter((g) => !g.dead);
  for (const rail of run.rails) rail.y += 15;
  run.rails = run.rails.filter(railAboveLaunchZone);
  if (
    run.wave % (run.wave <= 20 ? 4 : run.wave <= 40 ? 3 : 2) === 0 &&
    run.rails.length < (run.wave <= 20 ? 2 : run.wave <= 40 ? 3 : 5)
  ) {
    // Bosses never relocate, so a new rail must not be dropped on top of one.
    for (let attempt = 0; attempt < 12; attempt++) {
      const x = rand(58, 302),
        len = rand(45, 85),
        angle = rand(-0.6, 0.6);
      const rail = { x, y: CEILING + 14 + (Math.abs(Math.sin(angle)) * len) / 2, len, angle };
      const blocksBoss = run.gems.some(
        (g) => g.boss && !g.dead && distanceToRail(g.x, g.y, rail) < gemRadius(g) + 9,
      );
      if (!blocksBoss) {
        run.rails.push(rail);
        break;
      }
    }
  }
  emit('descended');
  resolveRailOverlaps();
  const afterDamage = Math.max(0, run.hp - lost);
  run.hp = modify('survivingHp', afterDamage, { shardsAt });
  if (run.hp <= 0) {
    finishGame();
    emit('changed');
    return;
  }
  emit('waveEnd', { wave: run.wave, lost }); // e.g. health regeneration
  if (run.wave % BOSS_EVERY === 0) spawnBoss();
  addGems(spawnCount(), CEILING + 12, CEILING + 66, true);
  emit('waveStart', { wave: run.wave });
  emit('changed');
}
