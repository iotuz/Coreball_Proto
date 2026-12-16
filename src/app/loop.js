/* COREBALL engine module (split from the former single-file engine). */
import { emit } from '../core/events.js';
import { run, session, view } from '../core/state.js';
import { FAST_IDLE_LIMIT_MS, FAST_MULTIPLIER } from '../game/config.js';
import { advanceEffects } from '../game/effects.js';
import { physics } from '../game/physics.js';
import { endShot } from '../game/run.js';
import { perfMode, render } from '../render/renderer.js';
import { installWaitingUpdate } from './updates.js';
import { update } from '../ui/hud.js';

export function toggleFastForward() {
  if (!run.active) return;
  session.fastForward = !session.fastForward;
  session.fastNoHitMs = 0;
  update();
}

session.last = 0;
session.acc = 0;

export function stepWorld(elapsed) {
  if (session.superPaused || session.shopOpen) {
    session.acc = 0;
    return;
  }
  session.acc += Math.min(50, elapsed);
  if (session.fastForward && run.active && !document.hidden)
    session.fastNoHitMs += Math.min(250, elapsed);
  let n = 0;
  // A pick screen can open mid-step (level-up, boss down): stop right there.
  while (session.acc >= 16.67 && n < 3 && !session.shopOpen) {
    const steps = session.fastForward ? FAST_MULTIPLIER : 1;
    for (let k = 0; k < steps; k++) {
      if ((k > 0 && !run.active) || session.shopOpen) break;
      physics();
      advanceEffects();
    }
    session.acc -= 16.67;
    n++;
  }
  if (session.fastForward && run.active && session.fastNoHitMs >= FAST_IDLE_LIMIT_MS) endShot();
}

export function frame(t) {
  const cpuStart = performance.now();
  const elapsed = session.last ? t - session.last : 16.67;
  session.last = t;
  stepWorld(elapsed);
  if (installWaitingUpdate()) return;
  if (t - session.lastRender >= 15) {
    render(t);
    if (perfMode && session.lastRender) view.frameSamples.push(t - session.lastRender);
    session.lastRender = t;
  }
  if (t - session.lastSample >= 100) {
    emit('changed');
    session.lastSample = t;
  }
  if (perfMode) {
    view.cpuSamples.push(performance.now() - cpuStart);
    if (view.frameSamples.length >= 120) {
      const sorted = view.frameSamples.slice().sort((a, b) => a - b);
      const cpu = view.cpuSamples.slice().sort((a, b) => a - b);
      view.perfOutput.textContent =
        '120 frames: ' +
        (1000 / (view.frameSamples.reduce((a, b) => a + b) / view.frameSamples.length)).toFixed(1) +
        ' FPS | p95 ' +
        sorted[Math.floor(sorted.length * 0.95)].toFixed(1) +
        'ms | CPU p95 ' +
        cpu[Math.floor(cpu.length * 0.95)].toFixed(1) +
        'ms | ' +
        run.gems.filter((g) => !g.dead).length +
        ' gems';
      view.frameSamples = [];
      view.cpuSamples = [];
    }
  }
  requestAnimationFrame(frame);
}
