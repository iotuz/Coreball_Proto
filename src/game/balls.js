/* Ball properties derived from upgrades and perks. */
import { run, view } from '../core/state.js';
import { modify } from './perks.js';

export function currentBallRadius() {
  return modify('ballRadius', run.size);
}

export function launchY() {
  return view.FLOOR - currentBallRadius() - 2;
}
