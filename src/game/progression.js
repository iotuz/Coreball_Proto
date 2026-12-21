/* Run progression: XP and levels, level-up cards, and boss perk rewards — all with rarities.
 *
 *   destroyed crystal ──coin reaches the badge──▶ gainXp ──▶ level up ──▶ 3 random cards
 *   boss destroyed ──▶ grantPerkPick ──▶ 3 perk cards (rare or better) from PERKS
 *
 * Every card rolls a rarity (common → legendary); rarer cards are stronger. Card types differ,
 * so the rarest card is often — not always — the best pick. Offers are rolled from the seeded
 * world RNG and stored on `run`, so a resumed run shows the same cards.
 * Nothing here touches the DOM (see ui/progression.js).
 */
import { emit } from '../core/events.js';
import { random } from '../core/rng.js';
import { run } from '../core/state.js';
import { launchY } from './balls.js';
import { PERKS, completingSynergy, heal, maxHp, sawPierces } from './perks.js';

/** A boss appears on every BOSS_EVERY-th wave. */
export const BOSS_EVERY = 10;
/** Cards offered per level-up and per boss reward. */
export const CHOICES = 3;

export const RARITIES = [
  { id: 'common', name: 'COMMON', weight: 52, bossWeight: 0 },
  { id: 'uncommon', name: 'UNCOMMON', weight: 27, bossWeight: 0 },
  { id: 'rare', name: 'RARE', weight: 13, bossWeight: 55 },
  { id: 'epic', name: 'EPIC', weight: 6, bossWeight: 32 },
  { id: 'legendary', name: 'LEGENDARY', weight: 2, bossWeight: 13 },
];
/** Perk levels a boss card grants, by rarity index. */
const PERK_LEVELS = [1, 1, 1, 2, 3];

/** Default values for the stats level-up cards can raise (reset each run). */
export function freshBonus() {
  return {
    armor: 0,
    xp: 0,
    bombs: 0,
    crit: 0,
    descent: 0,
    blast: 0,
    luck: 0,
    maxhp: 0,
    first: 0,
    bounce: 0,
    thorns: 0,
    reroll: 0,
    lucky: 0,
    execute: 0,
    bombdmg: 0,
    aim: 0,
    secondwind: 0,
  };
}

/** XP needed to go from `level` to `level + 1`. */
export function xpToNext(level) {
  return Math.round(45 * 1.32 ** (level - 1));
}

const pct = (x) => Math.round(x * 100) + '%';
const fmt = (n) => String(Math.round(n * 10) / 10);

/**
 * Level-up card pool. `amounts` is indexed by rarity (common … legendary).
 * `available()` hides a card that would do nothing; `minRarity` raises low rolls.
 */
