/* Level-up and boss-perk screens. They open the moment a pick is earned (even mid-shot),
 * pause the game, and can't be closed: the only way out is to choose a card.
 * Several picks waiting are shown one after another, level-ups first. */
import { on } from '../core/events.js';
import { run, session, view } from '../core/state.js';
import { PERKS, completingSynergy } from '../game/perks.js';
import {
  RARITIES,
  UPGRADES,
  choosePerk,
  chooseUpgrade,
  rerollUpgrades,
  describeUpgrade,
  perkLevelsFor,
} from '../game/progression.js';
import { unlockAudio } from '../audio/sfx.js';
import { $ } from './dom.js';
import { update } from './hud.js';

/** Which screen should be up right now: 'shop' (level-up), 'supershop' (boss perk) or none. */
function wantedScreen() {
  if (run.ended) return null;
  if (run.pendingLevels > 0 && run.levelOffer) return 'shop';
  if (run.pendingPerks > 0 && run.perkOffer) return 'supershop';
  return null;
}

/** Show the screen for the next pick (or none), pausing the game while one is up. */
export function promptChoice() {
  const wanted = wantedScreen();
  if (wanted === 'shop') {
    // A Bigger Blasts pick can change the hints on an already rolled boss offer.
    shownPerkOffer = undefined;
    renderLevelCards();
  }
  if (wanted === 'supershop') renderPerkCards();
  for (const id of ['shop', 'supershop']) {
    const show = id === wanted;
    if ($(id).hidden === show) $(id).hidden = !show;
  }
  if (wanted && !session.shopOpen) session.aim = null; // drop a drag in progress
  if (session.shopOpen !== !!wanted) {
    session.shopOpen = !!wanted;
    update();
  }
}
for (const type of ['levelUp', 'perkEarned', 'changed', 'runStart', 'runEnd'])
  on(type, promptChoice);

const banners = [];
let bannerTimer;
function showNextBanner() {
  if (session.shopOpen || bannerTimer || !banners.length) return;
  const banner = $('synergy');
  banner.textContent = 'SYNERGY: ' + banners.shift();
  banner.hidden = false;
  bannerTimer = setTimeout(() => {
    banner.hidden = true;
    bannerTimer = null;
    showNextBanner();
  }, 2000);
}
on('synergy', ({ name }) => banners.push(name));
on('changed', showNextBanner);
for (const event of ['runStart', 'runEnd'])
  on(event, () => {
    clearTimeout(bannerTimer);
    bannerTimer = null;
    banners.length = 0;
    $('synergy').hidden = true;
  });

function card(rarity, parts, id) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'card rarity-' + RARITIES[rarity].id;
  for (const [className, content] of parts) {
    const span = document.createElement('span');
    span.className = className;
    if (typeof content === 'string') span.textContent = content;
    else span.append(content);
    button.append(span);
  }
  const synergy = completingSynergy(id);
  if (synergy) {
    const tag = document.createElement('span');
    tag.className = 'synergy-tag';
    tag.textContent = '⚡ SYNERGY';
    tag.title = synergy.name + ' · ' + synergy.description;
    button.querySelector('.card-rarity').append(tag);
  }
  return button;
}

// Cards are rebuilt only when a new offer is rolled.
let shownLevelOffer, shownPerkOffer;

$('reroll').onclick = rerollUpgrades;
function renderLevelCards() {
  $('reroll').hidden = !run.bonus.reroll;
  $('reroll').textContent = '🎲 REROLL ×' + run.bonus.reroll;
  if (run.levelOffer === shownLevelOffer) return;
  shownLevelOffer = run.levelOffer;
  const cards = (run.levelOffer || []).map((offer, index) => {
    const upgrade = UPGRADES[offer.type];
    const button = card(
      offer.rarity,
      [
        ['card-icon', upgrade.icon],
        ['card-rarity', RARITIES[offer.rarity].name],
        ['card-name', upgrade.name],
        ['card-effect', describeUpgrade(offer)],
      ],
      offer.type,
    );
    button.onclick = () => {
      unlockAudio();
      if (!chooseUpgrade(index)) return;
      window.COREBALL_AUDIO.playUpgrade();
      promptChoice();
    };
    return button;
  });
  $('levelcards').replaceChildren(...cards);
}

/** The original three perks keep their SVG art (templates in index.html); newer ones use an emoji. */
function perkIcon(perk) {
  const template = perk.art && $('perkart-' + perk.art);
  return template ? template.content.cloneNode(true) : perk.icon;
}

function renderPerkCards() {
  if (run.perkOffer === shownPerkOffer) return;
  shownPerkOffer = run.perkOffer;
  const cards = (run.perkOffer || []).map((offer) => {
    const perk = PERKS[offer.id];
    const now = run.superLevels[offer.id] || 0;
    const next = now + perkLevelsFor(offer);
    const button = card(
      offer.rarity,
      [
        ['card-icon', perkIcon(perk)],
        ['card-rarity', RARITIES[offer.rarity].name + ' · LV ' + now + ' → ' + next],
        ['card-name', perk.name],
        ['card-effect', perk.effect(next)],
        ['card-note', perk.description],
      ],
      offer.id,
    );
    button.onclick = () => {
      unlockAudio();
      if (!choosePerk(offer.id)) return;
      window.COREBALL_AUDIO.playSuperUpgrade();
      promptChoice();
    };
    return button;
  });
  $('perkcards').replaceChildren(...cards);
}

on('runStart', () => (shownLevelOffer = shownPerkOffer = undefined));

$('gray3d').onclick = () => {
  const art = window.COREBALL_GREY3D;
  if (!art?.available) return;
  art.setEnabled(!art.enabled);
  view.gemLayerDirty = true;
  update();
};
