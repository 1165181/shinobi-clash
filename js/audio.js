/* 忍界对决 · 原创程序化音频
 * 不加载任何外部音频文件：战斗音效用 Web Audio 实时合成，
 * 背景音乐是一段原创的五声音阶「月下天守」循环。
 */
(function () {
  'use strict';

  const NOTE = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.sfxBus = null;
      this.musicBus = null;
      this.delaySend = null;
      this.noiseBuf = null;
      this.muted = false;
      this.timer = null;
      this.step = 0;
      this.nextTime = 0;
      this.stepDur = 60 / 91 / 2;
      this.volume = 0.62;
    }

    unlock() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
        const ctx = this.ctx;
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -18;
        comp.knee.value = 16;
        comp.ratio.value = 5;
        comp.attack.value = 0.004;
        comp.release.value = 0.2;
        comp.connect(ctx.destination);
        this.master = ctx.createGain();
        this.master.gain.value = this.muted ? 0 : this.volume;
        this.master.connect(comp);
        this.sfxBus = ctx.createGain();
        this.sfxBus.gain.value = 0.9;
        this.sfxBus.connect(this.master);
        this.musicBus = ctx.createGain();
        this.musicBus.gain.value = 0.5;
        this.musicBus.connect(this.master);
        // 类似琴弦余韵的延迟回声
        const delay = ctx.createDelay(1);
        delay.delayTime.value = 0.31;
        const fb = ctx.createGain();
        fb.gain.value = 0.27;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 1900;
        const wet = ctx.createGain();
        wet.gain.value = 0.32;
        this.delaySend = ctx.createGain();
        this.delaySend.gain.value = 1;
        this.delaySend.connect(delay);
        delay.connect(lp);
        lp.connect(fb);
        fb.connect(delay);
        lp.connect(wet);
        wet.connect(this.musicBus);
        // 白噪声缓冲
        const len = Math.floor(ctx.sampleRate * 1.2);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        let last = 0;
        for (let i = 0; i < len; i++) {
          const white = Math.random() * 2 - 1;
          last = (last + 0.04 * white) / 1.04;
          data[i] = white * 0.82 + last * 2.2;
        }
        this.noiseBuf = buf;
        this.startMusic();
      } catch (err) {
        this.ctx = null;
      }
    }

    setMuted(m) {
      this.muted = !!m;
      if (this.ctx && this.master) {
        this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.035);
      }
      return this.muted;
    }

    toggleMute() {
      return this.setMuted(!this.muted);
    }

    /* ----------------------------- 基础合成 ----------------------------- */

    tone(opts) {
      const ctx = this.ctx;
      if (!ctx) return;
      const {
        type = 'sine', f0 = 440, f1 = f0, dur = 0.15, gain = 0.12,
        delay = 0, bus = this.sfxBus, attack = 0.004, curve = 'expo', detune = 0
      } = opts;
      const t0 = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, f0), t0);
      if (f1 !== f0) {
        if (curve === 'expo') osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
        else osc.frequency.linearRampToValueAtTime(Math.max(20, f1), t0 + dur);
      }
      if (detune) osc.detune.value = detune;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(gain, t0 + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g);
      g.connect(bus);
      osc.start(t0);
      osc.stop(t0 + dur + 0.04);
    }

    noise(opts) {
      const ctx = this.ctx;
      if (!ctx || !this.noiseBuf) return;
      const {
        dur = 0.15, gain = 0.15, f0 = 1200, f1 = f0, q = 0.9,
        type = 'bandpass', delay = 0, bus = this.sfxBus, attack = 0.004, curve = 'expo'
      } = opts;
      const t0 = ctx.currentTime + delay;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      const filt = ctx.createBiquadFilter();
      filt.type = type;
      filt.Q.value = q;
      filt.frequency.setValueAtTime(Math.max(30, f0), t0);
      if (f1 !== f0) {
        if (curve === 'expo') filt.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t0 + dur);
        else filt.frequency.linearRampToValueAtTime(Math.max(30, f1), t0 + dur);
      }
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(gain, t0 + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(filt);
      filt.connect(g);
      g.connect(bus);
      src.start(t0, Math.random() * 0.4);
      src.stop(t0 + dur + 0.04);
    }

    /* ----------------------------- 战斗音效 ----------------------------- */

    play(name) {
      if (!this.ctx || this.muted) return;
      const S = this;
      switch (name) {
        case 'click':
          S.tone({ type: 'sine', f0: 520, f1: 820, dur: 0.075, gain: 0.1 });
          S.noise({ type: 'highpass', f0: 3200, dur: 0.035, gain: 0.035 });
          break;
        case 'back':
          S.tone({ type: 'sine', f0: 560, f1: 330, dur: 0.1, gain: 0.095 });
          break;
        case 'deny':
          S.tone({ type: 'triangle', f0: 180, f1: 150, dur: 0.09, gain: 0.1 });
          S.tone({ type: 'triangle', f0: 150, f1: 120, dur: 0.11, gain: 0.08, delay: 0.085 });
          break;
        case 'hover':
          S.tone({ type: 'sine', f0: 740, f1: 880, dur: 0.045, gain: 0.035 });
          break;
        case 'slash1':
          S.noise({ type: 'bandpass', f0: 800, f1: 3400, f1: 3200, dur: 0.17, gain: 0.19, q: 1.2 });
          S.tone({ type: 'sine', f0: 1650, f1: 720, dur: 0.12, gain: 0.055 });
          break;
        case 'slash2':
          S.noise({ type: 'bandpass', f0: 1700, f1: 680, dur: 0.19, gain: 0.19, q: 1.1 });
          S.tone({ type: 'triangle', f0: 1250, f1: 2050, dur: 0.14, gain: 0.045 });
          break;
        case 'slashHeavy':
          S.noise({ type: 'bandpass', f0: 520, f1: 2400, dur: 0.28, gain: 0.28, q: 0.8 });
          S.noise({ type: 'highpass', f0: 3800, f1: 1500, dur: 0.2, gain: 0.1 });
          S.tone({ type: 'sine', f0: 240, f1: 95, dur: 0.24, gain: 0.17 });
          S.tone({ type: 'triangle', f0: 1900, f1: 980, dur: 0.18, gain: 0.06 });
          break;
        case 'slashDash':
          S.noise({ type: 'bandpass', f0: 600, f1: 4200, dur: 0.24, gain: 0.26, q: 1.6 });
          S.noise({ type: 'highpass', f0: 3000, f1: 2400, dur: 0.3, gain: 0.08, delay: 0.07 });
          S.tone({ type: 'sine', f0: 920, f1: 2460, dur: 0.18, gain: 0.06 });
          break;
        case 'slashRise':
          S.noise({ type: 'bandpass', f0: 550, f1: 3900, dur: 0.32, gain: 0.25, q: 1.4 });
          S.tone({ type: 'triangle', f0: 420, f1: 1560, dur: 0.35, gain: 0.075 });
          break;
        case 'punchSoft':
          S.noise({ type: 'bandpass', f0: 1100, f1: 650, dur: 0.09, gain: 0.14, q: 0.9 });
          S.tone({ type: 'sine', f0: 205, f1: 96, dur: 0.09, gain: 0.12 });
          break;
        case 'punch':
          S.noise({ type: 'bandpass', f0: 1350, f1: 540, dur: 0.13, gain: 0.2, q: 0.8 });
          S.tone({ type: 'triangle', f0: 225, f1: 82, dur: 0.13, gain: 0.16 });
          break;
        case 'punchHeavy':
          S.noise({ type: 'bandpass', f0: 700, f1: 240, dur: 0.23, gain: 0.3, q: 0.7 });
          S.tone({ type: 'sine', f0: 150, f1: 48, dur: 0.24, gain: 0.24 });
          break;
        case 'kick':
          S.noise({ type: 'bandpass', f0: 520, f1: 1800, dur: 0.15, gain: 0.2, q: 1.2 });
          S.tone({ type: 'sine', f0: 170, f1: 74, dur: 0.1, gain: 0.12 });
          break;
        case 'hit':
          S.noise({ type: 'bandpass', f0: 1700, f1: 760, dur: 0.085, gain: 0.24, q: 0.8 });
          S.tone({ type: 'triangle', f0: 175, f1: 64, dur: 0.11, gain: 0.23 });
          S.tone({ type: 'square', f0: 980, f1: 340, dur: 0.04, gain: 0.045 });
          break;
        case 'heavyHit':
          S.noise({ type: 'bandpass', f0: 900, f1: 230, dur: 0.19, gain: 0.34, q: 0.7 });
          S.tone({ type: 'sine', f0: 134, f1: 38, dur: 0.22, gain: 0.34 });
          S.tone({ type: 'triangle', f0: 280, f1: 100, dur: 0.15, gain: 0.13 });
          break;
        case 'block':
          S.tone({ type: 'square', f0: 940, f1: 760, dur: 0.065, gain: 0.09 });
          S.tone({ type: 'sine', f0: 1380, f1: 1200, dur: 0.11, gain: 0.08 });
          S.noise({ type: 'highpass', f0: 2900, dur: 0.055, gain: 0.1 });
          break;
        case 'guardBreak':
          S.noise({ type: 'highpass', f0: 2600, f1: 700, dur: 0.3, gain: 0.24 });
          S.tone({ type: 'square', f0: 1480, f1: 420, dur: 0.23, gain: 0.1 });
          S.tone({ type: 'triangle', f0: 280, f1: 90, dur: 0.26, gain: 0.22 });
          break;
        case 'explosion':
          S.noise({ type: 'lowpass', f0: 1300, f1: 110, dur: 0.46, gain: 0.36, q: 0.8 });
          S.tone({ type: 'sine', f0: 104, f1: 30, dur: 0.42, gain: 0.32 });
          S.noise({ type: 'bandpass', f0: 2500, f1: 600, dur: 0.19, gain: 0.16, delay: 0.03 });
          break;
        case 'fireball':
          S.noise({ type: 'lowpass', f0: 620, f1: 2000, dur: 0.38, gain: 0.25, q: 1.1 });
          S.tone({ type: 'sawtooth', f0: 92, f1: 55, dur: 0.38, gain: 0.075 });
          S.noise({ type: 'bandpass', f0: 3600, f1: 1300, dur: 0.3, gain: 0.08, delay: 0.06, q: 2 });
          break;
        case 'emberVanish':
          S.tone({ type: 'sine', f0: 460, f1: 1420, dur: 0.18, gain: 0.068 });
          S.noise({ type: 'highpass', f0: 1800, f1: 5200, dur: 0.24, gain: 0.13 });
          break;
        case 'emberAppear':
          S.tone({ type: 'triangle', f0: 1040, f1: 290, dur: 0.16, gain: 0.085 });
          S.noise({ type: 'bandpass', f0: 600, f1: 2100, dur: 0.17, gain: 0.17, q: 1.7 });
          S.noise({ type: 'lowpass', f0: 380, dur: 0.1, gain: 0.12 });
          break;
        case 'jump':
          S.tone({ type: 'sine', f0: 250, f1: 510, dur: 0.11, gain: 0.075 });
          S.noise({ type: 'highpass', f0: 2400, dur: 0.07, gain: 0.035 });
          break;
        case 'airJump':
          S.tone({ type: 'sine', f0: 420, f1: 920, dur: 0.13, gain: 0.07 });
          S.noise({ type: 'bandpass', f0: 1700, f1: 3800, dur: 0.16, gain: 0.07, q: 1.3 });
          break;
        case 'dash':
          S.noise({ type: 'bandpass', f0: 480, f1: 2700, dur: 0.18, gain: 0.22, q: 1.4 });
          S.noise({ type: 'highpass', f0: 4200, f1: 2200, dur: 0.15, gain: 0.04 });
          break;
        case 'land':
          S.noise({ type: 'lowpass', f0: 560, f1: 180, dur: 0.09, gain: 0.12 });
          S.tone({ type: 'sine', f0: 105, f1: 52, dur: 0.09, gain: 0.09 });
          break;
        case 'roundStart':
          S.gong(0);
          break;
        case 'fight':
          S.gong(0.25);
          S.tone({ type: 'triangle', f0: 880, f1: 1320, dur: 0.22, gain: 0.06, delay: 0.02 });
          break;
        case 'ultReady':
          [0, 0.09, 0.18].forEach((d, i) => S.tone({ type: 'triangle', f0: NOTE(74 + i * 3), dur: 0.3, gain: 0.065, delay: d }));
          S.noise({ type: 'highpass', f0: 3500, f1: 6500, dur: 0.35, gain: 0.045 });
          break;
        case 'ultCharge':
          S.tone({ type: 'sine', f0: 150, f1: 720, dur: 0.52, gain: 0.075 });
          S.noise({ type: 'bandpass', f0: 350, f1: 4200, dur: 0.52, gain: 0.16, q: 1.8 });
          S.tone({ type: 'triangle', f0: 880, f1: 1760, dur: 0.3, gain: 0.04, delay: 0.22 });
          break;
        case 'ultChargeFire':
          S.tone({ type: 'sawtooth', f0: 110, f1: 390, dur: 0.52, gain: 0.055 });
          S.tone({ type: 'sine', f0: 240, f1: 960, dur: 0.5, gain: 0.065 });
          S.noise({ type: 'lowpass', f0: 280, f1: 4200, dur: 0.52, gain: 0.2, q: 1.4 });
          break;
        case 'ultSlash':
          S.noise({ type: 'bandpass', f0: 480, f1: 5200, dur: 0.33, gain: 0.33, q: 1.1 });
          S.tone({ type: 'sine', f0: 1480, f1: 420, dur: 0.3, gain: 0.105 });
          S.tone({ type: 'sine', f0: 130, f1: 44, dur: 0.32, gain: 0.3 });
          break;
        case 'dragon':
          S.noise({ type: 'bandpass', f0: 360, f1: 2100, dur: 0.66, gain: 0.31, q: 1.0 });
          S.noise({ type: 'lowpass', f0: 160, f1: 740, dur: 0.75, gain: 0.25, q: 1.4 });
          S.tone({ type: 'sawtooth', f0: 72, f1: 160, dur: 0.62, gain: 0.09 });
          S.tone({ type: 'triangle', f0: 600, f1: 2100, dur: 0.5, gain: 0.045, delay: 0.12 });
          break;
        case 'ultIgnite':
          S.noise({ type: 'lowpass', f0: 1900, f1: 250, dur: 0.3, gain: 0.3 });
          S.tone({ type: 'sawtooth', f0: 160, f1: 58, dur: 0.3, gain: 0.13 });
          break;
        case 'phoenix':
          S.noise({ type: 'lowpass', f0: 1200, f1: 3800, dur: 0.55, gain: 0.27, q: 1.2 });
          S.noise({ type: 'bandpass', f0: 2200, f1: 920, dur: 0.74, gain: 0.18, q: 2.2, delay: 0.06 });
          S.tone({ type: 'sawtooth', f0: 220, f1: 880, dur: 0.48, gain: 0.07 });
          S.tone({ type: 'sine', f0: 880, f1: 1320, dur: 0.6, gain: 0.055, delay: 0.1 });
          S.tone({ type: 'sine', f0: 1320, f1: 1760, dur: 0.45, gain: 0.035, delay: 0.18 });
          break;
        case 'ko':
          S.tone({ type: 'sine', f0: 104, f1: 28, dur: 0.9, gain: 0.45 });
          S.noise({ type: 'lowpass', f0: 1600, f1: 100, dur: 0.8, gain: 0.32 });
          S.tone({ type: 'triangle', f0: 460, f1: 138, dur: 0.65, gain: 0.1, delay: 0.05 });
          S.noise({ type: 'highpass', f0: 3200, dur: 0.45, gain: 0.055, delay: 0.12 });
          break;
        case 'victory':
          [74, 77, 81, 86, 89].forEach((n, i) => {
            S.tone({ type: 'triangle', f0: NOTE(n), dur: 0.72, gain: 0.085, delay: i * 0.13, bus: S.musicBus });
            S.tone({ type: 'sine', f0: NOTE(n + 12), dur: 0.5, gain: 0.032, delay: i * 0.13 });
          });
          S.gong(0.1, 0.45);
          break;
        case 'fallback':
          break;
        default:
          break;
      }
    }

    gong(delay, strength) {
      const s = strength == null ? 0.75 : strength;
      const d = delay || 0;
      this.tone({ type: 'sine', f0: 174, f1: 108, dur: 1.1, gain: 0.18 * s, delay: d });
      this.tone({ type: 'triangle', f0: 348, f1: 264, dur: 0.8, gain: 0.07 * s, delay: d });
      this.tone({ type: 'sine', f0: 522, f1: 490, dur: 0.65, gain: 0.035 * s, delay: d });
      this.noise({ type: 'bandpass', f0: 850, f1: 320, dur: 0.34, gain: 0.14 * s, delay: d, q: 0.8 });
    }

    /* ----------------------------- 原创配乐 ----------------------------- */

    startMusic() {
      if (!this.ctx || this.timer) return;
      this.nextTime = this.ctx.currentTime + 0.15;
      this.step = 0;
      this.timer = window.setInterval(() => this._schedule(), 45);
    }

    _schedule() {
      const ctx = this.ctx;
      if (!ctx) return;
      if (this.nextTime < ctx.currentTime - 0.5) this.nextTime = ctx.currentTime + 0.08;
      while (this.nextTime < ctx.currentTime + 0.16) {
        this._scheduleStep(this.step, this.nextTime);
        this.nextTime += this.stepDur;
        this.step = (this.step + 1) % 32;
      }
    }

    _koto(midi, time, gain, dark) {
      const ctx = this.ctx;
      const f = NOTE(midi);
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = f;
      const osc2 = ctx.createOscillator();
      osc2.type = 'sine';
      osc2.frequency.value = f * 2.003;
      const g = ctx.createGain();
      const g2 = ctx.createGain();
      const filt = ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.Q.value = 0.8;
      filt.frequency.setValueAtTime(dark ? 1900 : 3300, time);
      filt.frequency.exponentialRampToValueAtTime(dark ? 480 : 720, time + 0.55);
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(gain, time + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, time + (dark ? 0.8 : 0.65));
      g2.gain.setValueAtTime(0.0001, time);
      g2.gain.linearRampToValueAtTime(gain * 0.34, time + 0.006);
      g2.gain.exponentialRampToValueAtTime(0.0001, time + 0.28);
      osc.connect(filt);
      osc2.connect(g2);
      g2.connect(filt);
      filt.connect(g);
      g.connect(this.musicBus);
      g.connect(this.delaySend);
      osc.start(time);
      osc2.start(time);
      osc.stop(time + 0.86);
      osc2.stop(time + 0.32);
    }

    _pad(midi, time, gain, dur) {
      const ctx = this.ctx;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = NOTE(midi);
      osc.detune.value = (Math.random() - 0.5) * 6;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(gain, time + 1.7);
      g.gain.setValueAtTime(gain, time + dur - 2.2);
      g.gain.linearRampToValueAtTime(0.0001, time + dur);
      osc.connect(g);
      g.connect(this.musicBus);
      osc.start(time);
      osc.stop(time + dur + 0.1);
    }

    _drum(time, strength, rim) {
      const ctx = this.ctx;
      if (rim) {
        this.noise({ type: 'bandpass', f0: 2300, f1: 1700, dur: 0.045, gain: 0.055 * strength, q: 3, delay: time - ctx.currentTime, bus: this.musicBus });
        this.tone({ type: 'triangle', f0: 1120, f1: 860, dur: 0.055, gain: 0.032 * strength, delay: time - ctx.currentTime, bus: this.musicBus });
        return;
      }
      const d = Math.max(0, time - ctx.currentTime);
      this.tone({ type: 'sine', f0: 138, f1: 46, dur: 0.34, gain: 0.21 * strength, delay: d, bus: this.musicBus });
      this.noise({ type: 'lowpass', f0: 420, f1: 150, dur: 0.16, gain: 0.095 * strength, delay: d, bus: this.musicBus });
    }

    _scheduleStep(step, time) {
      // D 小调五声音阶：D F G A C —— 月夜、疾风与刀光
      const melody = [
        62, 0, 69, 72, 0, 69, 67, 65,
        62, 0, 65, 67, 69, 0, 72, 69,
        0, 74, 72, 69, 67, 0, 65, 67,
        62, 0, 65, 69, 67, 65, 62, 0
      ];
      const bass = [38, 0, 0, 0, 0, 0, 0, 0, 41, 0, 0, 0, 0, 0, 0, 0, 36, 0, 0, 0, 0, 0, 0, 0, 38, 0, 0, 0, 0, 0, 0, 0];
      const note = melody[step];
      if (note) {
        const accent = step % 8 === 0 ? 0.085 : step % 4 === 2 ? 0.06 : 0.043;
        this._koto(note, time, accent, false);
        if (step % 8 === 6 || step === 17) this._koto(note - 12, time + this.stepDur * 0.5, 0.035, true);
      }
      if (bass[step]) {
        this._koto(bass[step], time, 0.105, true);
        this.tone({ type: 'sine', f0: NOTE(bass[step]), dur: 1.25, gain: 0.065, delay: time - this.ctx.currentTime + 0.01, bus: this.musicBus });
      }
      // 太鼓与竹板
      if (step === 0 || step === 8 || step === 16 || step === 24) this._drum(time, step === 16 ? 0.95 : 0.8, false);
      if (step === 6 || step === 14 || step === 22 || step === 30) this._drum(time, 0.5, false);
      if (step === 4 || step === 12 || step === 20 || step === 28) this._drum(time, 0.5, true);
      if (step === 11 || step === 19 || step === 27) this._drum(time, 0.34, true);
      // 每轮铺底长音与风铃
      if (step === 0) {
        this._pad(38, time, 0.05, this.stepDur * 32 + 0.8);
        this._pad(45, time, 0.032, this.stepDur * 32 + 0.8);
        this._pad(50, time, 0.024, this.stepDur * 32 + 0.8);
      }
      if (step === 12 || step === 28) {
        const bell = step === 12 ? 86 : 89;
        this.tone({ type: 'sine', f0: NOTE(bell), dur: 1.35, gain: 0.022, delay: time - this.ctx.currentTime + 0.04, bus: this.musicBus });
        this.tone({ type: 'sine', f0: NOTE(bell) * 2.01, dur: 0.6, gain: 0.01, delay: time - this.ctx.currentTime + 0.04, bus: this.musicBus });
      }
    }
  }

  window.ShinobiSound = new SoundEngine();
})();
