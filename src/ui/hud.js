/* COREBALL engine module (split from the former single-file engine). */
import { on } from '../core/events.js';
import { run, session } from '../core/state.js';
import { maxHp } from '../game/perks.js';
import { bossName } from '../game/bosses.js';
import { xpToNext } from '../game/progression.js';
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
  textValue('gray3d', art?.ready ? '3D' : '2D');
  $('gray3d').disabled = !art?.available;
  $('gray3d').setAttribute('aria-pressed', String(!!art?.ready));
  textValue('hp', run.bonus.maxhp ? run.hp + '/' + maxHp() : run.hp);
  textValue('wave', run.wave);
  textValue('cleared', run.cleared);
  textValue('level', run.level);
  textValue('totalscore', run.scoreTotal);
  const need = xpToNext(run.level);
  textValue('shoptitle', run.pendingLevels ? 'LEVEL UP' : 'LEVEL ' + run.level);
  textValue('shopxp', 'XP ' + Math.floor(run.xp) + ' / ' + need);
  textValue(
    'shophelp',
    run.pendingLevels > 1
      ? 'Choose one card · ' + run.pendingLevels + ' picks left.'
      : run.pendingLevels
        ? 'Choose one card. Rarer cards are stronger.'
        : '',
  );
  const xpWidth = Math.min(100, (100 * run.xp) / need).toFixed(1) + '%';
  if (uiValues.xpWidth !== xpWidth) $('xpfill').style.width = uiValues.xpWidth = xpWidth;
  textValue('supercash', run.pendingPerks);
  textValue(
    'perkhelp',
    run.pendingPerks > 1
      ? 'Boss defeated · choose 1 of 3 · ' + run.pendingPerks + ' picks left.'
      : 'Boss defeated · choose 1 of 3 perks.',
  );
  textValue('dmg', run.damage);
  const boss = run.gems.find((g) => g.boss && !g.dead);
  textValue(
    'remaining',
    run.gems.filter((g) => !g.dead).length +
      ' CRYSTALS' +
      (boss ? ' · BOSS: ' + bossName(boss) : ''),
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
