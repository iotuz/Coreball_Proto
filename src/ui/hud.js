/* COREBALL engine module (split from the former single-file engine). */
import { on } from '../core/events.js';
import { run, session } from '../core/state.js';
import { PERKS, sawPierces } from '../game/perks.js';
import { RARITIES, perkLevelsFor, xpToNext } from '../game/progression.js';
import { isBreatherWave } from '../game/spawning.js';
import { $ } from './dom.js';

export const uiValues = {};

export function textValue(id, value) {
  if (uiValues[id] === value) return;
  uiValues[id] = value;
  $(id).textContent = value;
}

export function update() {
  const art = window.COREBALL_GREY3D;
  textValue('gray3d', '3D GRAPHICS · ' + (art?.ready ? '3D' : '2D'));
  $('gray3d').disabled = !art?.available;
  $('gray3d').setAttribute('aria-pressed', String(!!art?.ready));
  // Boss perk buttons: the offered card's rarity decides how many levels it adds.
  for (const key of Object.keys(PERKS)) {
    const card = run.perkOffer?.find((c) => c.id === key);
    const n = run.superLevels[key];
    const add = card ? perkLevelsFor(card) : 1;
    const effect =
      key === 'saw'
        ? sawPierces(n + add) + ' PIERCES'
        : '+' + (n + add) + (key === 'regen' ? ' HP / WAVE' : ' DMG');
    textValue(
      key + 'level',
      (card ? RARITIES[card.rarity].name + ' · ' : '') +
        'LV ' +
        n +
        ' → ' +
        (n + add) +
        ' · ' +
        effect,
    );
    const button = $('super' + key);
    for (const r of RARITIES)
      button.classList.toggle('rarity-' + r.id, card?.rarity === RARITIES.indexOf(r));
    button.hidden = run.pendingPerks > 0 && !card;
    button.disabled = run.pendingPerks < 1 || !card || run.ended;
  }
  textValue('hp', run.hp);
  textValue('wave', run.wave);
  textValue('cleared', run.cleared);
  textValue('level', run.level);
  textValue('totalscore', run.scoreTotal);
  const need = xpToNext(run.level);
  textValue('levellabel', run.pendingLevels ? '⚒ LEVEL UP!' : '⚒ LEVEL ' + run.level);
  textValue('shoptitle', run.pendingLevels ? 'LEVEL UP' : 'LEVEL ' + run.level);
  textValue('shopxp', 'XP ' + Math.floor(run.xp) + ' / ' + need);
  textValue(
    'shophelp',
    run.pendingLevels > 1
      ? 'Choose one card · ' + run.pendingLevels + ' picks left.'
      : run.pendingLevels
        ? 'Choose one card. Rarer cards are stronger.'
        : 'Destroy crystals to earn XP for the next pick.',
  );
  const xpWidth = Math.min(100, (100 * run.xp) / need).toFixed(1) + '%';
  if (uiValues.xpWidth !== xpWidth) $('xpfill').style.width = uiValues.xpWidth = xpWidth;
  $('openupgrade').classList.toggle('affordable', run.pendingLevels > 0 && !run.ended);
  textValue('supercash', run.pendingPerks);
  textValue('supertokens', String(run.pendingPerks));
  $('opensuper').classList.toggle('available', run.pendingPerks > 0 && !run.ended);
  $('opensuper').disabled = run.ended;
  textValue('dmg', run.damage);
  textValue(
    'remaining',
    run.gems.filter((g) => !g.dead).length +
      ' CRYSTALS' +
      (run.gems.some((g) => g.boss && !g.dead) ? ' · BOSS: PERK REWARD!' : ''),
  );
  textValue(
    'status',
    run.active
      ? session.fastForward
        ? 'FAST FORWARD ×4'
        : 'IN FLIGHT'
      : run.spawnFramesRemaining
        ? 'CRYSTALS EMERGING'
        : isBreatherWave()
          ? 'BREATHER WAVE'
          : 'READY',
  );
  textValue(
    'hint',
    run.active
      ? ''
      : run.spawnFramesRemaining
        ? 'CRYSTALS EMERGING'
        : 'DRAG ANYWHERE · RELEASE TO FIRE',
  );
  const speed = $('fastforward');
  speed.disabled = !run.active;
  speed.setAttribute('aria-pressed', String(session.fastForward));
  textValue('fastforward', session.fastForward ? '⚡ 4×' : '⚡ »');
}

// Redraw whenever game code announces a visible change.
on('changed', update);
