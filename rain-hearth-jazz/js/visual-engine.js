(function (global) {
  'use strict';

  class RainHearthVisualEngine {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.width = 0;
      this.height = 0;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);

      this.ripples = [];
      this.drops = [];
      this.embers = [];
      this.glowBursts = [];

      this.rainLevel = 0.64;
      this.fireLevel = 0.56;
      this.isPlaying = false;
      this.hearthPulse = 0;
      this.time = 0;

      this.resize();
      window.addEventListener('resize', () => this.resize());
      this._seedAmbient();
    }

    resize() {
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.floor(this.width * this.dpr);
      this.canvas.height = Math.floor(this.height * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    _seedAmbient() {
      for (let i = 0; i < 28; i++) {
        this.embers.push(this._createEmber(true));
      }
      for (let i = 0; i < 36; i++) {
        this.drops.push(this._createFallingDrop(true));
      }
    }

    _createFallingDrop(randomY = false) {
      return {
        x: Math.random() * (this.width + 120) - 60,
        y: randomY ? Math.random() * this.height : -20 - Math.random() * 140,
        targetY: this.height * (0.22 + Math.random() * 0.72),
        len: 10 + Math.random() * 18,
        speed: 420 + Math.random() * 280,
        alpha: 0.08 + Math.random() * 0.16,
        wind: -28
      };
    }

    _createEmber(randomY = false) {
      const spreadX = this.width * 0.5 + (Math.random() - 0.5) * this.width * 0.75;
      return {
        x: spreadX,
        y: randomY ? this.height * (0.52 + Math.random() * 0.48) : this.height + 10 + Math.random() * 40,
        vx: (Math.random() - 0.5) * 14,
        vy: -(14 + Math.random() * 26),
        radius: 1.0 + Math.random() * 2.1,
        life: 0,
        maxLife: 4.5 + Math.random() * 5.5,
        phase: Math.random() * Math.PI * 2,
        hue: 24 + Math.random() * 18
      };
    }

    setLevels(rainLevel, fireLevel) {
      this.rainLevel = rainLevel;
      this.fireLevel = fireLevel;
    }

    setPlaying(playing) {
      this.isPlaying = playing;
    }

    /**
     * Spawns a luminous ripple on the water/night surface.
     */
    spawnRipple(opts) {
      const {
        x,
        y,
        maxRadius = 110,
        color = '170, 210, 238',
        alpha = 0.55,
        rings = 2,
        duration = 2.6,
        lineWidth = 1.4,
        glow = true
      } = opts;

      this.ripples.push({
        x,
        y,
        age: 0,
        duration,
        maxRadius,
        color,
        alpha,
        rings,
        lineWidth
      });

      if (glow) {
        this.glowBursts.push({
          x,
          y,
          age: 0,
          duration: duration * 0.72,
          radius: maxRadius * 0.58,
          color,
          alpha: alpha * 0.36
        });
      }

      if (this.ripples.length > 90) {
        this.ripples.shift();
      }
    }

    handleAudioEvent(ev) {
      const w = this.width;
      const h = this.height;

      if (ev.type === 'pianoMelody') {
        const normPitch = Math.max(0, Math.min(1, (ev.midi - 58) / 26));
        const x = w * (0.14 + normPitch * 0.72) + (Math.random() - 0.5) * 42;
        const y = h * (0.24 + (1 - normPitch) * 0.44) + (Math.random() - 0.5) * 46;

        // Warm amber in low-mid -> champagne ivory -> moonlit cyan in high register
        let color;
        if (normPitch < 0.42) {
          color = '238, 178, 110';
        } else if (normPitch < 0.72) {
          color = '245, 226, 192';
        } else {
          color = '164, 212, 240';
        }

        this.spawnRipple({
          x,
          y,
          maxRadius: 90 + ev.intensity * 130,
          color,
          alpha: 0.35 + ev.intensity * 0.42,
          rings: 3,
          duration: Math.max(2.2, Math.min(4.2, ev.duration * 1.1)),
          lineWidth: 1.5,
          glow: true
        });
      } else if (ev.type === 'pianoChord') {
        const x = w * (0.34 + Math.random() * 0.32);
        const y = h * (0.48 + Math.random() * 0.22);
        this.spawnRipple({
          x,
          y,
          maxRadius: 170 + ev.intensity * 120,
          color: '226, 164, 98',
          alpha: 0.24 + ev.intensity * 0.16,
          rings: 2,
          duration: 3.8,
          lineWidth: 1.2,
          glow: true
        });
      } else if (ev.type === 'bass') {
        const x = w * (0.38 + Math.random() * 0.24);
        const y = h * (0.68 + Math.random() * 0.14);
        this.spawnRipple({
          x,
          y,
          maxRadius: 130 + ev.intensity * 70,
          color: '198, 134, 84',
          alpha: 0.18 + ev.intensity * 0.12,
          rings: 1,
          duration: 2.8,
          lineWidth: 1.8,
          glow: true
        });
      } else if (ev.type === 'raindrop') {
        const x = w * (0.5 + ev.pan * 0.46) + (Math.random() - 0.5) * 40;
        const y = h * (0.14 + Math.random() * 0.74);
        this.spawnRipple({
          x,
          y,
          maxRadius: 28 + ev.intensity * 54,
          color: ev.pitchNorm > 0.55 ? '176, 216, 242' : '138, 186, 224',
          alpha: 0.22 + ev.intensity * 0.28,
          rings: 2,
          duration: 1.45 + ev.intensity * 0.75,
          lineWidth: 1.05,
          glow: true
        });
      } else if (ev.type === 'ember') {
        this.hearthPulse = Math.min(1, this.hearthPulse + ev.intensity * 0.32);
        if (this.embers.length < 75) {
          const e = this._createEmber(false);
          e.x = w * (0.5 + ev.pan * 0.35) + (Math.random() - 0.5) * 60;
          e.vy *= 1.15 + ev.intensity * 0.45;
          e.radius *= 1.2;
          this.embers.push(e);
        }
      }
    }

    triggerManualRipple(x, y) {
      this.spawnRipple({
        x,
        y,
        maxRadius: 150,
        color: '238, 198, 145',
        alpha: 0.62,
        rings: 3,
        duration: 2.8,
        lineWidth: 1.6,
        glow: true
      });
    }

    update(dt) {
      this.time += dt;
      this.hearthPulse = Math.max(0, this.hearthPulse - dt * 1.4);

      // Idle subtle ambient raindrops even when paused so the scene feels alive
      if (!this.isPlaying && this.rainLevel > 0.05 && Math.random() < dt * (1.2 + this.rainLevel * 3.5)) {
        this.spawnRipple({
          x: Math.random() * this.width,
          y: this.height * (0.15 + Math.random() * 0.75),
          maxRadius: 26 + Math.random() * 44,
          color: '150, 196, 228',
          alpha: 0.16 + Math.random() * 0.16,
          rings: 2,
          duration: 1.7,
          lineWidth: 1.0,
          glow: false
        });
      }

      // Falling rain streaks
      const activeDropTarget = Math.floor(10 + this.rainLevel * 58);
      while (this.drops.length < activeDropTarget) {
        this.drops.push(this._createFallingDrop(false));
      }
      if (this.drops.length > activeDropTarget + 10) {
        this.drops.length = activeDropTarget;
      }

      for (let i = 0; i < this.drops.length; i++) {
        const d = this.drops[i];
        d.x += d.wind * dt;
        d.y += d.speed * dt;
        if (d.y >= d.targetY) {
          if (Math.random() < 0.25 * this.rainLevel) {
            this.spawnRipple({
              x: d.x,
              y: d.y,
              maxRadius: 18 + Math.random() * 24,
              color: '146, 190, 224',
              alpha: 0.15,
              rings: 1,
              duration: 1.15,
              lineWidth: 0.9,
              glow: false
            });
          }
          this.drops[i] = this._createFallingDrop(false);
        }
      }

      // Bonfire embers
      const targetEmbers = Math.floor(this.fireLevel * 36);
      while (this.embers.length < targetEmbers) {
        this.embers.push(this._createEmber(false));
      }
      for (let i = this.embers.length - 1; i >= 0; i--) {
        const e = this.embers[i];
        e.life += dt;
        e.x += (e.vx + Math.sin(this.time * 1.4 + e.phase) * 9) * dt;
        e.y += e.vy * dt;
        if (e.life >= e.maxLife || e.y < this.height * 0.15) {
          if (this.embers.length <= targetEmbers) {
            this.embers[i] = this._createEmber(false);
          } else {
            this.embers.splice(i, 1);
          }
        }
      }

      // Ripples
      for (let i = this.ripples.length - 1; i >= 0; i--) {
        this.ripples[i].age += dt;
        if (this.ripples[i].age >= this.ripples[i].duration) {
          this.ripples.splice(i, 1);
        }
      }

      // Glow bursts
      for (let i = this.glowBursts.length - 1; i >= 0; i--) {
        this.glowBursts[i].age += dt;
        if (this.glowBursts[i].age >= this.glowBursts[i].duration) {
          this.glowBursts.splice(i, 1);
        }
      }
    }

    render() {
      const ctx = this.ctx;
      const w = this.width;
      const h = this.height;

      // 1. Deep nocturnal slate-indigo gradient
      const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
      bgGrad.addColorStop(0, '#050810');
      bgGrad.addColorStop(0.55, '#09101b');
      bgGrad.addColorStop(1, '#0d131d');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      // 2. Subtle warm hearth glow at bottom horizon
      if (this.fireLevel > 0.02) {
        const flicker = 0.88 + Math.sin(this.time * 2.7) * 0.06 + Math.sin(this.time * 6.1) * 0.04 + this.hearthPulse * 0.25;
        const fireAlpha = Math.min(0.42, this.fireLevel * 0.24 * flicker);
        const hearthGrad = ctx.createRadialGradient(
          w * 0.5,
          h * 1.04,
          10,
          w * 0.5,
          h * 0.96,
          Math.max(w, h) * 0.56
        );
        hearthGrad.addColorStop(0, `rgba(236, 138, 64, ${fireAlpha})`);
        hearthGrad.addColorStop(0.45, `rgba(196, 98, 46, ${fireAlpha * 0.42})`);
        hearthGrad.addColorStop(1, 'rgba(20, 12, 10, 0)');
        ctx.fillStyle = hearthGrad;
        ctx.fillRect(0, 0, w, h);
      }

      // 3. Soft moonlight reflection shimmer on upper water
      const moonGrad = ctx.createRadialGradient(w * 0.5, h * 0.2, 10, w * 0.5, h * 0.3, w * 0.55);
      moonGrad.addColorStop(0, `rgba(110, 152, 190, ${0.05 + this.rainLevel * 0.05})`);
      moonGrad.addColorStop(1, 'rgba(10, 16, 26, 0)');
      ctx.fillStyle = moonGrad;
      ctx.fillRect(0, 0, w, h);

      // 4. Falling delicate rain streaks
      if (this.rainLevel > 0.02) {
        ctx.save();
        ctx.lineCap = 'round';
        for (const d of this.drops) {
          ctx.strokeStyle = `rgba(175, 210, 236, ${d.alpha * (0.4 + this.rainLevel * 0.7)})`;
          ctx.lineWidth = 0.85;
          ctx.beginPath();
          ctx.moveTo(d.x, d.y);
          ctx.lineTo(d.x + d.wind * 0.022, d.y + d.len);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 5. Additive luminous glows & ripples
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      for (const g of this.glowBursts) {
        const t = g.age / g.duration;
        const ease = 1 - Math.pow(1 - t, 2.2);
        const fade = Math.sin(Math.min(1, t) * Math.PI) * (1 - t * 0.4);
        const r = 10 + g.radius * ease;
        const grad = ctx.createRadialGradient(g.x, g.y, 0, g.x, g.y, r);
        grad.addColorStop(0, `rgba(${g.color}, ${g.alpha * fade})`);
        grad.addColorStop(0.55, `rgba(${g.color}, ${g.alpha * fade * 0.35})`);
        grad.addColorStop(1, `rgba(${g.color}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(g.x, g.y, r, 0, Math.PI * 2);
        ctx.fill();
      }

      for (const rp of this.ripples) {
        const t = rp.age / rp.duration;
        for (let ring = 0; ring < rp.rings; ring++) {
          const delay = ring * 0.14;
          const localT = (t - delay) / (1 - delay);
          if (localT <= 0 || localT >= 1) continue;

          // Smooth deceleration (water surface wave expansion)
          const easeOut = 1 - Math.pow(1 - localT, 2.6);
          const radius = 3 + rp.maxRadius * easeOut;
          const fade = Math.pow(1 - localT, 1.85) * (1 - ring * 0.22);
          const a = rp.alpha * fade;
          if (a <= 0.004) continue;

          ctx.strokeStyle = `rgba(${rp.color}, ${a})`;
          ctx.lineWidth = Math.max(0.45, rp.lineWidth * (1 - localT * 0.55));
          ctx.beginPath();
          // Subtle perspective squash on water surface (0.86 vertical ratio)
          ctx.ellipse(rp.x, rp.y, radius, radius * 0.84, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // 6. Floating bonfire embers
      if (this.fireLevel > 0.02) {
        for (const e of this.embers) {
          const t = e.life / e.maxLife;
          const fade = Math.sin(t * Math.PI) * this.fireLevel;
          if (fade <= 0.01) continue;
          const grad = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, e.radius * 3.2);
          grad.addColorStop(0, `hsla(${e.hue}, 95%, 74%, ${fade * 0.85})`);
          grad.addColorStop(0.45, `hsla(${e.hue}, 90%, 56%, ${fade * 0.32})`);
          grad.addColorStop(1, `hsla(${e.hue}, 85%, 45%, 0)`);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(e.x, e.y, e.radius * 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
    }
  }

  global.RainHearthVisualEngine = RainHearthVisualEngine;
})(window);
