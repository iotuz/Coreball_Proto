/* COREBALL engine module (split from the former single-file engine). */

export function unlockAudio() {
  return window.COREBALL_AUDIO.unlock();
}

export function sound(kind) {
  window.COREBALL_AUDIO.play(kind);
}
