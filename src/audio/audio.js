/* Self-contained module: publishes its API on window.COREBALL_*; imported by src/main.js in a fixed order. */
/* COREBALL sample playback. Resume is gesture-backed; first sounds wait for readiness. */
(() => {
  const files = {
    hit: './assets/audio/rejected.wav',
    crystal0: './assets/audio/gem-crush-grey.wav',
    crystal1: './assets/audio/gem-crush-white.wav',
    crystal2: './assets/audio/gem-crush-green.wav',
    crystal3: './assets/audio/gem-crush-blue.wav',
    crystal4: './assets/audio/gem-crush-purple.wav',
    crystal5: './assets/audio/gem-crush-orange.wav',
    crystal6: './assets/audio/gem-crush-red.wav',
    crystal7: './assets/audio/gem-crush-black.wav',
    crystal8: './assets/audio/gem-crush-black.wav',
    crystal9: './assets/audio/gem-crush-black.wav',
    crystal: './assets/audio/gem-shatter-v14.wav',
    bomb: './assets/audio/explosion-ios.wav',
    upgrade: './assets/audio/upgrade.wav',
    superupgrade: './assets/audio/super-upgrade.wav',
    music: './assets/audio/cosmic-drone-v14.wav',
  };
  let ctx = null,
    master = null,
    compressor = null,
    sfxBus = null,
    musicBus = null,
    decodeJob = null,
    unlocked = false,
    silentMedia = null,
    lastError = '',
    pending = [];
  let musicEnabled = false,
    musicSource = null,
    musicGain = null,
    musicBuffer = null,
    musicElement = null,
    musicVolume = 0.6;
  try {
    musicEnabled = localStorage.getItem('coreball-music') === 'on';
    const saved = Number.parseFloat(localStorage.getItem('coreball-music-volume'));
    if (Number.isFinite(saved)) musicVolume = Math.max(0, Math.min(1, saved));
  } catch {}
  const buffers = {},
    active = new Set(),
    lastPlayed = {
      crystal0: -Infinity,
      crystal1: -Infinity,
      crystal2: -Infinity,
      crystal3: -Infinity,
      crystal4: -Infinity,
      crystal5: -Infinity,
      crystal6: -Infinity,
      crystal7: -Infinity,
      crystal8: -Infinity,
      crystal9: -Infinity,
      crystal: -Infinity,
      bomb: -Infinity,
      upgrade: -Infinity,
      hit: -Infinity,
      bosshit: -Infinity,
      boss: -Infinity,
      superupgrade: -Infinity,
    };
  const limits = {
    crystal0: 0.34,
    crystal1: 0.34,
    crystal2: 0.34,
    crystal3: 0.34,
    crystal4: 0.34,
    crystal5: 0.4,
    crystal6: 0.34,
    crystal7: 0.34,
    crystal8: 0.34,
    crystal9: 0.34,
    crystal: 0.065,
    bomb: 0.12,
    upgrade: 0.14,
    hit: 0.052,
    bosshit: 0.075,
    boss: 0.2,
    superupgrade: 0.18,
  };
  const volumes = {
    crystal0: 0.48,
    crystal1: 0.44,
    crystal2: 0.44,
    crystal3: 0.44,
    crystal4: 0.44,
    crystal5: 0.42,
    crystal6: 0.44,
    crystal7: 0.44,
    crystal8: 0.44,
    crystal9: 0.44,
    crystal: 0.19,
    bomb: 0.58,
    upgrade: 0.55,
    hit: 0.26,
    bosshit: 0.36,
    boss: 0.5,
    superupgrade: 0.6,
  };
  const counts = { crystal: 0, bomb: 0, upgrade: 0, hit: 0, bosshit: 0, boss: 0, superupgrade: 0 };
  // Diagnostics only: per-tier crystal sounds (crystal0…crystal9) count as 'crystal'.
  const countPlay = (kind, bucket = counts) => {
    const key = kind.startsWith('crystal') ? 'crystal' : kind;
    bucket[key] = (bucket[key] || 0) + 1;
  };
  const fallbackCounts = {};
  const generatedKinds = ['bosshit', 'boss'];
  function requestSample(url) {
    return fetch(url)
      .then((r) => {
        if (!r.ok) throw Error('Audio HTTP ' + r.status);
        return r.arrayBuffer();
      })
      .catch((error) => {
        lastError = error.message;
        return null;
      });
  }
  const requests = Object.fromEntries(
    Object.entries(files).map(([kind, url]) => [kind, requestSample(url)]),
  );
  function decodeSamples() {
    const job = Promise.all(
      Object.entries(requests).map(async ([kind, request]) => {
        const raw = await request;
        if (!raw) return;
        buffers[kind] = await ctx.decodeAudioData(raw.slice(0));
      }),
    );
    job.catch(() => {});
    return job;
  }
  function label(ready) {
    const b = document.getElementById('soundtest');
    if (b) {
      b.textContent = lastError ? '♫ RETRY SOUND' : '♫ SOUND';
      b.dataset.audioState = ready ? 'ready' : lastError ? 'error' : 'locked';
      b.title = ready
        ? 'Sound ready — tap to preview'
        : lastError || 'Tap to enable and test sound';
      b.setAttribute('aria-label', ready ? 'Preview game sounds' : 'Enable game sounds');
    }
  }
  function stopVoices() {
    for (const source of active)
      try {
        source.stop();
      } catch {}
    active.clear();
  }

  function makeSyntheticSamples() {
    const sr = ctx.sampleRate;
    const crack = ctx.createBuffer(1, Math.ceil(sr * 0.19), sr),
      shell = crack.getChannelData(0);
    let seed = 8731,
      previous = 0;
    for (let i = 0; i < shell.length; i++) {
      const t = i / sr;
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const noise = seed / 2147483648 - 1,
        high = noise - previous * 0.82;
      previous = noise;
      let clicks = 0;
      for (const [at, level, decay] of [
        [0, 1, 0.006],
        [0.017, 0.66, 0.009],
        [0.043, 0.42, 0.012],
        [0.078, 0.23, 0.015],
      ])
        if (t >= at) clicks += level * Math.exp(-(t - at) / decay);
      const shellTone =
        Math.sin(2 * Math.PI * 1840 * t) * Math.exp(-t / 0.028) +
        0.35 * Math.sin(2 * Math.PI * 3170 * t) * Math.exp(-t / 0.018);
      shell[i] = Math.tanh(high * clicks * 0.45 + shellTone * 0.13) * 0.75;
    }
    buffers.hit = crack;
    const reward = ctx.createBuffer(1, Math.ceil(sr * 1.85), sr),
      song = reward.getChannelData(0),
      notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
    for (let i = 0; i < song.length; i++) {
      const t = i / sr;
      let value = 0;
      for (let n = 0; n < notes.length; n++) {
        const u = t - n * 0.095;
        if (u < 0) continue;
        const env = (1 - Math.exp(-u / 0.003)) * Math.exp(-u / (0.48 + n * 0.035));
        value +=
          env *
          (Math.sin(2 * Math.PI * notes[n] * u) +
            0.22 * Math.sin(2 * Math.PI * notes[n] * 2.76 * u) * Math.exp(-u / 0.18)) *
          0.105;
      }
      const chord =
        (Math.sin(2 * Math.PI * 261.63 * t) +
          0.6 * Math.sin(2 * Math.PI * 329.63 * t) +
          0.5 * Math.sin(2 * Math.PI * 392 * t)) *
        (1 - Math.exp(-t / 0.025)) *
        Math.exp(-t / 0.42) *
        0.1;
      const sparkle =
        Math.sin(2 * Math.PI * 3135.96 * t) *
        Math.sin(2 * Math.PI * 7 * t) *
        (1 - Math.exp(-t / 0.12)) *
        Math.exp(-t / 0.5) *
        0.025;
      song[i] = Math.tanh((value + chord + sparkle) * 1.35) * Math.min(1, (1.85 - t) / 0.12);
    }
    buffers.superupgrade = reward;
    buffers.boss = reward;
    buffers.bosshit = crack;
  }

  function makeContext() {
    const Constructor = window.AudioContext || window.webkitAudioContext;
    if (!Constructor) throw Error('Web Audio is unavailable');
    ctx = new Constructor({ latencyHint: 'interactive' });
    master = ctx.createGain();
    master.gain.value = 0.82;
    sfxBus = ctx.createGain();
    sfxBus.gain.value = 0.92;
    musicBus = ctx.createGain();
    musicBus.gain.value = 0.82;
    compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -11;
    compressor.knee.value = 10;
    compressor.ratio.value = 5;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.16;
    sfxBus.connect(master);
    musicBus.connect(master);
    master.connect(compressor);
    compressor.connect(ctx.destination);
    makeSyntheticSamples();
    decodeJob = decodeSamples();
  }
  function duckMusic() {
    if (!musicGain || !ctx) return;
    const base = musicVolume * 0.65,
      now = ctx.currentTime;
    musicGain.gain.cancelScheduledValues(now);
    musicGain.gain.setValueAtTime(Math.max(0.0001, musicGain.gain.value), now);
    musicGain.gain.linearRampToValueAtTime(base * 0.58, now + 0.018);
    musicGain.gain.setTargetAtTime(base, now + 0.08, 0.2);
  }
  function playFallback(kind) {
    const url = files[kind];
    if (!url || kind === 'music' || document.hidden) return false;
    try {
      const audio = new Audio(url);
      audio.preload = 'auto';
      audio.volume = Math.min(1, (volumes[kind] || 0.35) * 1.35);
      audio.addEventListener('ended', () => audio.remove());
      const started = audio.play();
      if (started) started.catch(() => {});
      countPlay(kind, fallbackCounts);
      return true;
    } catch {
      return false;
    }
  }
  function playNow(kind, force = false) {
    if (!unlocked || !ctx || ctx.state !== 'running' || !buffers[kind] || document.hidden)
      return !buffers[kind] && playFallback(kind);
    const now = ctx.currentTime;
    if (!force && limits[kind] && now - lastPlayed[kind] < limits[kind]) return false;
    if (!force && (kind === 'crystal' || kind === 'hit') && active.size >= 12) return false;
    lastPlayed[kind] = now;
    const source = ctx.createBufferSource(),
      gain = ctx.createGain(),
      filter = ctx.createBiquadFilter();
    source.buffer = buffers[kind];
    source.playbackRate.value =
      kind === 'crystal' || kind === 'hit' || kind === 'bosshit'
        ? 0.91 + Math.random() * 0.16
        : kind === 'bomb'
          ? 0.94 + Math.random() * 0.09
          : kind === 'boss'
            ? 0.72 + Math.random() * 0.08
            : 1;
    filter.type = kind === 'bomb' || kind === 'boss' ? 'lowpass' : 'highpass';
    filter.frequency.value =
      kind === 'bomb'
        ? 3100
        : kind === 'boss'
          ? 2300
          : kind === 'crystal'
            ? 520
            : kind === 'hit' || kind === 'bosshit'
              ? 900
              : 240;
    filter.Q.value = kind === 'bomb' ? 1.2 : 0.55;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volumes[kind] * (0.93 + Math.random() * 0.12), now + 0.006);
    source.connect(gain);
    gain.connect(filter);
    let tail = filter;
    if (ctx.createStereoPanner) {
      const pan = ctx.createStereoPanner();
      pan.pan.value = kind === 'bomb' || kind === 'boss' ? 0 : Math.random() * 1.1 - 0.55;
      filter.connect(pan);
      tail = pan;
      source._pan = pan;
    }
    tail.connect(sfxBus);
    active.add(source);
    if (kind === 'bomb' || kind === 'boss' || kind === 'upgrade' || kind === 'superupgrade')
      duckMusic();
    source.onended = () => {
      active.delete(source);
      source.disconnect();
      gain.disconnect();
      filter.disconnect();
      if (source._pan) source._pan.disconnect();
    };
    source.start();
    countPlay(kind);
    return true;
  }
  function flush() {
    const queue = pending;
    pending = [];
    for (const item of queue) if (performance.now() - item.at < 900) playNow(item.kind);
  }
  function unlock() {
    try {
      // The playback category lets iOS route game audio as media, including with Silent Mode.
      let hasPlaybackSession = false;
      try {
        if (navigator.audioSession) {
          navigator.audioSession.type = 'playback';
          hasPlaybackSession = true;
        }
      } catch {}
      if (!hasPlaybackSession) {
        if (!silentMedia) {
          silentMedia = document.createElement('audio');
          silentMedia.src = './assets/audio/unlock.wav';
          silentMedia.loop = true;
          silentMedia.preload = 'auto';
          silentMedia.setAttribute('playsinline', '');
          silentMedia.setAttribute('aria-hidden', 'true');
          silentMedia.style.display = 'none';
          document.body.append(silentMedia);
        }
        if (silentMedia.paused) {
          const playing = silentMedia.play();
          if (playing) playing.catch(() => {});
        }
      }
      if (!ctx || ctx.state === 'closed') {
        stopMusic();
        musicBuffer = null;
        stopVoices();
        decodeJob = null;
        unlocked = false;
        makeContext();
      }
      // Invoke synchronously in the gesture, then await the promise before playing anything.
      const resumed = ctx.resume();
      const oneFrame = ctx.createBufferSource();
      oneFrame.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      oneFrame.connect(ctx.destination);
      oneFrame.start();
      oneFrame.onended = () => oneFrame.disconnect();
      return Promise.all([resumed, decodeJob])
        .then(() => {
          unlocked = ctx.state === 'running';
          if (unlocked) {
            // Keep the error while any sample is still missing, so the next tap on
            // the sound button retries the download instead of reporting "ready".
            const missing = Object.keys(files).filter((kind) => !buffers[kind]);
            if (!missing.length) lastError = '';
            else lastError ||= 'Missing audio: ' + missing.join(', ');
            flush();
            startMusic();
          }
          label(unlocked);
          return unlocked;
        })
        .catch((error) => {
          lastError = error.message;
          unlocked = false;
          label(false);
          return false;
        });
    } catch (error) {
      lastError = error.message;
      label(false);
      return Promise.resolve(false);
    }
  }
  function play(kind) {
    if (!files[kind] && !generatedKinds.includes(kind)) return;
    if (!unlocked || !ctx || ctx.state !== 'running' || !buffers[kind]) {
      if ((lastError || unlocked) && playFallback(kind)) return;
      pending.push({ kind, at: performance.now() });
      pending = pending.slice(-4);
      return;
    }
    playNow(kind);
  }
  function playDirectSource(kind, boost = 1) {
    // Keep every sound in the one unlocked Web Audio graph. iOS can suspend or
    // interrupt parallel HTMLAudioElement instances, which made music and SFX
    // cut in and out during dense shots.
    if (document.hidden) return false;
    if (unlocked && ctx?.state === 'running' && buffers[kind]) {
      const original = volumes[kind];
      volumes[kind] = Math.min(1, original * boost);
      const played = playNow(kind, true);
      volumes[kind] = original;
      return played;
    }
    play(kind);
    return false;
  }
  function playTierCrush(tier) {
    return playDirectSource('crystal' + Math.min(9, Math.max(0, tier | 0)), 1.55);
  }
  function playRejected() {
    return playDirectSource('hit', 1.35);
  }
  function playUpgrade() {
    return playDirectSource('upgrade', 1.35);
  }
  function playSuperUpgrade() {
    return playDirectSource('superupgrade', 1.35);
  }
  function playExplosion() {
    return playDirectSource('bomb', 1.15);
  }

  function musicLabel() {
    const b = document.getElementById('music');
    if (!b) return;
    b.setAttribute('aria-pressed', String(musicEnabled));
    b.setAttribute(
      'aria-label',
      musicEnabled ? 'Turn background music off' : 'Turn background music on',
    );
    b.title = musicEnabled ? 'Lofi music on' : 'Lofi music off';
  }
  function makeDroneLoop() {
    const sr = ctx.sampleRate,
      duration = 36,
      buffer = ctx.createBuffer(1, Math.round(sr * duration), sr),
      out = buffer.getChannelData(0);
    for (let i = 0; i < out.length; i++) {
      const t = i / sr,
        phase = (t / duration) * Math.PI * 2;
      const root = 73.416 + Math.sin(phase) * 1.15;
      const swell = 0.65 + 0.35 * Math.sin(phase - Math.PI / 2);
      const low =
        Math.sin(2 * Math.PI * root * t) * 0.105 + Math.sin(2 * Math.PI * root * 0.5 * t) * 0.048;
      const fifth = Math.sin(2 * Math.PI * (root * 1.498 + Math.sin(phase * 2) * 0.28) * t) * 0.036;
      const high = Math.sin(2 * Math.PI * (root * 4.01 + Math.sin(phase * 3) * 0.6) * t) * 0.014;
      const beacon =
        Math.sin(2 * Math.PI * (220 + Math.sin(phase * 4) * 12) * t) *
        (0.006 + 0.012 * Math.max(0, Math.sin(phase * 2)));
      out[i] = Math.tanh((low + fifth + high + beacon) * swell) * 0.72;
    }
    const cross = Math.round(sr * 0.08);
    for (let i = 0; i < cross; i++) {
      const u = i / cross;
      out[i] = out[i] * u + out[out.length - cross + i] * (1 - u);
    }
    return buffer;
  }
  function stopMusic() {
    if (musicSource) {
      try {
        musicSource.stop();
        musicSource.disconnect();
      } catch {}
      musicSource = null;
    }
    if (musicGain) {
      musicGain.disconnect();
      musicGain = null;
    }
    if (musicElement) {
      musicElement.pause();
      musicElement.currentTime = 0;
      musicElement = null;
    }
  }
  function startMusic() {
    if (
      !musicEnabled ||
      !unlocked ||
      !ctx ||
      ctx.state !== 'running' ||
      document.hidden ||
      musicSource ||
      musicElement
    )
      return;
    if (!buffers.music) {
      try {
        musicElement = new Audio(files.music);
        musicElement.loop = true;
        musicElement.volume = musicVolume * 0.65;
        const started = musicElement.play();
        if (started) started.catch(() => {});
      } catch {}
      return;
    }
    if (!musicBuffer) musicBuffer = buffers.music || makeDroneLoop();
    musicSource = ctx.createBufferSource();
    musicSource.buffer = musicBuffer;
    musicSource.loop = true;
    musicGain = ctx.createGain();
    musicGain.gain.value = musicVolume * 0.65;
    musicSource.connect(musicGain);
    musicGain.connect(musicBus);
    musicSource.start();
  }
  function setMusicVolume(value) {
    if (!Number.isFinite(value)) return;
    musicVolume = Math.max(0, Math.min(1, value));
    try {
      localStorage.setItem('coreball-music-volume', String(musicVolume));
    } catch {}
    if (musicGain) {
      if (musicGain.gain.setTargetAtTime)
        musicGain.gain.setTargetAtTime(musicVolume * 0.65, ctx.currentTime, 0.025);
      else musicGain.gain.value = musicVolume * 0.65;
    }
    if (musicElement) musicElement.volume = musicVolume * 0.65;
  }
  async function toggleMusic() {
    musicEnabled = !musicEnabled;
    try {
      localStorage.setItem('coreball-music', musicEnabled ? 'on' : 'off');
    } catch {}
    musicLabel();
    if (!musicEnabled) {
      stopMusic();
      return;
    }
    if (await unlock()) startMusic();
  }
  musicLabel();

  let previewTimer = [];
  async function preview() {
    previewTimer.forEach(clearTimeout);
    previewTimer = [];
    pending = [];
    if (lastError && ctx) {
      for (const [kind, url] of Object.entries(files)) requests[kind] = requestSample(url);
      decodeJob = decodeSamples();
    }
    if (!(await unlock())) return;
    play('hit');
    previewTimer.push(
      setTimeout(() => playTierCrush(0), 1600),
      setTimeout(() => play('upgrade'), 4100),
      setTimeout(() => play('superupgrade'), 6800),
      setTimeout(() => play('bomb'), 9300),
    );
  }
  for (const event of ['pointerdown', 'touchstart', 'touchend', 'keydown'])
    document.addEventListener(
      event,
      () => {
        unlock();
      },
      { passive: true },
    );
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      pending = [];
      stopVoices();
      stopMusic();
      previewTimer.forEach(clearTimeout);
      previewTimer = [];
      if (silentMedia) silentMedia.pause();
    } else {
      unlock().then(() => startMusic());
    }
  });
  window.COREBALL_AUDIO = {
    unlock,
    play,
    playTierCrush,
    playRejected,
    playUpgrade,
    playSuperUpgrade,
    playExplosion,
    preview,
    toggleMusic,
    setMusicVolume,
    getMusicVolume: () => musicVolume,
    diagnostics: () => ({
      state: ctx?.state || 'locked',
      ready: unlocked,
      loaded: Object.keys(buffers),
      active: active.size,
      musicEnabled,
      musicVolume,
      musicPlaying: !!musicSource,
      counts: { ...counts },
      fallbackCounts: { ...fallbackCounts },
      lastError,
    }),
  };
})();