export const UPGRADES = {
  maxhp: {
    name: 'MAX HP',
    icon: '💗',
    amounts: [10, 20, 30, 40, 50],
    effect: (a) => `+${a} max HP and heal ${a} HP`,
    apply: (a) => {
      run.bonus.maxhp += a;
      heal(a);
    },
  },
  first: {
    name: 'FIRST STRIKE',
    icon: '💥',
    amounts: [1.5, 1.75, 2, 2.5, 3],
    effect: (a) => `Each ball’s first hit deals ×${run.bonus.first + a} damage`,
    apply: (a) => (run.bonus.first += a - 1),
  },
  bounce: {
    name: 'RICOCHET',
    icon: '↗️',
    amounts: [0.25, 0.4, 0.5, 0.75, 1],
    effect: (a) => `+${a} damage per wall bounce until the shot ends`,
    apply: (a) => (run.bonus.bounce += a),
  },
  thorns: {
    name: 'THORNS',
    icon: '🌵',
    amounts: [3, 6, 9, 12, 15],
    effect: (a) => `Deal +${a} damage in the bottom fifth each wave`,
    apply: (a) => (run.bonus.thorns += a),
  },
  reroll: {
    name: 'REROLL',
    icon: '🎲',
    amounts: [1, 1, 2, 2, 3],
    effect: (a) => `Reroll level cards ${a} ${a === 1 ? 'time' : 'times'}`,
    apply: (a) => (run.bonus.reroll += a),
  },
  lucky: {
    name: 'LUCKY SHOT',
    icon: '🍀',
    amounts: [0.03, 0.06, 0.09, 0.12, 0.15],
    available: () => run.bonus.lucky < 0.4,
    effect: (a) => `+${pct(Math.min(a, 0.4 - run.bonus.lucky))} chance to fire double balls`,
    apply: (a) => (run.bonus.lucky = Math.min(0.4, run.bonus.lucky + a)),
  },
  execute: {
    name: 'EXECUTIONER',
    icon: '🪓',
    amounts: [0.05, 0.08, 0.1, 0.15, 0.2],
    available: () => run.bonus.execute < 0.4,
    effect: (a) =>
      `Ball hits finish crystals below ${pct(Math.min(0.4, run.bonus.execute + a))} HP`,
    apply: (a) => (run.bonus.execute = Math.min(0.4, run.bonus.execute + a)),
  },
  bombdmg: {
    name: 'BOMB POWER',
    icon: '💣',
    amounts: [0.2, 0.4, 0.6, 0.8, 1],
    effect: (a) => `+${pct(a)} bomb damage`,
    apply: (a) => (run.bonus.bombdmg += a),
  },
  aim: {
    name: 'LONG SIGHT',
    icon: '🔭',
    amounts: [0.15, 0.25, 0.35, 0.45, 0.6],
    effect: (a) => `+${pct(a)} aim line length`,
    apply: (a) => (run.bonus.aim += a),
  },
  secondwind: {
    name: 'SECOND WIND',
    icon: '❤️‍🩹',
    amounts: [10, 15, 20, 30, 40],
    effect: (a) => `Heal ${a} HP after each boss kill`,
    apply: (a) => (run.bonus.secondwind += a),
  },
  damage: {
    name: 'DAMAGE',
    icon: '⚒',
    amounts: [1, 2, 3, 4, 6],
    effect: (a) => `Ball damage ${run.damage} → ${run.damage + a}`,
    apply: (a) => (run.damage += a),
  },
  size: {
    name: 'BALL SIZE',
    icon: '●',
    amounts: [0.4, 0.6, 0.9, 1.3, 2],
    available: () => run.size < 10,
    effect: (a) => `Ball size ${fmt(run.size)} → ${fmt(Math.min(10, run.size + a))}`,
    apply: (a) => (run.size = Math.min(10, run.size + a)),
  },
  extra: {
    name: 'EXTRA BALL',
    icon: '⁂',
    amounts: [1, 1, 2, 3, 4],
    minRarity: 1,
    available: () => run.extra < 8,
    effect: (a) => `Balls per shot ${run.extra} → ${Math.min(8, run.extra + a)}`,
    apply: (a) => (run.extra = Math.min(8, run.extra + a)),
  },
  heal: {
    name: 'HEAL',
    icon: '✚',
    amounts: [12, 20, 32, 48, 75],
    available: () => run.hp < maxHp(),
    effect: (a) => `Restore ${a} HP now`,
    apply: (a) => heal(a),
  },
  armor: {
    name: 'ARMOR',
    icon: '⛨',
    amounts: [0.05, 0.08, 0.12, 0.17, 0.25],
    available: () => run.bonus.armor < 0.75,
    effect: (a) => `Crystals reaching the floor hurt ${pct(a)} less`,
    apply: (a) => (run.bonus.armor = Math.min(0.75, run.bonus.armor + a)),
  },
  xp: {
    name: 'XP BOOST',
    icon: '✦',
    amounts: [0.08, 0.12, 0.18, 0.26, 0.4],
    effect: (a) => `+${pct(a)} XP from crystals`,
    apply: (a) => (run.bonus.xp += a),
  },
  bombs: {
    name: 'BOMB LUCK',
    icon: '✸',
    amounts: [0.3, 0.5, 0.8, 1.2, 2],
    effect: (a) => `Bomb crystals +${pct(a)} more common`,
    apply: (a) => (run.bonus.bombs += a),
  },
  crit: {
    name: 'CRITICAL HITS',
    icon: '⚡',
    amounts: [0.03, 0.05, 0.08, 0.11, 0.16],
    available: () => run.bonus.crit < 0.6,
    effect: (a) => `+${pct(a)} chance a ball hit deals ×3`,
    apply: (a) => (run.bonus.crit = Math.min(0.6, run.bonus.crit + a)),
  },
  descent: {
    name: 'SLOW DESCENT',
    icon: '⏬',
    amounts: [0.04, 0.06, 0.09, 0.13, 0.18],
    available: () => run.bonus.descent < 0.5,
    effect: (a) => `Crystals sink ${pct(a)} slower each wave`,
    apply: (a) => (run.bonus.descent = Math.min(0.5, run.bonus.descent + a)),
  },
  blast: {
    name: 'BIGGER BLASTS',
    icon: '◎',
    amounts: [0.1, 0.16, 0.24, 0.34, 0.5],
    effect: (a) => `Bomb blast radius +${pct(a)}`,
    apply: (a) => (run.bonus.blast += a),
  },
  luck: {
    name: 'LUCK',
    icon: '☘',
    amounts: [1, 2, 3, 4, 6],
    effect: (a) => `Rarer cards show up more often (+${a})`,
    apply: (a) => (run.bonus.luck += a),
  },
};

