/* Level-up and boss-perk screens. They open on their own between shots when a pick is
 * waiting (never mid-shot), and can be reopened from the two footer buttons.
 * Closing a screen keeps the pick for later. */
import { on } from '../core/events.js';
import { run, session, view } from '../core/state.js';
import { PERKS } from '../game/perks.js';
import {
  RARITIES,
  UPGRADES,
  choosePerk,
  chooseUpgrade,
  describeUpgrade,
} from '../game/progression.js';
import { unlockAudio } from '../audio/sfx.js';
import { $ } from './dom.js';
import { update } from './hud.js';

function open(id) {
  if (id === 'shop') renderLevelCards();
  session.aim = null;
  session.shopOpen = true;
  $(id === 'shop' ? 'supershop' : 'shop').hidden = true;
  $(id).hidden = false;
  update();
}

function close(id) {
  $(id).hidden = true;
  session.shopOpen = !$('shop').hidden || !$('supershop').hidden;
  update();
}

/** True while it's safe to interrupt: between shots, nothing still flying or emerging. */
function quietMoment() {
  return (
    !run.active &&
    !run.ended &&
    !session.shopOpen &&
    !session.aim &&
    !run.spawnFramesRemaining &&
    !run.coins.length
  );
}

// Open a screen automatically once per new pick (not again if the player closed it).
let prompted = { wave: 0, levels: 0, perks: 0 };
export function maybePromptChoice() {
  if (!quietMoment()) return;
  const fresh =
    prompted.wave !== run.wave ? { wave: run.wave, levels: 0, perks: 0 } : { ...prompted };
  if (run.pendingLevels > fresh.levels) {
    prompted = { ...fresh, levels: run.pendingLevels, perks: run.pendingPerks };
    open('shop');
  } else if (run.pendingPerks > fresh.perks) {
    prompted = { ...fresh, levels: run.pendingLevels, perks: run.pendingPerks };
    open('supershop');
  } else prompted = { ...fresh, levels: run.pendingLevels, perks: run.pendingPerks };
}
on('changed', maybePromptChoice);
on('runStart', () => (prompted = { wave: 0, levels: 0, perks: 0 }));

// Level-up cards are rebuilt whenever a new offer is rolled.
let shownOffer;
function renderLevelCards() {
  if (run.levelOffer === shownOffer && $('levelcards').childElementCount) return;
  shownOffer = run.levelOffer;
  const cards = (run.levelOffer || []).map((card, index) => {
    const upgrade = UPGRADES[card.type];
    const rarity = RARITIES[card.rarity];
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'card rarity-' + rarity.id;
    button.disabled = run.pendingLevels < 1 || run.ended;
    const parts = [
      ['card-icon', upgrade.icon],
      ['card-rarity', rarity.name],
      ['card-name', upgrade.name],
      ['card-effect', describeUpgrade(card)],
    ];
    for (const [className, text] of parts) {
      const span = document.createElement('span');
      span.className = className;
      span.textContent = text;
      button.append(span);
    }
    button.onclick = () => {
      unlockAudio();
      if (!chooseUpgrade(index)) return;
      window.COREBALL_AUDIO.playUpgrade();
      if (run.pendingLevels < 1) {
        close('shop');
        if (run.pendingPerks > 0) open('supershop');
      } else renderLevelCards();
    };
    return button;
  });
  $('levelcards').replaceChildren(...cards);
}
on('changed', renderLevelCards);
on('runStart', () => (shownOffer = undefined));

for (const id of Object.keys(PERKS))
  $('super' + id).onclick = () => {
    if (!choosePerk(id)) return;
    window.COREBALL_AUDIO.playSuperUpgrade();
    if (run.pendingPerks < 1) close('supershop');
  };

$('openupgrade').onclick = () => {
  if (run.ended) return;
  open('shop');
};

$('opensuper').onclick = () => {
  if (run.ended) return;
  open('supershop');
};

$('closeshop').onclick = () => close('shop');
$('closesuper').onclick = () => close('supershop');

$('gray3d').onclick = () => {
  const art = window.COREBALL_GREY3D;
  if (!art?.available) return;
  art.setEnabled(!art.enabled);
  view.gemLayerDirty = true;
  update();
};
