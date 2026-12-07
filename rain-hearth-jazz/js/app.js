(function () {
  'use strict';

  const { PRESETS } = window.JazzTheory;
  const audio = new window.JazzRainAudioEngine();
  const canvas = document.getElementById('sceneCanvas');
  const visual = new window.RainHearthVisualEngine(canvas);

  // DOM elements
  const heroOverlay = document.getElementById('centerHero');
  const heroPlayBtn = document.getElementById('heroPlayBtn');
  const playToggleBtn = document.getElementById('playToggleBtn');
  const playIndicator = document.getElementById('playIndicator');
  const chordDisplay = document.getElementById('chordDisplay');
  const chordPill = document.getElementById('chordPill');
  const moodSubtitle = document.getElementById('moodSubtitle');

  const presetBtns = document.querySelectorAll('.preset-btn');
  const tempoSlider = document.getElementById('tempoSlider');
  const tempoVal = document.getElementById('tempoVal');

  const mixerToggleBtn = document.getElementById('mixerToggleBtn');
  const mixerPanel = document.getElementById('mixerPanel');

  const zenBtn = document.getElementById('zenBtn');
  const zenRestoreBtn = document.getElementById('zenRestoreBtn');

  const sleepTimerSelect = document.getElementById('sleepTimerSelect');
  const timerRemainingEl = document.getElementById('timerRemaining');

  const touchNotesToggle = document.getElementById('touchNotesToggle');
  const showChordToggle = document.getElementById('showChordToggle');

  const faders = [
    { key: 'piano',  slider: document.getElementById('volPiano'),  valEl: document.getElementById('valPiano') },
    { key: 'bass',   slider: document.getElementById('volBass'),   valEl: document.getElementById('valBass') },
    { key: 'drums',  slider: document.getElementById('volDrums'),  valEl: document.getElementById('valDrums') },
    { key: 'rain',   slider: document.getElementById('volRain'),   valEl: document.getElementById('valRain') },
    { key: 'fire',   slider: document.getElementById('volFire'),   valEl: document.getElementById('valFire') },
    { key: 'reverb', slider: document.getElementById('volReverb'), valEl: document.getElementById('valReverb') },
    { key: 'master', slider: document.getElementById('volMaster'), valEl: null }
  ];

  let sleepTimerEnd = null;
  let sleepInterval = null;

  function updatePlayUI(playing) {
    playToggleBtn.classList.toggle('playing', playing);
    playIndicator.classList.toggle('playing', playing);
    visual.setPlaying(playing);
    if (playing) {
      heroOverlay.classList.add('dismissed');
    }
  }

  async function togglePlay(forceStart = false) {
    if (forceStart || !audio.isPlaying) {
      await audio.start();
      updatePlayUI(true);
    } else {
      audio.stop();
      updatePlayUI(false);
    }
  }

  heroPlayBtn.addEventListener('click', () => togglePlay(true));
  playToggleBtn.addEventListener('click', () => togglePlay(false));

  // Preset switching
  function applyPreset(presetId) {
    const preset = PRESETS[presetId];
    if (!preset) return;

    audio.setPreset(presetId);
    moodSubtitle.textContent = preset.subtitle;

    // Update tempo slider
    tempoSlider.value = preset.defaultTempo;
    tempoVal.textContent = preset.defaultTempo;

    // Gently balance rain & fire to suit the chosen mood
    setFaderValue('rain', Math.round(preset.rainWeight * 100));
    setFaderValue('fire', Math.round(preset.fireWeight * 100));

    presetBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.preset === presetId);
    });
  }

  function setFaderValue(key, percent) {
    const entry = faders.find((f) => f.key === key);
    if (!entry) return;
    entry.slider.value = percent;
    if (entry.valEl) entry.valEl.textContent = `${percent}%`;
    audio.setVolume(key, percent / 100);
    syncVisualEnv();
  }

  function syncVisualEnv() {
    visual.setLevels(audio.volumes.rain, audio.volumes.fire);
  }

  presetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      applyPreset(btn.dataset.preset);
    });
  });

  tempoSlider.addEventListener('input', (e) => {
    const bpm = Number(e.target.value);
    tempoVal.textContent = bpm;
    audio.setTempo(bpm);
  });

  faders.forEach((f) => {
    f.slider.addEventListener('input', (e) => {
      const pct = Number(e.target.value);
      if (f.valEl) f.valEl.textContent = `${pct}%`;
      audio.setVolume(f.key, pct / 100);
      syncVisualEnv();
    });
  });

  // Mixer drawer
  mixerToggleBtn.addEventListener('click', () => {
    const open = mixerPanel.hidden;
    mixerPanel.hidden = !open;
    mixerToggleBtn.classList.toggle('active', open);
    mixerToggleBtn.setAttribute('aria-expanded', String(open));
  });

  // Chord display toggle
  showChordToggle.addEventListener('change', (e) => {
    chordPill.classList.toggle('hidden-chord', !e.target.checked);
  });

  // Zen mode
  function toggleZen(forceState) {
    const next = typeof forceState === 'boolean' ? forceState : !document.body.classList.contains('zen-mode');
    document.body.classList.toggle('zen-mode', next);
    zenBtn.classList.toggle('active', next);
  }

  zenBtn.addEventListener('click', () => toggleZen(true));
  zenRestoreBtn.addEventListener('click', () => toggleZen(false));

  // Sleep Timer
  sleepTimerSelect.addEventListener('change', (e) => {
    const mins = Number(e.target.value);
    if (sleepInterval) {
      clearInterval(sleepInterval);
      sleepInterval = null;
    }
    if (mins <= 0) {
      sleepTimerEnd = null;
      timerRemainingEl.textContent = '';
      return;
    }
    sleepTimerEnd = Date.now() + mins * 60 * 1000;
    updateTimerDisplay();
    sleepInterval = setInterval(updateTimerDisplay, 1000);
  });

  function updateTimerDisplay() {
    if (!sleepTimerEnd) return;
    const remMs = sleepTimerEnd - Date.now();
    if (remMs <= 0) {
      clearInterval(sleepInterval);
      sleepInterval = null;
      sleepTimerEnd = null;
      timerRemainingEl.textContent = '';
      sleepTimerSelect.value = '0';
      if (audio.isPlaying) {
        audio.stop();
        updatePlayUI(false);
      }
      return;
    }
    const totalSec = Math.ceil(remMs / 1000);
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    timerRemainingEl.textContent = `${m}:${String(s).padStart(2, '0')}`;
  }

  // Interactive water ripples & optional gentle felt piano note on canvas click
  canvas.addEventListener('pointerdown', async (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const xNorm = Math.max(0, Math.min(1, x / rect.width));

    visual.triggerManualRipple(x, y);

    if (touchNotesToggle.checked) {
      if (!audio.ctx) {
        await audio.start();
        updatePlayUI(true);
      } else if (audio.ctx.state === 'suspended') {
        await audio.ctx.resume();
      }
      audio.triggerInteractiveTouch(xNorm);
    }
  });

  // Keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
    if (e.code === 'Space') {
      e.preventDefault();
      togglePlay(false);
    } else if (e.key === 'z' || e.key === 'Z') {
      toggleZen();
    } else if (e.key === 'Escape' && document.body.classList.contains('zen-mode')) {
      toggleZen(false);
    }
  });

  // Main Animation Loop
  let lastTime = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    const events = audio.flushVisualEvents();
    for (const ev of events) {
      if (ev.type === 'chordChange') {
        chordDisplay.textContent = ev.chordName;
      } else {
        visual.handleAudioEvent(ev);
      }
    }

    visual.update(dt);
    visual.render();
    requestAnimationFrame(frame);
  }

  syncVisualEnv();
  requestAnimationFrame(frame);
})();
