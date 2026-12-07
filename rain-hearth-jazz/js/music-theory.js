(function (global) {
  'use strict';

  const NOTE_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function midiToName(midi) {
    const octave = Math.floor(midi / 12) - 1;
    return NOTE_NAMES[((midi % 12) + 12) % 12] + octave;
  }

  /**
   * Each chord defines:
   * - name: Display symbol
   * - root: Pitch class 0-11 (C=0)
   * - bass: Optional slash bass pitch class
   * - voicings: Candidate rootless / rich Bill Evans style voicings (pitch offsets from C0, transposed later)
   * - scale: Pitch classes for lyrical improvisation (ordered relative to root)
   * - colorTones: Preferred landing notes (3rd, 7th, 9th, 13th) relative to root
   */
  const PRESETS = {
    rainyNocturne: {
      id: 'rainyNocturne',
      title: '雨とピアノ',
      subtitle: 'Rainy Nocturne — Piano, Upright Bass & Brushes',
      defaultTempo: 62,
      rainWeight: 0.72,
      fireWeight: 0.38,
      palette: 'rain',
      progression: [
        { name: 'Dm9',      root: 2,  voicing: [5, 9, 12, 16],  scale: [0, 2, 3, 5, 7, 9, 10], color: [3, 10, 2, 7] },
        { name: 'G13',      root: 7,  voicing: [11, 14, 17, 21], scale: [0, 2, 4, 5, 7, 9, 10], color: [4, 10, 9, 2] },
        { name: 'Cmaj9',    root: 0,  voicing: [4, 7, 11, 14],  scale: [0, 2, 4, 7, 9, 11],    color: [4, 11, 2, 7] },
        { name: 'A7b9',     root: 9,  voicing: [1, 7, 10, 13],  scale: [0, 1, 4, 5, 7, 8, 10], color: [4, 10, 1, 8] },

        { name: 'Dm9',      root: 2,  voicing: [5, 9, 12, 16],  scale: [0, 2, 3, 5, 7, 9, 10], color: [3, 10, 2, 7] },
        { name: 'Fm6/Ab',   root: 5,  bass: 8, voicing: [8, 12, 14, 19], scale: [0, 2, 3, 5, 7, 9, 10], color: [3, 9, 7, 0] },
        { name: 'Em7',      root: 4,  voicing: [7, 11, 14, 19], scale: [0, 2, 3, 5, 7, 9, 10], color: [3, 10, 2, 7] },
        { name: 'A7alt',    root: 9,  voicing: [1, 7, 10, 15],  scale: [0, 1, 3, 4, 6, 8, 10], color: [4, 10, 3, 8] },

        { name: 'Dm11',     root: 2,  voicing: [5, 7, 12, 16],  scale: [0, 2, 3, 5, 7, 9, 10], color: [3, 5, 10, 2] },
        { name: 'G7b9',     root: 7,  voicing: [11, 17, 20, 21], scale: [0, 1, 4, 5, 7, 8, 10], color: [4, 10, 1, 9] },
        { name: 'Em7b5',    root: 4,  voicing: [10, 14, 19, 23], scale: [0, 2, 3, 5, 6, 8, 10], color: [3, 6, 10, 2] },
        { name: 'A7#9',     root: 9,  voicing: [1, 7, 12, 16],  scale: [0, 3, 4, 5, 7, 8, 10], color: [4, 10, 3, 7] },

        { name: 'Dm9',      root: 2,  voicing: [5, 9, 12, 16],  scale: [0, 2, 3, 5, 7, 9, 10], color: [3, 10, 2, 7] },
        { name: 'Db9#11',   root: 1,  voicing: [5, 11, 13, 19], scale: [0, 2, 4, 6, 7, 9, 10], color: [4, 10, 6, 2] },
        { name: 'Cmaj9',    root: 0,  voicing: [4, 7, 11, 14],  scale: [0, 2, 4, 5, 7, 9, 11], color: [4, 11, 2, 9] },
        { name: 'Em7b5-A7', root: 9,  bass: 9, voicing: [1, 7, 10, 14], scale: [0, 1, 4, 5, 7, 8, 10], color: [4, 10, 1, 7] }
      ]
    },

    firesideReverie: {
      id: 'firesideReverie',
      title: '焚火と思索',
      subtitle: 'Fireside Reverie — Warm Hearth Ballad',
      defaultTempo: 58,
      rainWeight: 0.34,
      fireWeight: 0.82,
      palette: 'hearth',
      progression: [
        { name: 'Fmaj9',    root: 5,  voicing: [9, 12, 16, 19],  scale: [0, 2, 4, 7, 9, 11],    color: [4, 11, 2, 7] },
        { name: 'D7b9',     root: 2,  voicing: [6, 12, 15, 19],  scale: [0, 1, 4, 5, 7, 9, 10], color: [4, 10, 1, 9] },
        { name: 'Gm9',      root: 7,  voicing: [10, 14, 17, 21], scale: [0, 2, 3, 5, 7, 9, 10], color: [3, 10, 2, 7] },
        { name: 'C13sus4',  root: 0,  voicing: [5, 9, 10, 14],  scale: [0, 2, 5, 7, 9, 10],    color: [5, 10, 9, 2] },

        { name: 'Am7',      root: 9,  voicing: [0, 4, 7, 11],   scale: [0, 2, 3, 5, 7, 9, 10], color: [3, 10, 2, 7] },
        { name: 'Abdim7',   root: 8,  voicing: [11, 14, 17, 20], scale: [0, 2, 3, 5, 6, 8, 9, 11], color: [3, 6, 9, 0] },
        { name: 'Gm9',      root: 7,  voicing: [10, 14, 17, 21], scale: [0, 2, 3, 5, 7, 9, 10], color: [3, 10, 2, 7] },
        { name: 'C13b9',    root: 0,  voicing: [4, 9, 10, 13],  scale: [0, 1, 4, 5, 7, 9, 10], color: [4, 10, 9, 1] },

        { name: 'Bbmaj9',   root: 10, voicing: [2, 5, 9, 12],   scale: [0, 2, 4, 6, 7, 9, 11], color: [4, 11, 2, 9] },
        { name: 'Bbm6',     root: 10, voicing: [1, 5, 7, 12],   scale: [0, 2, 3, 5, 7, 9, 10], color: [3, 9, 2, 7] },
        { name: 'Am7',      root: 9,  voicing: [0, 4, 7, 11],   scale: [0, 2, 3, 5, 7, 9, 10], color: [3, 10, 2, 7] },
        { name: 'D7#9',     root: 2,  voicing: [6, 12, 17, 21], scale: [0, 3, 4, 5, 7, 9, 10], color: [4, 10, 3, 7] },

        { name: 'Gm11',     root: 7,  voicing: [10, 12, 17, 21], scale: [0, 2, 3, 5, 7, 9, 10], color: [3, 5, 10, 2] },
        { name: 'C9',       root: 0,  voicing: [4, 7, 10, 14],  scale: [0, 2, 4, 5, 7, 9, 10], color: [4, 10, 2, 9] },
        { name: 'Fmaj9',    root: 5,  voicing: [9, 12, 16, 19], scale: [0, 2, 4, 7, 9, 11],    color: [4, 11, 2, 7] },
        { name: 'Gm7/C',    root: 0,  voicing: [5, 7, 10, 14],  scale: [0, 2, 5, 7, 9, 10],    color: [5, 10, 2, 7] }
      ]
    },

    midnightJazz: {
      id: 'midnightJazz',
      title: '深夜の余韻',
      subtitle: 'Midnight Drizzle — Deep Minor Combo',
      defaultTempo: 55,
      rainWeight: 0.65,
      fireWeight: 0.62,
      palette: 'midnight',
      progression: [
        { name: 'Cm9',      root: 0,  voicing: [3, 7, 10, 14],  scale: [0, 2, 3, 5, 7, 9, 10], color: [3, 10, 2, 7] },
        { name: 'Fm9',      root: 5,  voicing: [8, 12, 15, 19], scale: [0, 2, 3, 5, 7, 8, 10], color: [3, 10, 2, 7] },
        { name: 'Bb13',     root: 10, voicing: [2, 7, 8, 12],   scale: [0, 2, 4, 5, 7, 9, 10], color: [4, 10, 9, 2] },
        { name: 'Ebmaj9',   root: 3,  voicing: [7, 10, 14, 17], scale: [0, 2, 4, 7, 9, 11],    color: [4, 11, 2, 7] },

        { name: 'Abmaj9',   root: 8,  voicing: [0, 3, 7, 10],   scale: [0, 2, 4, 6, 7, 9, 11], color: [4, 11, 2, 7] },
        { name: 'Dm7b5',    root: 2,  voicing: [5, 8, 12, 16],  scale: [0, 2, 3, 5, 6, 8, 10], color: [3, 6, 10, 2] },
        { name: 'G7alt',    root: 7,  voicing: [11, 17, 20, 22], scale: [0, 1, 3, 4, 6, 8, 10], color: [4, 10, 3, 8] },
        { name: 'Cm(maj9)', root: 0,  voicing: [3, 7, 11, 14],  scale: [0, 2, 3, 5, 7, 9, 11], color: [3, 11, 2, 7] },

        { name: 'Cm9/Bb',   root: 0,  bass: 10, voicing: [3, 7, 10, 14], scale: [0, 2, 3, 5, 7, 9, 10], color: [3, 10, 2, 7] },
        { name: 'Am7b5',    root: 9,  voicing: [0, 3, 7, 11],   scale: [0, 2, 3, 5, 6, 8, 10], color: [3, 6, 10, 2] },
        { name: 'Abmaj7#11',root: 8, voicing: [0, 2, 7, 10],   scale: [0, 2, 4, 6, 7, 9, 11], color: [4, 6, 11, 2] },
        { name: 'G7b13',    root: 7,  voicing: [11, 15, 17, 21], scale: [0, 1, 4, 5, 7, 8, 10], color: [4, 10, 8, 1] },

        { name: 'Fm9',      root: 5,  voicing: [8, 12, 15, 19], scale: [0, 2, 3, 5, 7, 8, 10], color: [3, 10, 2, 7] },
        { name: 'Bb7sus4',  root: 10, voicing: [3, 5, 8, 12],   scale: [0, 2, 5, 7, 9, 10],    color: [5, 10, 2, 7] },
        { name: 'Dm7b5',    root: 2,  voicing: [5, 8, 12, 16],  scale: [0, 2, 3, 5, 6, 8, 10], color: [3, 6, 10, 2] },
        { name: 'G7b9',     root: 7,  voicing: [11, 17, 20, 21], scale: [0, 1, 4, 5, 7, 8, 10], color: [4, 10, 1, 7] }
      ]
    }
  };

  /**
   * Voice-leads a 4-note chord voicing smoothly around the previous center MIDI note (~C3 to G4).
   */
  function voiceLeadChord(chord, prevVoicing) {
    const targetCenter = prevVoicing
      ? prevVoicing.reduce((a, b) => a + b, 0) / prevVoicing.length
      : 57; // A3 warm center

    const pcs = chord.voicing.map((n) => ((n % 12) + 12) % 12);
    let bestNotes = null;
    let bestCost = Infinity;

    for (let baseOct = 36; baseOct <= 60; baseOct += 12) {
      // Build ordered voicing from baseOct
      let raw = pcs.map((pc) => {
        let m = baseOct + pc;
        while (m < baseOct) m += 12;
        return m;
      }).sort((a, b) => a - b);

      // Ensure no wide gap > 12 inside inner voicing, try root-octave shifts of individual tones
      for (let shift = -12; shift <= 12; shift += 12) {
        const cand = raw.map((n) => n + shift);
        const min = cand[0];
        const max = cand[cand.length - 1];
        if (min < 46 || max > 72) continue;

        const center = cand.reduce((a, b) => a + b, 0) / cand.length;
        let cost = Math.abs(center - targetCenter) * 1.4;
        if (prevVoicing) {
          for (let i = 0; i < Math.min(cand.length, prevVoicing.length); i++) {
            cost += Math.abs(cand[i] - prevVoicing[i]) * 0.65;
          }
        }
        // Slight preference for 52..65 range
        cost += Math.abs(center - 57) * 0.25;

        if (cost < bestCost) {
          bestCost = cost;
          bestNotes = cand;
        }
      }
    }

    return bestNotes || chord.voicing.map((n) => 48 + (n % 12));
  }

  /**
   * Builds upright bass line for 1 bar (4 beats) in warm double bass register (38..55).
   */
  function generateBassBar(chord, nextChord, barIndex) {
    const bassPc = chord.bass !== undefined ? chord.bass : chord.root;
    const nextPc = nextChord ? (nextChord.bass !== undefined ? nextChord.bass : nextChord.root) : bassPc;

    let root = 36 + bassPc;
    if (root < 38) root += 12;
    if (root > 50) root -= 12;

    let fifth = root + 7;
    if (fifth > 55) fifth -= 12;

    let nextRoot = 36 + nextPc;
    if (nextRoot < 38) nextRoot += 12;
    if (nextRoot > 50) nextRoot -= 12;

    const approach = nextRoot + (Math.random() < 0.6 ? -1 : 1);

    // Ballad feel: mostly half-note two-feel, occasional gentle 4-beat walk on turnaround bars (every 4th bar)
    const isTurnaround = (barIndex % 4 === 3);
    if (!isTurnaround && Math.random() < 0.78) {
      const events = [
        { beat: 0, midi: root, durBeats: 1.85, vel: 0.72 }
      ];
      if (Math.random() < 0.85) {
        const beat3Note = Math.random() < 0.35 ? approach : fifth;
        events.push({ beat: 2, midi: beat3Note, durBeats: 1.75, vel: 0.6 });
      }
      return events;
    }

    // Gentle ballad 4-beat walk
    const thirdInterval = chord.scale.includes(3) ? 3 : 4;
    const third = root + thirdInterval;
    return [
      { beat: 0, midi: root, durBeats: 0.95, vel: 0.74 },
      { beat: 1, midi: third <= 55 ? third : third - 12, durBeats: 0.9, vel: 0.56 },
      { beat: 2, midi: fifth, durBeats: 0.95, vel: 0.64 },
      { beat: 3, midi: approach, durBeats: 0.9, vel: 0.54 }
    ];
  }

  /**
   * Generates a lyrical, contemplative jazz piano melody for a bar (beats 0..4),
   * maintaining continuity with the previous melody pitch and leaving natural breathing space.
   */
  class MelodyImproviser {
    constructor() {
      this.lastMidi = 69; // A4
      this.phraseDensity = 0.65;
      this.restingBars = 0;
      this.direction = 1;
    }

    reset() {
      this.lastMidi = 69;
      this.restingBars = 0;
      this.direction = 1;
    }

    getAvailableScaleMidis(chord, minMidi = 60, maxMidi = 84) {
      const absPcs = chord.scale.map((deg) => (chord.root + deg) % 12);
      const colorAbsPcs = chord.color.map((deg) => (chord.root + deg) % 12);
      const notes = [];
      for (let m = minMidi; m <= maxMidi; m++) {
        const pc = m % 12;
        if (absPcs.includes(pc)) {
          notes.push({ midi: m, isColor: colorAbsPcs.includes(pc) });
        }
      }
      return notes;
    }

    pickNextNote(pool, preferColor = false, maxJump = 7) {
      let candidates = pool.filter((n) => Math.abs(n.midi - this.lastMidi) <= maxJump);
      if (preferColor) {
        const colored = candidates.filter((n) => n.isColor);
        if (colored.length > 0) candidates = colored;
      }
      if (candidates.length === 0) candidates = pool;

      // Bias gently toward melodic arch direction & sweet spot (65..79)
      const weighted = candidates.map((n) => {
        const diff = n.midi - this.lastMidi;
        let w = 1;
        if (diff === 0) w *= 0.25;
        if (diff * this.direction > 0 && Math.abs(diff) <= 5) w *= 2.2;
        if (n.isColor) w *= 1.8;
        const centerDist = Math.abs(n.midi - 72);
        w *= Math.max(0.25, 1.4 - centerDist * 0.08);
        return { note: n, w };
      });

      const total = weighted.reduce((acc, x) => acc + x.w, 0);
      let r = Math.random() * total;
      for (const item of weighted) {
        r -= item.w;
        if (r <= 0) {
          if (item.note.midi > 79) this.direction = -1;
          else if (item.note.midi < 63) this.direction = 1;
          else if (Math.random() < 0.28) this.direction *= -1;
          this.lastMidi = item.note.midi;
          return item.note;
        }
      }
      return weighted[0].note;
    }

    generateBar(chord, barIndex) {
      // Natural breathing space every ~4 bars or stochastically
      if (this.restingBars > 0) {
        this.restingBars--;
        return [];
      }

      if (barIndex % 4 === 3 && Math.random() < 0.55) {
        this.restingBars = 0;
        // Just a soft lingering pickup or silence at the end of 4-bar phrase
        if (Math.random() < 0.45) return [];
      }

      const pool = this.getAvailableScaleMidis(chord, 60, 83);
      const events = [];

      // Choose a rhythmic ballad motif for the bar
      const motifs = [
        // Motif A: Singing long note + gentle answer
        [
          { beat: 0.5, dur: 1.8, vel: 0.68, color: true },
          { beat: 2.5, dur: 0.65, vel: 0.55, color: false },
          { beat: 3.16, dur: 1.2, vel: 0.62, color: true }
        ],
        // Motif B: Sparse Bill Evans reflection (2 notes)
        [
          { beat: 0.0, dur: 2.4, vel: 0.72, color: true },
          { beat: 2.66, dur: 1.5, vel: 0.54, color: true }
        ],
        // Motif C: Lyrical triplet / swung turn
        [
          { beat: 1.0, dur: 0.7, vel: 0.58, color: true },
          { beat: 1.66, dur: 0.55, vel: 0.52, color: false },
          { beat: 2.16, dur: 0.6, vel: 0.6, color: false },
          { beat: 3.0, dur: 1.6, vel: 0.66, color: true }
        ],
        // Motif D: Late bar sigh
        [
          { beat: 1.5, dur: 1.3, vel: 0.62, color: true },
          { beat: 3.0, dur: 0.55, vel: 0.5, color: false },
          { beat: 3.66, dur: 1.2, vel: 0.58, color: true }
        ],
        // Motif E: Single luminous bell-like color tone
        [
          { beat: 0.66, dur: 3.1, vel: 0.64, color: true }
        ]
      ];

      const chosen = motifs[Math.floor(Math.random() * motifs.length)];
      for (let i = 0; i < chosen.length; i++) {
        const slot = chosen[i];
        const picked = this.pickNextNote(pool, slot.color, i === 0 ? 8 : 5);

        // Occasional delicate jazz grace-note slide (semitone below into color tone)
        if (slot.color && i === 0 && Math.random() < 0.28 && picked.midi > 61) {
          events.push({
            beat: Math.max(0, slot.beat - 0.07),
            midi: picked.midi - 1,
            durBeats: 0.09,
            vel: slot.vel * 0.52,
            isGrace: true
          });
        }

        // Human velocity variance
        const humanVel = Math.max(0.28, Math.min(0.82, slot.vel + (Math.random() - 0.5) * 0.1));
        events.push({
          beat: slot.beat,
          midi: picked.midi,
          durBeats: slot.dur,
          vel: humanVel,
          isGrace: false
        });
      }

      if (Math.random() < 0.18) {
        this.restingBars = 1;
      }

      return events;
    }

    pickInteractiveNote(chord, xNorm) {
      const pool = this.getAvailableScaleMidis(chord, 60, 86);
      const idx = Math.max(0, Math.min(pool.length - 1, Math.floor(xNorm * pool.length)));
      return pool[idx].midi;
    }
  }

  global.JazzTheory = {
    PRESETS,
    midiToFreq,
    midiToName,
    voiceLeadChord,
    generateBassBar,
    MelodyImproviser
  };
})(window);
