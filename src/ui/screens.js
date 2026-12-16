/* Overlays that follow the run's lifecycle: menus closed on a new run, game-over screen at the end. */
import { on } from '../core/events.js';
import { run, view } from '../core/state.js';
import { lootCtx } from '../render/loot.js';
import { $ } from './dom.js';

on('runStart', () => {
  lootCtx.clearRect(0, 0, view.lootWidth, view.lootHeight);
  $('shop').hidden = true;
  $('supershop').hidden = true;
  $('over').style.display = 'none';
});

on('runEnd', () => {
  $('shop').hidden = true;
  $('supershop').hidden = true;
  $('over').style.display = 'flex';
  $('score').textContent =
    run.scoreTotal + ' POINTS · ' + run.cleared + ' CRYSTALS CLEARED · SEED ' + run.seed;
});
