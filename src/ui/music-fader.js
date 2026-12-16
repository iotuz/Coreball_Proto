/* COREBALL engine module (split from the former single-file engine). */
import { $ } from './dom.js';

export function setupMusicFader() {
  const button = $('music'),
    panel = $('musicfader'),
    fill = $('musicfill'),
    thumb = $('musicthumb'),
    output = $('musicvolume');
  let heldPointer = null,
    startY = 0,
    startVolume = 0,
    holdTimer = null,
    adjusting = false;
  const refresh = () => {
    const volume = window.COREBALL_AUDIO.getMusicVolume();
    fill.style.height = volume * 100 + '%';
    thumb.style.bottom = 'calc(' + volume * 100 + '% - 6px)';
    output.textContent = Math.round(volume * 100) + '%';
  };
  const hide = () => {
    clearTimeout(holdTimer);
    holdTimer = null;
    panel.hidden = true;
    adjusting = false;
    heldPointer = null;
  };
  button.addEventListener('contextmenu', (event) => event.preventDefault());
  button.addEventListener('pointerdown', (event) => {
    if (event.isPrimary === false || event.button > 0) return;
    heldPointer = event.pointerId;
    startY = event.clientY;
    startVolume = window.COREBALL_AUDIO.getMusicVolume();
    adjusting = false;
    button.setPointerCapture(event.pointerId);
    holdTimer = setTimeout(() => {
      if (heldPointer === null) return;
      adjusting = true;
      const rect = button.getBoundingClientRect();
      panel.style.left =
        Math.max(8, Math.min(window.innerWidth - 92, rect.left + rect.width / 2 - 42)) + 'px';
      panel.style.top = Math.max(12, rect.top - 214) + 'px';
      refresh();
      panel.hidden = false;
    }, 350);
  });
  button.addEventListener('pointermove', (event) => {
    if (event.pointerId !== heldPointer || !adjusting) return;
    event.preventDefault();
    window.COREBALL_AUDIO.setMusicVolume(startVolume + (startY - event.clientY) / 150);
    refresh();
  });
  button.addEventListener('pointerup', (event) => {
    if (event.pointerId !== heldPointer) return;
    const wasAdjusting = adjusting;
    hide();
    if (button.hasPointerCapture(event.pointerId)) button.releasePointerCapture(event.pointerId);
    if (!wasAdjusting) window.COREBALL_AUDIO.toggleMusic();
  });
  button.addEventListener('pointercancel', hide);
  button.addEventListener('lostpointercapture', hide);
  button.onclick = (event) => {
    if (event.detail === 0) window.COREBALL_AUDIO.toggleMusic();
  };
}
