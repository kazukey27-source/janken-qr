(function (global) {
  'use strict';

  const { PRESETS, midiToFreq, voiceLeadChord, generateBassBar, MelodyImproviser } = global.JazzTheory;

  class JazzRainAudioEngine {
    constructor() {
      this.ctx = null;
      this.isPlaying = false;
      this.presetId = 'rainyNocturne';
      this.tempo = 62;

      this.volumes = {
        master: 0.8,
        piano: 0.82,
        bass: 0.68,
        drums: 0.52,
        rain: 0.64,
        fire: 0.56,
        reverb: 0.62
      };

      this.nodes = {};
      this.pianoWave = null;
      this.noiseBuffer = null;
      this.brownNoiseBuffer = null;

      this.schedulerTimer = null;
      this.nextBarTime = 0;
      this.barIndex = 0;
      this.prevVoicing = null;
      this.improviser = new MelodyImproviser();

      // Rain & fire stochastic scheduling clocks
      this.nextDropTime = 0;
      this.nextCrackleTime = 0;

      // Visual sync queue: { time, type, ... }
      this.visualQueue = [];
      this.onChordChange = null;
    }

    initContext() {
      if (this.ctx) return;

      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();

      // Master chain: Warm shelf EQ -> Soft tape saturation -> Limiter compressor -> Master gain -> Destination
      this.nodes.masterGain = this.ctx.createGain();
      this.nodes.masterGain.gain.value = this.volumes.master;

      this.nodes.compressor = this.ctx.createDynamicsCompressor();
      this.nodes.compressor.threshold.value = -14;
      this.nodes.compressor.knee.value = 18;
      this.nodes.compressor.ratio.value = 3.2;
      this.nodes.compressor.attack.value = 0.015;
      this.nodes.compressor.release.value = 0.25;

      this.nodes.warmLow = this.ctx.createBiquadFilter();
      this.nodes.warmLow.type = 'lowshelf';
      this.nodes.warmLow.frequency.value = 150;
      this.nodes.warmLow.gain.value = 2.4;

      this.nodes.warmHigh = this.ctx.createBiquadFilter();
      this.nodes.warmHigh.type = 'highshelf';
      this.nodes.warmHigh.frequency.value = 4400;
      this.nodes.warmHigh.gain.value = -3.8;

      this.nodes.tapeSat = this.ctx.createWaveShaper();
      this.nodes.tapeSat.curve = this._createSoftWarmthCurve(0.18);
      this.nodes.tapeSat.oversample = '2x';

      // Channel buses
      this.nodes.pianoBus = this._createGain(this.volumes.piano);
      this.nodes.bassBus = this._createGain(this.volumes.bass);
      this.nodes.drumsBus = this._createGain(this.volumes.drums);
      this.nodes.rainBus = this._createGain(this.volumes.rain);
      this.nodes.fireBus = this._createGain(this.volumes.fire);

      // Reverb send & convolver
      this.nodes.reverbSend = this._createGain(this.volumes.reverb * 0.72);
      this.nodes.reverb = this.ctx.createConvolver();
      this.nodes.reverb.buffer = this._createWarmRoomIR(2.6, 2.4);

      this.nodes.reverbReturn = this._createGain(0.85);
      this.nodes.reverbLowpass = this.ctx.createBiquadFilter();
      this.nodes.reverbLowpass.type = 'lowpass';
      this.nodes.reverbLowpass.frequency.value = 2600;

      // Connect dry buses into warm chain
      [this.nodes.pianoBus, this.nodes.bassBus, this.nodes.drumsBus, this.nodes.rainBus, this.nodes.fireBus].forEach((bus) => {
        bus.connect(this.nodes.warmLow);
      });

      // Selective reverb sends (piano & rain get spaciousness; brushes get light room; bass stays focused)
      this.nodes.pianoBus.connect(this.nodes.reverbSend);
      const rainVerbTap = this._createGain(0.45);
      this.nodes.rainBus.connect(rainVerbTap);
      rainVerbTap.connect(this.nodes.reverbSend);
      const drumVerbTap = this._createGain(0.28);
      this.nodes.drumsBus.connect(drumVerbTap);
      drumVerbTap.connect(this.nodes.reverbSend);

      this.nodes.reverbSend.connect(this.nodes.reverb);
      this.nodes.reverb.connect(this.nodes.reverbLowpass);
      this.nodes.reverbLowpass.connect(this.nodes.reverbReturn);
      this.nodes.reverbReturn.connect(this.nodes.warmLow);

      this.nodes.warmLow.connect(this.nodes.warmHigh);
      this.nodes.warmHigh.connect(this.nodes.tapeSat);
      this.nodes.tapeSat.connect(this.nodes.compressor);
      this.nodes.compressor.connect(this.nodes.masterGain);
      this.nodes.masterGain.connect(this.ctx.destination);

      // Prebuild waveforms & noise buffers
      this.pianoWave = this._createFeltPianoWave();
      this.noiseBuffer = this._createNoiseBuffer(6, 'pink');
      this.brownNoiseBuffer = this._createNoiseBuffer(6, 'brown');

      // Start continuous ambient beds (rain wash + bonfire flame bed), silenced until play
      this._setupAmbientLoops();
    }

    _createGain(val) {
      const g = this.ctx.createGain();
      g.gain.value = val;
      return g;
    }

    _createSoftWarmthCurve(amount) {
      const n = 1024;
      const curve = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const x = (i * 2) / n - 1;
        curve[i] = Math.tanh(x * (1 + amount * 2.5)) / Math.tanh(1 + amount * 2.5);
      }
      return curve;
    }

    _createFeltPianoWave() {
      // Rich warm fundamental + softened upper harmonics for intimate felt-hammer jazz piano
      const real = new Float32Array([0, 1.0, 0.46, 0.21, 0.10, 0.048, 0.022, 0.011, 0.005]);
      const imag = new Float32Array(real.length);
      return this.ctx.createPeriodicWave(real, imag, { disableNormalization: false });
    }

    _createNoiseBuffer(seconds, color) {
      const sr = this.ctx.sampleRate;
      const len = Math.floor(sr * seconds);
      const buf = this.ctx.createBuffer(2, len, sr);

      for (let ch = 0; ch < 2; ch++) {
        const data = buf.getChannelData(ch);
        if (color === 'pink') {
          let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
          for (let i = 0; i < len; i++) {
            const white = Math.random() * 2 - 1;
            b0 = 0.99886 * b0 + white * 0.0555179;
            b1 = 0.99332 * b1 + white * 0.0750759;
            b2 = 0.96900 * b2 + white * 0.1538520;
            b3 = 0.86650 * b3 + white * 0.3104856;
            b4 = 0.55000 * b4 + white * 0.5329522;
            b5 = -0.7616 * b5 - white * 0.0168980;
            data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.09;
            b6 = white * 0.115926;
          }
        } else {
          let lastOut = 0;
          for (let i = 0; i < len; i++) {
            const white = Math.random() * 2 - 1;
            lastOut = (lastOut + 0.02 * white) / 1.02;
            data[i] = lastOut * 2.8;
          }
        }

        // Crossfade loop seam for seamless playback
        const fade = Math.floor(sr * 0.12);
        for (let i = 0; i < fade; i++) {
          const t = i / fade;
          const tailIdx = len - fade + i;
          data[i] = data[i] * t + data[tailIdx] * (1 - t);
        }
      }
      return buf;
    }

    _createWarmRoomIR(duration, decay) {
      const sr = this.ctx.sampleRate;
      const len = Math.floor(sr * duration);
      const ir = this.ctx.createBuffer(2, len, sr);
      const preDelay = Math.floor(sr * 0.018);

      for (let ch = 0; ch < 2; ch++) {
        const data = ir.getChannelData(ch);
        let lp = 0;
        for (let i = preDelay; i < len; i++) {
          const progress = (i - preDelay) / (len - preDelay);
          const env = Math.pow(1 - progress, decay);
          const raw = (Math.random() * 2 - 1) * env;
          // Progressive darkening along the tail
          const alpha = Math.max(0.06, 0.45 * (1 - progress * 0.85));
          lp = lp + alpha * (raw - lp);
          data[i] = lp;
        }
      }
      return ir;
    }

    _setupAmbientLoops() {
      // Rain steady wash
      const rainSrc = this.ctx.createBufferSource();
      rainSrc.buffer = this.noiseBuffer;
      rainSrc.loop = true;

      const rainBand = this.ctx.createBiquadFilter();
      rainBand.type = 'bandpass';
      rainBand.frequency.value = 1050;
      rainBand.Q.value = 0.42;

      const rainLP = this.ctx.createBiquadFilter();
      rainLP.type = 'lowpass';
      rainLP.frequency.value = 3100;

      const rainWashGain = this._createGain(0.0);
      this.nodes.rainWashGain = rainWashGain;

      // Subtle weather swell LFO
      const rainLfo = this.ctx.createOscillator();
      rainLfo.frequency.value = 0.065;
      const rainLfoGain = this.ctx.createGain();
      rainLfoGain.gain.value = 320;
      rainLfo.connect(rainLfoGain);
      rainLfoGain.connect(rainLP.frequency);
      rainLfo.start();

      rainSrc.connect(rainBand);
      rainBand.connect(rainLP);
      rainLP.connect(rainWashGain);
      rainWashGain.connect(this.nodes.rainBus);
      rainSrc.start();

      // Hearth / Bonfire warm flame bed
      const fireSrc = this.ctx.createBufferSource();
      fireSrc.buffer = this.brownNoiseBuffer;
      fireSrc.loop = true;

      const fireLP = this.ctx.createBiquadFilter();
      fireLP.type = 'lowpass';
      fireLP.frequency.value = 165;

      const fireMid = this.ctx.createBiquadFilter();
      fireMid.type = 'peaking';
      fireMid.frequency.value = 95;
      fireMid.gain.value = 4.5;

      const fireBedGain = this._createGain(0.0);
      this.nodes.fireBedGain = fireBedGain;

      // Gentle flickering flame LFO
      const fireLfo = this.ctx.createOscillator();
      fireLfo.frequency.value = 0.22;
      const fireLfoGain = this.ctx.createGain();
      fireLfoGain.gain.value = 45;
      fireLfo.connect(fireLfoGain);
      fireLfoGain.connect(fireLP.frequency);
      fireLfo.start();

      fireSrc.connect(fireLP);
      fireLP.connect(fireMid);
      fireMid.connect(fireBedGain);
      fireBedGain.connect(this.nodes.fireBus);
      fireSrc.start();
    }

    setVolume(channel, value) {
      this.volumes[channel] = value;
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const map = {
        master: this.nodes.masterGain,
        piano: this.nodes.pianoBus,
        bass: this.nodes.bassBus,
        drums: this.nodes.drumsBus,
        rain: this.nodes.rainBus,
        fire: this.nodes.fireBus
      };
      if (map[channel]) {
        map[channel].gain.setTargetAtTime(value, now, 0.06);
      } else if (channel === 'reverb' && this.nodes.reverbSend) {
        this.nodes.reverbSend.gain.setTargetAtTime(value * 0.72, now, 0.06);
      }
    }

    setPreset(presetId) {
      if (!PRESETS[presetId]) return;
      this.presetId = presetId;
      this.tempo = PRESETS[presetId].defaultTempo;
      this.barIndex = 0;
      this.prevVoicing = null;
      this.improviser.reset();
    }

    setTempo(bpm) {
      this.tempo = Math.max(44, Math.min(92, bpm));
    }

    async start() {
      this.initContext();
      if (this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }
      if (this.isPlaying) return;
      this.isPlaying = true;

      const now = this.ctx.currentTime;
      this.nodes.rainWashGain.gain.setTargetAtTime(0.42, now, 0.9);
      this.nodes.fireBedGain.gain.setTargetAtTime(0.55, now, 1.1);

      this.nextBarTime = now + 0.12;
      this.nextDropTime = now + 0.2;
      this.nextCrackleTime = now + 0.35;

      this.schedulerTimer = setInterval(() => this._schedulerTick(), 25);
    }

    stop() {
      this.isPlaying = false;
      if (this.schedulerTimer) {
        clearInterval(this.schedulerTimer);
        this.schedulerTimer = null;
      }
      if (this.ctx) {
        const now = this.ctx.currentTime;
        this.nodes.rainWashGain.gain.setTargetAtTime(0.0, now, 0.5);
        this.nodes.fireBedGain.gain.setTargetAtTime(0.0, now, 0.5);
      }
    }

    _schedulerTick() {
      if (!this.isPlaying || !this.ctx) return;

      const now = this.ctx.currentTime;
      const lookahead = 0.16;
      const secPerBeat = 60 / this.tempo;
      const barDur = secPerBeat * 4;

      // Schedule jazz bars
      while (this.nextBarTime < now + lookahead) {
        this._scheduleBar(this.nextBarTime, secPerBeat);
        this.nextBarTime += barDur;
        this.barIndex++;
      }

      // Schedule delicate raindrops
      const rainDensity = this.volumes.rain;
      while (this.nextDropTime < now + lookahead) {
        if (rainDensity > 0.03) {
          this._scheduleRaindrop(this.nextDropTime);
        }
        const rate = 0.16 + (1 - Math.min(1, rainDensity)) * 0.55;
        this.nextDropTime += rate * (0.35 + Math.random() * 1.45);
      }

      // Schedule cozy hearth crackles & ember pops
      const fireDensity = this.volumes.fire;
      while (this.nextCrackleTime < now + lookahead) {
        if (fireDensity > 0.03) {
          this._scheduleFireCrackle(this.nextCrackleTime);
        }
        const gap = 0.12 + (1 - Math.min(1, fireDensity)) * 0.55;
        this.nextCrackleTime += gap * (0.25 + Math.random() * 1.7);
      }
    }

    _scheduleBar(barStart, secPerBeat) {
      const preset = PRESETS[this.presetId];
      const prog = preset.progression;
      const chordIdx = this.barIndex % prog.length;
      const nextChordIdx = (this.barIndex + 1) % prog.length;
      const chord = prog[chordIdx];
      const nextChord = prog[nextChordIdx];

      this.visualQueue.push({
        time: barStart,
        type: 'chordChange',
        chordName: chord.name
      });

      // 1. Piano Left-Hand Voicing (Bill Evans style warm comping)
      const voicing = voiceLeadChord(chord, this.prevVoicing);
      this.prevVoicing = voicing;

      // Main warm chord on beat 1 (slightly rolled)
      const compTime1 = barStart + (Math.random() - 0.5) * 0.012;
      this._schedulePianoChord(voicing, compTime1, secPerBeat * 3.3, 0.34);

      // Gentle syncopated anticipation/re-comping on beat 2.66 or 3.66 occasionally
      if (Math.random() < 0.58) {
        const compBeat = Math.random() < 0.65 ? 2.66 : 1.66;
        const t = barStart + compBeat * secPerBeat + (Math.random() - 0.5) * 0.01;
        this._schedulePianoChord(voicing, t, secPerBeat * 1.4, 0.22);
      }

      // 2. Piano Right-Hand Lyrical Melody
      const melodyEvents = this.improviser.generateBar(chord, this.barIndex);
      for (const ev of melodyEvents) {
        const swingOffset = this._applyHumanTiming(ev.beat, secPerBeat);
        const t = barStart + swingOffset;
        const dur = ev.durBeats * secPerBeat;
        this.playPianoNote(ev.midi, t, dur, ev.vel, ev.isGrace ? 'grace' : 'melody');
      }

      // 3. Upright Bass
      const bassEvents = generateBassBar(chord, nextChord, this.barIndex);
      for (const b of bassEvents) {
        const t = barStart + b.beat * secPerBeat + (Math.random() - 0.5) * 0.012;
        this._playUprightBass(b.midi, t, b.durBeats * secPerBeat, b.vel);
      }

      // 4. Jazz Brush Drums
      this._scheduleBrushBar(barStart, secPerBeat);
    }

    _applyHumanTiming(beat, secPerBeat) {
      // Subtle ballad swing on eighth-note offbeats + organic micro-rubato
      const frac = beat - Math.floor(beat);
      let adjustedBeat = beat;
      if (Math.abs(frac - 0.5) < 0.08) {
        adjustedBeat = Math.floor(beat) + 0.60; // warm ballad triplet swing
      }
      const jitter = (Math.random() - 0.5) * 0.014;
      return Math.max(0, adjustedBeat * secPerBeat + jitter);
    }

    _schedulePianoChord(midis, startTime, duration, velocity) {
      midis.forEach((midi, idx) => {
        const roll = idx * (0.014 + Math.random() * 0.008);
        const vel = velocity * (0.88 + Math.random() * 0.16);
        this.playPianoNote(midi, startTime + roll, duration, vel, idx === 0 ? 'chordRoot' : 'chord');
      });
    }

    /**
     * Synthesizes a warm, intimate felt jazz piano note.
     */
    playPianoNote(midi, time, duration, velocity = 0.6, role = 'melody') {
      if (!this.ctx) return;
      const startTime = Math.max(this.ctx.currentTime, time);
      const freq = midiToFreq(midi);
      const vel = Math.max(0.08, Math.min(1, velocity));

      // Stereo pan gently across keyboard
      const panVal = Math.max(-0.42, Math.min(0.42, (midi - 62) / 34));
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = panVal;

      // Dynamic warm lowpass filter (felt hammer character)
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      const peakCutoff = Math.min(3400, 480 + freq * 1.9 + vel * 1450);
      const bodyCutoff = Math.max(240, freq * 1.35 + 160);
      filter.frequency.setValueAtTime(peakCutoff, startTime);
      filter.frequency.exponentialRampToValueAtTime(bodyCutoff, startTime + Math.min(0.85, duration * 0.65));
      filter.Q.value = 0.6;

      // Amplitude envelope (register-dependent natural decay)
      const registerScale = Math.max(0.45, 1.35 - (midi - 48) * 0.018);
      const totalDur = Math.max(0.45, Math.min(4.6, duration * 1.25 * registerScale));
      const gain = this.ctx.createGain();
      const peakGain = (role === 'melody' ? 0.24 : role === 'grace' ? 0.13 : 0.11) * vel;

      const attack = 0.009 + (1 - vel) * 0.012;
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(peakGain, startTime + attack);
      gain.gain.exponentialRampToValueAtTime(peakGain * 0.42, startTime + attack + 0.18);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + totalDur);

      // Dual slightly detuned oscillators for lush acoustic unison
      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      osc1.setPeriodicWave(this.pianoWave);
      osc2.setPeriodicWave(this.pianoWave);
      osc1.frequency.setValueAtTime(freq, startTime);
      osc2.frequency.setValueAtTime(freq, startTime);
      osc1.detune.value = -1.3;
      osc2.detune.value = 1.4;

      const osc2Gain = this.ctx.createGain();
      osc2Gain.gain.value = 0.55;

      osc1.connect(filter);
      osc2.connect(osc2Gain);
      osc2Gain.connect(filter);

      // Subtle soft felt hammer thump
      if (role !== 'chord') {
        const thumpSrc = this.ctx.createBufferSource();
        thumpSrc.buffer = this.noiseBuffer;
        const thumpFilter = this.ctx.createBiquadFilter();
        thumpFilter.type = 'bandpass';
        thumpFilter.frequency.value = Math.min(900, 260 + freq * 0.7);
        thumpFilter.Q.value = 1.6;
        const thumpGain = this.ctx.createGain();
        thumpGain.gain.setValueAtTime(0.022 * vel, startTime);
        thumpGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.025);
        thumpSrc.connect(thumpFilter);
        thumpFilter.connect(thumpGain);
        thumpGain.connect(panner);
        thumpSrc.start(startTime, Math.random() * 2, 0.035);
      }

      filter.connect(gain);
      gain.connect(panner);
      panner.connect(this.nodes.pianoBus);

      osc1.start(startTime);
      osc2.start(startTime);
      osc1.stop(startTime + totalDur + 0.05);
      osc2.stop(startTime + totalDur + 0.05);

      // Push visual ripple event
      if (role === 'melody' || role === 'chordRoot' || role === 'interactive') {
        this.visualQueue.push({
          time: startTime,
          type: role === 'chordRoot' ? 'pianoChord' : 'pianoMelody',
          midi,
          pan: panVal,
          intensity: vel,
          duration: totalDur
        });
      }
    }

    _playUprightBass(midi, time, duration, velocity) {
      const startTime = Math.max(this.ctx.currentTime, time);
      const freq = midiToFreq(midi);

      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, startTime);

      const sub = this.ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(freq, startTime);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(340 + velocity * 320, startTime);
      filter.frequency.exponentialRampToValueAtTime(140, startTime + Math.min(0.45, duration));

      const gain = this.ctx.createGain();
      const peak = 0.34 * velocity;
      const totalDur = Math.max(0.35, duration * 1.05);
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(peak, startTime + 0.018);
      gain.gain.exponentialRampToValueAtTime(peak * 0.45, startTime + 0.16);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + totalDur);

      const subGain = this.ctx.createGain();
      subGain.gain.value = 0.65;

      const panner = this.ctx.createStereoPanner();
      panner.pan.value = -0.08;

      osc.connect(filter);
      sub.connect(subGain);
      subGain.connect(filter);
      filter.connect(gain);
      gain.connect(panner);
      panner.connect(this.nodes.bassBus);

      osc.start(startTime);
      sub.start(startTime);
      osc.stop(startTime + totalDur + 0.04);
      sub.stop(startTime + totalDur + 0.04);

      this.visualQueue.push({
        time: startTime,
        type: 'bass',
        midi,
        intensity: velocity
      });
    }

    _scheduleBrushBar(barStart, secPerBeat) {
      // Beat 1: gentle brush stir + occasional feathered kick
      this._playBrushSwish(barStart, secPerBeat * 0.7, 0.18);
      if (Math.random() < 0.75) {
        this._playSoftKick(barStart, 0.25);
      }

      // Beat 2 & 4: classic jazz ballad brush sweep on snare
      this._playBrushSwish(barStart + 1 * secPerBeat, secPerBeat * 0.45, 0.32);
      this._playBrushSwish(barStart + 3 * secPerBeat, secPerBeat * 0.48, 0.34);

      // Beat 3: soft stir
      this._playBrushSwish(barStart + 2 * secPerBeat, secPerBeat * 0.65, 0.16);

      // Feather-light jazz ride shimmer (1, 2, 2-and, 3, 4, 4-and)
      const rideBeats = [0, 1, 1.62, 2, 3, 3.62];
      rideBeats.forEach((b) => {
        const isAccent = (b === 1 || b === 3);
        const t = barStart + b * secPerBeat + (Math.random() - 0.5) * 0.008;
        this._playBrushRide(t, isAccent ? 0.14 : 0.085);
      });
    }

    _playBrushSwish(startTime, dur, vel) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 1800;

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(3200, startTime);
      bp.frequency.linearRampToValueAtTime(4400, startTime + dur * 0.5);
      bp.Q.value = 0.85;

      const gain = this.ctx.createGain();
      const peak = 0.12 * vel;
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(peak, startTime + Math.min(0.045, dur * 0.25));
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

      const panner = this.ctx.createStereoPanner();
      panner.pan.value = 0.12;

      src.connect(hp);
      hp.connect(bp);
      bp.connect(gain);
      gain.connect(panner);
      panner.connect(this.nodes.drumsBus);

      src.start(startTime, Math.random() * 3, dur + 0.04);
    }

    _playBrushRide(startTime, vel) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 6400 + Math.random() * 800;
      bp.Q.value = 2.4;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(0.08 * vel, startTime + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.22);

      const panner = this.ctx.createStereoPanner();
      panner.pan.value = 0.26;

      src.connect(bp);
      bp.connect(gain);
      gain.connect(panner);
      panner.connect(this.nodes.drumsBus);

      src.start(startTime, Math.random() * 4, 0.25);
    }

    _playSoftKick(startTime, vel) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(86, startTime);
      osc.frequency.exponentialRampToValueAtTime(42, startTime + 0.09);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(0.16 * vel, startTime + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.18);

      osc.connect(gain);
      gain.connect(this.nodes.drumsBus);
      osc.start(startTime);
      osc.stop(startTime + 0.2);
    }

    /**
     * Individual delicate raindrop plink (ぽつぽつ) synced with water ripples.
     */
    _scheduleRaindrop(time) {
      const startTime = Math.max(this.ctx.currentTime, time);
      const pan = (Math.random() - 0.5) * 1.4;
      const baseFreq = 680 + Math.random() * 1450;
      const intensity = 0.3 + Math.random() * 0.7;

      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, startTime);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * (1.16 + Math.random() * 0.14), startTime + 0.032);

      const gain = this.ctx.createGain();
      const peak = 0.028 * intensity;
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(peak, startTime + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.045);

      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.85, Math.min(0.85, pan));

      osc.connect(gain);
      gain.connect(panner);
      panner.connect(this.nodes.rainBus);

      osc.start(startTime);
      osc.stop(startTime + 0.06);

      this.visualQueue.push({
        time: startTime,
        type: 'raindrop',
        pan: panner.pan.value,
        intensity,
        pitchNorm: (baseFreq - 680) / 1450
      });
    }

    /**
     * Cozy bonfire wood crackle & ember pop synced with glowing embers.
     */
    _scheduleFireCrackle(time) {
      const startTime = Math.max(this.ctx.currentTime, time);
      const isPop = Math.random() < 0.24;
      const pan = (Math.random() - 0.5) * 0.85;
      const intensity = isPop ? 0.65 + Math.random() * 0.35 : 0.28 + Math.random() * 0.45;

      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = isPop ? (1400 + Math.random() * 1800) : (2600 + Math.random() * 2400);
      bp.Q.value = isPop ? 2.8 : 4.2;

      const dur = isPop ? 0.022 : 0.011;
      const gain = this.ctx.createGain();
      const peak = (isPop ? 0.11 : 0.06) * intensity;
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(peak, startTime + 0.0015);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

      const panner = this.ctx.createStereoPanner();
      panner.pan.value = pan;

      src.connect(bp);
      bp.connect(gain);
      gain.connect(panner);
      panner.connect(this.nodes.fireBus);
      src.start(startTime, Math.random() * 4, dur + 0.02);

      // Occasional warm low wood shift
      if (isPop && Math.random() < 0.45) {
        const thud = this.ctx.createOscillator();
        thud.type = 'sine';
        thud.frequency.setValueAtTime(160 + Math.random() * 70, startTime);
        thud.frequency.exponentialRampToValueAtTime(68, startTime + 0.04);
        const thudG = this.ctx.createGain();
        thudG.gain.setValueAtTime(0.045 * intensity, startTime);
        thudG.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.045);
        thud.connect(thudG);
        thudG.connect(panner);
        thud.start(startTime);
        thud.stop(startTime + 0.055);
      }

      this.visualQueue.push({
        time: startTime,
        type: 'ember',
        pan,
        intensity
      });
    }

    /**
     * Interactive note triggered when user taps the water surface.
     */
    triggerInteractiveTouch(xNorm) {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const preset = PRESETS[this.presetId];
      const currentChord = preset.progression[Math.max(0, this.barIndex - 1) % preset.progression.length];
      const midi = this.improviser.pickInteractiveNote(currentChord, xNorm);
      this.playPianoNote(midi, now, 2.4, 0.54, 'interactive');
    }

    /**
     * Consumes all visual events whose scheduled audio timestamp has arrived.
     */
    flushVisualEvents() {
      if (!this.ctx || this.visualQueue.length === 0) return [];
      const now = this.ctx.currentTime + 0.015;
      const ready = [];
      const pending = [];
      for (const ev of this.visualQueue) {
        if (ev.time <= now) {
          ready.push(ev);
        } else {
          pending.push(ev);
        }
      }
      this.visualQueue = pending;
      return ready;
    }
  }

  global.JazzRainAudioEngine = JazzRainAudioEngine;
})(window);