/** Roll a rarity index. Luck multiplies the weight of each step up in rarity. */
export function rollRarity(boss = false) {
  const boost = 1 + 0.15 * run.bonus.luck;
  const weights = RARITIES.map((r, i) => (boss ? r.bossWeight : r.weight) * boost ** i);
  let roll = random() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < weights.length; i++) if ((roll -= weights[i]) < 0) return i;
  return weights.length - 1;
}

/** `count` distinct items from `ids`, in seeded random order. */
function pick(ids, count) {
  ids = ids.slice();
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids.slice(0, count);
}

/** Three level-up cards: [{ type, rarity }]. */
/**
 * How often a card type shows up in level-up offers (default 1). Ball damage is what gets you
 * through tougher crystals, so it comes up about twice as often: in ~28% of level-ups (14% before).
 */
export const OFFER_WEIGHTS = { damage: 2.2 };

/** `count` distinct items from `ids`, drawn by weight, in seeded random order. */
function pickWeighted(ids, weight, count) {
  ids = ids.slice();
  const picked = [];
  while (picked.length < count && ids.length) {
    const total = ids.reduce((sum, id) => sum + weight(id), 0);
    let roll = random() * total;
    let i = 0;
    while (i < ids.length - 1 && (roll -= weight(ids[i])) >= 0) i++;
    picked.push(ids.splice(i, 1)[0]);
  }
  return picked;
}

export function offerUpgrades() {
  const types = Object.keys(UPGRADES).filter((t) => UPGRADES[t].available?.() ?? true);
  return pickWeighted(types, (t) => OFFER_WEIGHTS[t] ?? 1, CHOICES).map((type) => ({
    type,
    rarity: Math.max(UPGRADES[type].minRarity || 0, rollRarity()),
  }));
}

export function rerollUpgrades() {
  if (run.ended || !run.levelOffer || !run.pendingLevels || !run.bonus.reroll) return false;
  run.bonus.reroll--;
  run.levelOffer = offerUpgrades();
  emit('changed');
  return true;
}

/** Three boss perk cards: [{ id, rarity }], always rare or better. */
export function offerPerks() {
  return pick(Object.keys(PERKS), CHOICES).map((id) => ({ id, rarity: rollRarity(true) }));
}

/** What a card does, for display. */
export function describeUpgrade(card) {
  const upgrade = UPGRADES[card.type];
  return upgrade.effect(upgrade.amounts[card.rarity]);
}
export const perkLevelsFor = (card) => PERK_LEVELS[card.rarity];

export function gainXp(amount) {
  run.xp += amount * (1 + run.bonus.xp);
  while (run.xp >= xpToNext(run.level)) {
    run.xp -= xpToNext(run.level);
    run.level++;
    run.pendingLevels++;
    if (!run.levelOffer) run.levelOffer = offerUpgrades();
    emit('levelUp', { level: run.level });
  }
}

/** Take level-up card `index` from the current offer. Returns true if applied. */
export function chooseUpgrade(index) {
  const card = run.levelOffer?.[index];
  if (!card || run.pendingLevels < 1 || run.ended) return false;
  const upgrade = UPGRADES[card.type];
  const synergy = completingSynergy(card.type);
  upgrade.apply(upgrade.amounts[card.rarity]);
  run.pendingLevels--;
  run.levelOffer = run.pendingLevels > 0 ? offerUpgrades() : null;
  if (!run.active) run.origin.y = launchY();
  if (synergy) emit('synergy', synergy);
  emit('upgradeChosen', { type: card.type, rarity: card.rarity });
  emit('changed');
  return true;
}

/** A boss was defeated: queue one perk pick (the offer is rolled once and kept). */
export function grantPerkPick() {
  run.pendingPerks++;
  if (!run.perkOffer) run.perkOffer = offerPerks();
  emit('perkEarned');
}

/** Take boss perk `id` from the current offer; its rarity decides how many levels it adds. */
export function choosePerk(id) {
  const card = run.perkOffer?.find((c) => c.id === id);
  if (!card || run.pendingPerks < 1 || run.ended) return false;
  const synergy = completingSynergy(id);
  const oldSaw = run.superLevels.saw;
  run.superLevels[id] = (run.superLevels[id] || 0) + perkLevelsFor(card);
  // A saw picked mid-shot sharpens the balls already in flight.
  if (id === 'saw' && run.active) {
    const added = sawPierces(run.superLevels.saw) - sawPierces(oldSaw);
    for (const ball of run.balls)
      if (ball.live) ball.pierceRemaining = (ball.pierceRemaining || 0) + added;
  }
  if (!run.active) run.origin.y = launchY();
  run.pendingPerks--;
  run.perkOffer = run.pendingPerks > 0 ? offerPerks() : null;
  if (synergy) emit('synergy', synergy);
  emit('perkChosen', { id, rarity: card.rarity });
  emit('changed');
  return true;
}
