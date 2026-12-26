/* 忍界对决 · 粒子特效、刀光与忍术飞行道具
 * 所有视觉反馈均为实时矢量绘制，强调高速斩击、风与火的对比。
 */
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  const THEME_SPARKS = {
    soran: ['#72fff4', '#d8fffc', '#ffffff', '#4be2df', '#b6ffb8'],
    hiyan: ['#ffbb4f', '#ffe3a3', '#ffffff', '#ff7a3b', '#ffd064']
  };

  /* ================================================================== */
  /*  粒子与光效管理器                                                   */
  /* ================================================================== */

  class FXManager {
    constructor(game) {
      this.game = game;
      this.particles = [];
      this.slashes = [];
      this.rings = [];
      this.blasts = [];
      this.texts = [];
      this.flashes = [];
      this.marks = [];
    }

    clear() {
      this.particles.length = 0;
      this.slashes.length = 0;
      this.rings.length = 0;
      this.blasts.length = 0;
      this.texts.length = 0;
      this.flashes.length = 0;
      // 保留地面留下的灼痕，让回合之间也有余韵
    }

    add(p) {
      const base = {
        x: 0, y: 0, vx: 0, vy: 0, ax: 0, ay: 0, drag: 0, gravity: 0,
        life: 0.4, age: 0, size: 3, color: '#fff', alpha: 1, rot: 0, vr: 0, kind: 'spark'
      };
      Object.assign(base, p);
      this.particles.push(base);
    }

    addSlash(x, y, opts) {
      this.slashes.push({
        x, y, radius: 120, start: -1.3, end: 0.8, width: 24, color: '#72fff4',
        life: 0.22, age: 0, facing: 1, stretch: 1, heavy: false, ...opts
      });
    }

    addRing(opts) {
      this.rings.push({
        x: 0, y: 0, radius: 30, grow: 90, color: '#80fff5', life: 0.3, age: 0,
        width: 6, ellipse: 1, ...opts
      });
    }

    addFlash(color, alpha, life) {
      this.flashes.push({ color, alpha, life, age: 0 });
    }

    addText(x, y, text, opts) {
      this.texts.push({
        x, y, text, color: '#ffffff', size: 30, life: 0.8, age: 0,
        vy: -72, vx: rand(-22, 22), heavy: false, stroke: '#07111e', ...opts
      });
    }

    addMark(x, y, color, size, life) {
      this.marks.push({ x, y, color, size: size || 110, life: life || 4.5, age: 0 });
    }

    /* --------------------------- 命中反馈 --------------------------- */

    hitSparks(x, y, theme, power, dir) {
      // power: 0 轻击 / 1 重击 / 2 奥义
      const cols = THEME_SPARKS[theme] || THEME_SPARKS.soran;
      const heavy = power >= 1;
      const count = power >= 2 ? 30 : heavy ? 18 : 11;
      const d = dir || 1;
      for (let i = 0; i < count; i++) {
        const a = rand(-1.15, 1.15);
        const sp = rand(170, heavy ? 790 : 520);
        this.add({
          kind: 'spark',
          x: x + rand(-12, 12), y: y + rand(-16, 16),
          vx: Math.cos(a) * sp * d + d * 110, vy: Math.sin(a) * sp - 50,
          gravity: 780, drag: 2.4, life: rand(0.18, heavy ? 0.48 : 0.34),
          size: rand(2.2, heavy ? 5.6 : 4), color: pick(cols), len: rand(0.018, 0.045)
        });
      }
      // 高亮星芒
      for (let i = 0; i < (heavy ? 2 : 1); i++) {
        this.add({
          kind: 'star', x: x + rand(-24, 24), y: y + rand(-22, 22),
          vx: rand(-40, 40), vy: rand(-70, 10), drag: 2,
          life: rand(0.12, heavy ? 0.24 : 0.18), size: rand(13, heavy ? 38 : 25),
          color: i === 0 ? cols[1] : cols[0], rot: rand(0, TAU), vr: rand(-6, 6), alpha: 0.86
        });
      }
      // 重击的墨色冲击碎片
      if (heavy) {
        for (let i = 0; i < 7; i++) {
          const a = rand(-1.4, 1.4);
          const sp = rand(60, 260);
          this.add({
            kind: 'shard', x, y, vx: Math.cos(a) * sp * d, vy: Math.sin(a) * sp - 60,
            gravity: 900, drag: 1.2, life: rand(0.3, 0.56), size: rand(6, 13),
            color: 'rgba(12,20,38,.85)', rot: rand(0, TAU), vr: rand(-12, 12), alpha: 0.85
          });
        }
      }
      this.addRing({ x, y, radius: heavy ? 22 : 14, grow: heavy ? 125 : 72, color: cols[0], life: heavy ? 0.32 : 0.23, width: heavy ? 8 : 4.5 });
      if (power >= 2) {
        this.addRing({ x, y, radius: 30, grow: 300, color: '#ffffff', life: 0.5, width: 13 });
        this.addRing({ x, y, radius: 20, grow: 210, color: cols[1], life: 0.44, width: 16 });
        for (let i = 0; i < 14; i++) {
          const a = rand(-1.35, 1.35);
          this.add({
            kind: 'streak', x, y, vx: Math.cos(a) * rand(420, 1050) * d, vy: Math.sin(a) * rand(420, 900),
            drag: 3.4, life: rand(0.22, 0.42), size: rand(2, 4.5), color: pick(cols), len: rand(0.06, 0.13)
          });
        }
      }
    }

    blockSparks(x, y, dir) {
      const cols = ['#bfe6ff', '#e6f7ff', '#84cfff', '#ffffff'];
      for (let i = 0; i < 12; i++) {
        const a = rand(-1.0, 1.0);
        const sp = rand(160, 470);
        this.add({
          kind: 'spark', x, y, vx: Math.cos(a) * sp * (dir || -1) + (dir || -1) * 90, vy: Math.sin(a) * sp - 45,
          gravity: 430, drag: 2.6, life: rand(0.16, 0.32), size: rand(1.8, 3.6), color: pick(cols), len: rand(0.02, 0.035)
        });
      }
      this.addRing({ x, y, radius: 24, grow: 58, color: '#a8dfff', life: 0.25, width: 5 });
      this.addRing({ x, y, radius: 34, grow: 34, color: '#f3fbff', life: 0.17, width: 2.5 });
    }

    spawnDust(x, y, dir, count, color) {
      for (let i = 0; i < count; i++) {
        this.add({
          kind: 'dust', x: x + rand(-15, 15), y: y - rand(0, 8),
          vx: rand(25, 150) * (i % 2 ? 1 : -1) * (dir ? dir * 0.8 + 0.2 : 1), vy: -rand(15, 90),
          drag: 2.2, life: rand(0.35, 0.68), size: rand(5, 13), grow: rand(16, 34),
          color: color || '#a9b9d1', alpha: rand(0.16, 0.32)
        });
      }
    }

    landingDust(x, y) {
      this.spawnDust(x, y, 0, 8);
      this.addRing({ x, y: y - 3, radius: 12, grow: 62, color: 'rgba(180,201,228,.45)', life: 0.26, width: 3 });
    }

    flameHit(x, y, dir, strength) {
      const cols = ['#ffb347', '#ffe2a0', '#ff7b3a', '#ffffff'];
      const n = Math.round(8 * (strength || 1));
      for (let i = 0; i < n; i++) {
        const a = rand(-1, 1);
        const sp = rand(80, 370) * (strength || 1);
        this.add({
          kind: 'flame', x: x + rand(-18, 18), y: y + rand(-18, 18),
          vx: Math.cos(a) * sp * (dir || 1) + (dir || 1) * 70, vy: Math.sin(a) * sp - 80,
          drag: 2.2, gravity: -90, life: rand(0.22, 0.5), size: rand(12, 30) * (strength || 1), color: pick(cols), alpha: 0.9
        });
      }
    }

    /* --------------------------- 事件派发 --------------------------- */

    handleEvent(ent, ev) {
      const f = ent.facing;
      const wx = ent.x + f * (ev.x || 0);
      const wy = ent.y + (ev.y || 0);
      const evx = ev.x || 0;
      const evy = ev.y || 0;
      if (ev.type === 'slash') {
        this.addSlash(wx, wy, {
          radius: ev.radius, start: ev.start, end: ev.end, width: ev.width, color: ev.color,
          life: ev.life, facing: f, stretch: ev.stretch || 1, heavy: !!ev.heavy
        });
      } else if (ev.type === 'ring') {
        this.addRing({ x: wx, y: wy, radius: ev.radius, grow: ev.radius * 1.65 + 44, color: ev.color, life: ev.life, width: ev.width || 6 });
      } else if (ev.type === 'flash') {
        this.addFlash(ev.color, ev.alpha, ev.life);
      } else if (ev.type === 'streak') {
        for (let i = 0; i < (ev.count || 4); i++) {
          this.add({
            kind: 'streak', x: wx + rand(-14, 14), y: wy + rand(-26, 26),
            vx: f * rand(240, 560), vy: rand(-50, 50), drag: 2.6,
            life: rand(0.16, ev.life || 0.25), size: rand(1.8, 3.8), color: ev.color, len: rand(0.04, 0.085)
          });
        }
      } else if (ev.type === 'burst') {
        this._handleBurst(ent, ev, wx, wy);
      } else if (ev.type === 'fireBlast') {
        this.blasts.push({
          x: ent.x + f * (ev.x || 80), y: ent.y + (ev.y || -120), radius: ev.radius || 70,
          life: ev.life || 0.32, age: 0, color: ev.color || '#ff9f45', heavy: !!ev.heavy, seed: Math.random() * 10
        });
        this.flameHit(ent.x + f * (ev.x || 80), ent.y + (ev.y || -120), f, ev.heavy ? 1.5 : 1);
      } else if (ev.type === 'fistTrail') {
        this.addSlash(wx, wy, {
          radius: ev.radius || 60, start: -0.3, end: 0.86, width: ev.heavy ? 22 : 15, color: ev.color || '#ffae4b',
          life: ev.life || 0.16, facing: f, stretch: 1.15, heavy: !!ev.heavy
        });
        for (let i = 0; i < (ev.heavy ? 10 : 5); i++) {
          this.add({
            kind: 'ember', x: wx + rand(-14, 14), y: wy + rand(-14, 14),
            vx: f * rand(40, 260) + rand(-60, 60), vy: rand(-130, 40),
            drag: 2.0, gravity: -60, life: rand(0.22, 0.46), size: rand(2.4, 6),
            color: pick(['#ffd173', '#ff9a42', '#ffe4a6']), alpha: 0.95
          });
        }
      }
    }

    _handleBurst(ent, ev, wx, wy) {
      const f = ent.facing;
      const col = ev.color || '#7cf7f0';
      const n = ev.count || 10;
      const speed = ev.speed || 240;
      const life = ev.life || 0.35;
      const g = ev.gravity || 0;
      const kind = ev.kind || 'wind';
      if (kind === 'wind') {
        for (let i = 0; i < n; i++) {
          const a = rand(-0.8, 0.8);
          this.add({
            kind: 'wind', x: wx + rand(-18, 18), y: wy + rand(-32, 32),
            vx: f * Math.cos(a) * rand(speed * 0.35, speed) + rand(-40, 40), vy: Math.sin(a) * speed * 0.5 + rand(-50, 50),
            drag: 2.5, life: rand(life * 0.55, life), size: rand(5, 15), color: pick([col, '#d4fffb', '#3bdcd9', '#a6fff6']),
            rot: rand(0, TAU), vr: rand(-3, 3), alpha: rand(0.55, 0.95)
          });
        }
        for (let i = 0; i < Math.ceil(n * 0.42); i++) {
          this.add({
            kind: 'streak', x: wx + rand(-20, 20), y: wy + rand(-35, 35),
            vx: f * rand(speed * 0.6, speed * 1.35), vy: rand(-70, 35), drag: 2.2,
            life: rand(life * 0.5, life * 0.85), size: rand(2, 4), color: '#e6fffd', len: rand(0.04, 0.1)
          });
        }
      } else if (kind === 'dust') {
        this.spawnDust(wx, wy + 3, 0, n, col);
        this.addRing({ x: wx, y: wy, radius: 10, grow: 74, color: col, life: 0.34, width: 3 });
      } else if (kind === 'embers' || kind === 'emberRise' || kind === 'emberMist') {
        for (let i = 0; i < n; i++) {
          const a = rand(0, TAU);
          const sp = rand(speed * 0.25, speed);
          let vx = Math.cos(a) * sp;
          let vy = Math.sin(a) * sp - (kind === 'emberRise' ? 150 : 50);
          let gravity = g || (kind === 'embers' ? -60 : -120);
          let lifeR = rand(life * 0.5, life * 1.15);
          let size = rand(2.2, kind === 'emberMist' ? 8 : 5.5);
          let lifeKind = kind === 'emberMist' ? 'emberMist' : 'ember';
          if (kind === 'embers') {
            vx = f * rand(30, speed) + rand(-70, 70);
            vy = rand(-speed * 0.7, speed * 0.2);
          }
          this.add({
            kind: lifeKind, x: wx + rand(-12, 12), y: wy + rand(-20, 24), vx, vy,
            drag: kind === 'emberMist' ? 1.5 : 1.2, gravity, life: lifeR, size,
            color: pick([col, '#ffe2a0', '#ff8842', '#ffd16d']), alpha: rand(0.6, 0.95),
            rot: rand(0, TAU), vr: rand(-2, 2)
          });
        }
      } else if (kind === 'fireBlastAura') {
        for (let i = 0; i < n; i++) {
          const a = rand(0, TAU);
          const sp = rand(speed * 0.25, speed);
          this.add({
            kind: 'flame', x: wx + rand(-20, 20), y: wy + rand(-26, 26),
            vx: f * Math.cos(a) * sp + f * 110, vy: Math.sin(a) * sp * 0.75 - 50,
            drag: 2.6, gravity: -120, life: rand(life * 0.45, life), size: rand(10, 28),
            color: pick([col, '#ffe2a0', '#ff7e3e', '#ffd16d']), alpha: rand(0.65, 0.95)
          });
        }
      }
    }

    /* --------------------------- 更新与绘制 --------------------------- */

    update(dt) {
      for (const p of this.particles) {
        p.age += dt;
        if (p.drag) {
          const d = Math.exp(-p.drag * dt);
          p.vx *= d;
          p.vy *= d;
        }
        p.vy += (p.gravity - (p.ay || 0)) * dt;
        p.vx += (p.ax || 0) * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += (p.vr || 0) * dt;
      }
      this.particles = this.particles.filter((p) => p.age < p.life);
      for (const s of this.slashes) s.age += dt;
      this.slashes = this.slashes.filter((s) => s.age < s.life);
      for (const r of this.rings) r.age += dt;
      this.rings = this.rings.filter((r) => r.age < r.life);
      for (const b of this.blasts) b.age += dt;
      this.blasts = this.blasts.filter((b) => b.age < b.life);
      for (const t of this.texts) {
        t.age += dt;
        t.y += t.vy * dt;
        t.x += t.vx * dt;
        t.vy *= Math.exp(-1.9 * dt);
      }
      this.texts = this.texts.filter((t) => t.age < t.life);
      for (const f of this.flashes) f.age += dt;
      this.flashes = this.flashes.filter((f) => f.age < f.life);
      for (const m of this.marks) m.age += dt;
      this.marks = this.marks.filter((m) => m.age < m.life);
    }

    drawGround(ctx, time) {
      for (const m of this.marks) {
        const a = 1 - m.age / m.life;
        ctx.save();
        ctx.globalAlpha = Math.min(1, a * 1.3) * 0.6;
        const g = ctx.createRadialGradient(m.x, m.y, 2, m.x, m.y, m.size);
        g.addColorStop(0, m.color);
        g.addColorStop(0.5, m.color);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(m.x, m.y, m.size, m.size * 0.24, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }

    draw(ctx, time) {
      // 地面冲击波
      for (const r of this.rings) {
        const p = r.age / r.life;
        const rad = r.radius + r.grow * (1 - Math.pow(1 - p, 2.2));
        const a = Math.pow(1 - p, 1.15);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = a;
        ctx.strokeStyle = r.color;
        ctx.lineWidth = Math.max(0.6, r.width * (1 - p * 0.65));
        ctx.shadowColor = r.color;
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.ellipse(r.x, r.y, rad, rad * r.ellipse, 0, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
      // 火焰爆裂
      for (const b of this.blasts) this._drawBlast(ctx, b, time);
      // 粒子（先画非叠加元素）
      for (const p of this.particles) {
        const t = p.age / p.life;
        if (p.kind === 'dust' || p.kind === 'shard' || p.kind === 'emberMist' || p.kind === 'flame') this._drawParticle(ctx, p, t, time);
      }
      // 刀光弧
      ctx.save();
      for (const s of this.slashes) this._drawSlash(ctx, s);
      ctx.restore();
      // 发光粒子
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const p of this.particles) {
        const t = p.age / p.life;
        if (!['dust', 'shard', 'emberMist', 'flame'].includes(p.kind)) this._drawParticle(ctx, p, t, time);
      }
      ctx.restore();
      // 伤害数字
      for (const t of this.texts) this._drawText(ctx, t);
    }

    drawScreenFlash(ctx) {
      for (const f of this.flashes) {
        const p = f.age / f.life;
        const a = f.alpha * Math.pow(1 - p, 1.5) * Math.min(1, p * 12 + 0.35);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = a;
        ctx.fillStyle = f.color;
        ctx.fillRect(0, 0, 1440, 810);
        ctx.restore();
      }
    }

    _drawSlash(ctx, s) {
      const p = clamp(s.age / s.life, 0, 1);
      const reveal = clamp(p * 2.5, 0, 1);
      const fade = Math.pow(1 - p, 1.05);
      const alpha = fade * (0.65 + 0.35 * (s.heavy ? 1 : 0.9));
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.scale(s.facing * s.stretch, 1);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha;
      ctx.shadowColor = s.color;
      ctx.shadowBlur = s.heavy ? 30 : 17;
      const N = 30;
      const a0 = s.start;
      const a1 = s.end;
      const crescent = (halfWidth, color, innerMul) => {
        const outer = [];
        const inner = [];
        for (let i = 0; i <= N; i++) {
          const u = i / N;
          const g = u * reveal;
          const a = a0 + (a1 - a0) * g;
          const env = Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0.0001, u))), 0.72);
          const w = halfWidth * env * (0.38 + 0.62 * reveal);
          outer.push([Math.cos(a) * (s.radius + w), Math.sin(a) * (s.radius + w)]);
          inner.push([Math.cos(a) * (s.radius - w * (innerMul || 1)), Math.sin(a) * (s.radius - w * (innerMul || 1))]);
        }
        ctx.beginPath();
        ctx.moveTo(outer[0][0], outer[0][1]);
        for (let i = 1; i <= N; i++) ctx.lineTo(outer[i][0], outer[i][1]);
        for (let i = N; i >= 0; i--) ctx.lineTo(inner[i][0], inner[i][1]);
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.fill();
      };
      // 外层辉光
      ctx.globalAlpha = alpha * 0.55;
      crescent(s.width * 0.82, s.color, 0.65);
      // 主体
      ctx.globalAlpha = alpha;
      crescent(s.width * 0.5, s.color, 1.05);
      // 白热刀芯
      ctx.shadowBlur = 8;
      ctx.globalAlpha = Math.min(1, alpha * 1.15);
      crescent(s.width * 0.19, '#f4ffff', 1.02);
      // 尾端细丝
      ctx.globalAlpha = alpha * 0.7;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i <= N; i++) {
        const u = i / N;
        const a = a0 + (a1 - a0) * u * reveal;
        const r = s.radius + Math.sin(Math.PI * u) * s.width * 0.2;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.stroke();
      ctx.restore();
    }

    _drawBlast(ctx, b, time) {
      const p = clamp(b.age / b.life, 0, 1);
      const ease = 1 - Math.pow(1 - p, 3);
      const r = b.radius * (0.35 + ease * 1.05);
      const alpha = Math.pow(1 - p, 1.4);
      ctx.save();
      ctx.translate(b.x, b.y);
      // 外圈暖光（滤色，低强度）
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = alpha * 0.62;
      const g = ctx.createRadialGradient(0, 0, 1, 0, 0, r * 1.7);
      g.addColorStop(0, 'rgba(255,164,73,.8)');
      g.addColorStop(0.48, 'rgba(232,92,48,.34)');
      g.addColorStop(1, 'rgba(190,50,32,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.7, 0, TAU);
      ctx.fill();
      ctx.restore();
      // 外层火舌：以正常混合的橙红到金色渐变保留轮廓
      const lobes = b.heavy ? 11 : 8;
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < lobes; i++) {
          const a = (i / lobes) * TAU + b.seed + pass * 0.3 + Math.sin(i * 2.1) * 0.12;
          const base = (0.6 + ease * 0.55) * (pass === 0 ? 1 : 0.68);
          const len = r * (0.95 + ((i + pass) % 3) * 0.28) * base;
          ctx.save();
          ctx.rotate(a);
          const fg = ctx.createLinearGradient(r * 0.05, 0, len, 0);
          if (pass === 0) {
            fg.addColorStop(0, 'rgba(255,160,63,.92)');
            fg.addColorStop(0.38, 'rgba(244,103,48,.88)');
            fg.addColorStop(0.78, 'rgba(197,60,39,.62)');
            fg.addColorStop(1, 'rgba(147,37,33,0)');
          } else {
            fg.addColorStop(0, 'rgba(255,224,134,.96)');
            fg.addColorStop(0.46, 'rgba(255,157,68,.9)');
            fg.addColorStop(1, 'rgba(233,92,44,0)');
          }
          ctx.globalAlpha = alpha * (pass === 0 ? 0.95 : 0.88);
          ctx.fillStyle = fg;
          ctx.beginPath();
          const wid = r * (pass === 0 ? 0.24 : 0.15);
          ctx.moveTo(r * 0.06, -wid);
          ctx.quadraticCurveTo(len * 0.56, -wid * 1.5, len, Math.sin(i * 1.7 + time * 3) * r * 0.05);
          ctx.quadraticCurveTo(len * 0.52, wid * 1.25, r * 0.06, wid);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }
      // 中心焰心
      ctx.globalAlpha = alpha * 0.95;
      const cr = r * 0.56;
      const core = ctx.createRadialGradient(0, 0, 1, 0, 0, cr);
      core.addColorStop(0, 'rgba(255,247,211,.98)');
      core.addColorStop(0.34, 'rgba(255,216,118,.95)');
      core.addColorStop(0.72, 'rgba(249,144,60,.72)');
      core.addColorStop(1, 'rgba(224,82,42,0)');
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(0, 0, cr, 0, TAU);
      ctx.fill();
      // 少量飞散火星
      ctx.fillStyle = '#ffe2a0';
      for (let i = 0; i < 6; i++) {
        const a = i * 1.9 + b.seed + time * 0.7;
        const rr = r * (1.05 + (i % 3) * 0.26) * ease;
        ctx.globalAlpha = alpha * (0.55 + (i % 2) * 0.25);
        ctx.beginPath();
        ctx.arc(Math.cos(a) * rr, Math.sin(a) * rr * 0.8 - p * 16, 1.6 + (i % 3) * 0.7, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }

    _drawParticle(ctx, p, t, time) {
      const fade = 1 - t;
      const alpha = p.alpha * fade;
      ctx.save();
      if (p.kind === 'spark') {
        ctx.globalAlpha = Math.pow(fade, 0.7) * p.alpha;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size * (0.35 + fade * 0.65);
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * p.len, p.y - p.vy * p.len);
        ctx.stroke();
      } else if (p.kind === 'streak') {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size * fade;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * p.len, p.y - p.vy * p.len);
        ctx.stroke();
      } else if (p.kind === 'star') {
        const rot = p.rot + p.age * 2;
        const s = p.size * (0.6 + 0.4 * Math.min(1, t * 5)) * (0.7 + fade * 0.5);
        ctx.globalAlpha = Math.pow(fade, 0.8) * p.alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(rot);
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 12;
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * TAU;
          const rr = i % 2 === 0 ? s : s * 0.2;
          if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
          else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
        ctx.closePath();
        ctx.fill();
      } else if (p.kind === 'wind') {
        ctx.globalAlpha = alpha * 0.85;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1, p.size * 0.24 * fade);
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 10;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot + time * 2.4);
        const rr = p.size * (0.8 + t * 1.3);
        ctx.beginPath();
        ctx.arc(0, 0, rr, -0.4, 1.65);
        ctx.stroke();
        ctx.globalAlpha = alpha * 0.5;
        ctx.beginPath();
        ctx.arc(0, 0, rr * 0.65, 1.2, 2.8);
        ctx.stroke();
      } else if (p.kind === 'flame') {
        // 火焰粒子以正常混合绘制，保留橙红层次，不把整片画面叠成白热
        const r = p.size * (0.42 + (1 - t) * 0.72);
        ctx.globalAlpha = Math.min(1, Math.pow(fade, 0.72) * p.alpha);
        const isLightCore = p.color === '#ffe7ae' || p.color === '#fff0bd' || p.color === '#ffeaa0';
        const g = ctx.createRadialGradient(p.x - r * 0.08, p.y - r * 0.1, r * 0.04, p.x, p.y, r);
        if (isLightCore) {
          g.addColorStop(0, 'rgba(255,246,205,.92)');
          g.addColorStop(0.34, 'rgba(255,199,102,.8)');
          g.addColorStop(0.72, 'rgba(255,121,58,.45)');
          g.addColorStop(1, 'rgba(228,75,40,0)');
        } else {
          g.addColorStop(0, 'rgba(255,230,150,.92)');
          g.addColorStop(0.3, p.color);
          g.addColorStop(0.72, 'rgba(236,85,47,.58)');
          g.addColorStop(1, 'rgba(180,48,32,0)');
        }
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, TAU);
        ctx.fill();
      } else if (p.kind === 'ember' || p.kind === 'emberRise') {
        const r = p.size * (0.5 + fade * 0.8);
        ctx.globalAlpha = Math.min(1, Math.pow(fade, 0.65) * p.alpha);
        {
          ctx.fillStyle = p.color;
          ctx.shadowColor = p.color;
          ctx.shadowBlur = 12;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, TAU);
          ctx.fill();
          // 小尾迹
          ctx.globalAlpha *= 0.45;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(1, r * 0.55);
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.04, p.y - p.vy * 0.04);
          ctx.stroke();
        }
      } else if (p.kind === 'dust') {
        ctx.globalAlpha = p.alpha * fade * (1 - t * 0.35);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size + p.grow * t, 0, TAU);
        ctx.fill();
      } else if (p.kind === 'emberMist') {
        const r = p.size * (0.4 + Math.sin(t * Math.PI) * 0.85);
        ctx.globalAlpha = p.alpha * Math.sin(t * Math.PI) * 0.9;
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 13;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot + t * 2);
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.5);
        ctx.quadraticCurveTo(r, -r * 0.2, 0, r);
        ctx.quadraticCurveTo(-r, -r * 0.2, 0, -r * 1.5);
        ctx.fill();
        ctx.restore();
      } else if (p.kind === 'shard') {
        ctx.globalAlpha = alpha * p.alpha;
        ctx.fillStyle = p.color;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.beginPath();
        ctx.moveTo(-p.size, p.size * 0.35);
        ctx.lineTo(-p.size * 0.2, -p.size * 0.7);
        ctx.lineTo(p.size, -p.size * 0.1);
        ctx.lineTo(p.size * 0.3, p.size * 0.55);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    _drawText(ctx, t) {
      const p = clamp(t.age / t.life, 0, 1);
      const inP = Math.min(1, p / 0.12);
      const out = p > 0.62 ? 1 - (p - 0.62) / 0.38 : 1;
      const scale = 1 + (1 - inP) * 0.9 + (t.heavy ? 0.22 : 0.08);
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.scale(scale, scale);
      ctx.globalAlpha = Math.max(0, out) * Math.min(1, p * 16 + 0.15);
      ctx.font = `italic 900 ${t.size}px Bahnschrift, Impact, "Arial Black", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = t.stroke;
      ctx.lineWidth = t.heavy ? 7 : 5;
      ctx.strokeText(t.text, 0, 0);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, 0, 0);
      if (t.heavy) {
        ctx.globalAlpha *= 0.85;
        ctx.fillStyle = '#fff9e6';
        ctx.fillText(t.text, 0, -1.2);
      }
      ctx.restore();
    }
  }

  /* ================================================================== */
  /*  忍术飞行道具                                                       */
  /* ================================================================== */

  class Projectile {
    constructor(game, owner, ev) {
      this.game = game;
      this.owner = owner;
      this.id = owner.id;
      this.kind = ev.kind;
      this.dir = owner.facing;
      this.x = owner.x + owner.facing * ev.spawnX;
      this.y = owner.y + ev.spawnY;
      this.baseY = this.y;
      this.vx = owner.facing * ev.speed;
      this.vy = 0;
      this.age = 0;
      this.life = ev.life;
      this.r = ev.r || 30;
      this.w = ev.w || 100;
      this.h = ev.h || 90;
      this.dead = false;
      this.data = {
        dmg: ev.dmg, kbx: ev.kbx, kby: ev.kby, hitstun: ev.hitstun,
        hitstop: ev.hitstop, heavy: !!ev.heavy, unblockable: !!ev.unblockable,
        noScale: !!ev.noScale, name: ev.kind === 'fireball' ? '火遁·豪火球' : ''
      };
      this.trailTimer = 0;
      this.seed = Math.random() * 10;
    }

    update(dt, opponent) {
      if (this.dead) return;
      this.age += dt;
      this.x += this.vx * dt;
      if (this.kind === 'windDragon') {
        this.y = this.baseY + Math.sin(this.age * 13 + this.seed) * 10;
      } else if (this.kind === 'phoenix') {
        this.y = this.baseY + Math.sin(this.age * 9 + this.seed) * 14 - this.age * 12;
      }
      this._trail(dt);
      // 边界
      if (this.x < -260 || this.x > 1700 || this.age >= this.life) {
        this._expire(opponent);
        return;
      }
      // 命中检测
      if (opponent && opponent.hp > 0 && opponent.invuln <= 0 && !opponent.invisible) {
        const hb = { x1: opponent.x - 27, x2: opponent.x + 27, y1: opponent.y - 190, y2: opponent.y };
        let hit = false;
        if (this.kind === 'fireball') {
          const cx = clamp(this.x, hb.x1, hb.x2);
          const cy = clamp(this.y, hb.y1, hb.y2);
          hit = Math.hypot(this.x - cx, this.y - cy) < this.r * 0.82;
        } else {
          const px1 = this.x - this.w * 0.45;
          const px2 = this.x + this.w * 0.45;
          const py1 = this.y - this.h * 0.5;
          const py2 = this.y + this.h * 0.5;
          hit = hb.x2 > px1 && hb.x1 < px2 && hb.y2 > py1 && hb.y1 < py2;
        }
        if (hit) {
          const res = this.game.applyHit(this.owner, opponent, this.data, {
            sourceX: this.x, sourceY: this.y, dir: this.dir, projectile: true, kind: this.kind
          });
          if (res) {
            this._detonate(opponent);
            this.dead = true;
            return;
          }
        }
      }
    }

    _trail(dt) {
      const fx = this.game.fx;
      this.trailTimer -= dt;
      const f = this.dir;
      if (this.kind === 'fireball') {
        if (Math.random() < 0.9) {
          fx.add({
            kind: 'flame', x: this.x - f * rand(8, 35), y: this.y + rand(-18, 18),
            vx: -f * rand(90, 240) + rand(-35, 35), vy: rand(-100, 30),
            drag: 2.0, gravity: -90, life: rand(0.22, 0.46), size: rand(12, 26),
            color: pick(['#ffb347', '#ffd36e', '#ff7f3a', '#ffe7ae']), alpha: 0.86
          });
        }
        if (Math.random() < 0.4) {
          fx.add({
            kind: 'ember', x: this.x - f * rand(0, 24), y: this.y + rand(-22, 22),
            vx: -f * rand(80, 270) + rand(-30, 30), vy: rand(-140, 50),
            drag: 1.4, gravity: -100, life: rand(0.3, 0.64), size: rand(2, 4.6),
            color: pick(['#ffe3a0', '#ffb35a', '#ff8c42']), alpha: 0.9
          });
        }
      } else if (this.kind === 'windDragon') {
        for (let i = 0; i < 2; i++) {
          fx.add({
            kind: 'wind', x: this.x + f * rand(-150, 40), y: this.y + rand(-110, 110),
            vx: -f * rand(60, 260) + this.vx * 0.08, vy: rand(-100, 100),
            drag: 1.8, life: rand(0.25, 0.48), size: rand(6, 18), rot: rand(0, TAU), vr: rand(-4, 4),
            color: pick(['#7ffaf2', '#c8fffb', '#35d8db', '#e3fffd']), alpha: rand(0.45, 0.85)
          });
        }
        if (Math.random() < 0.6) {
          fx.add({
            kind: 'streak', x: this.x + f * rand(-220, -40), y: this.y + rand(-110, 110),
            vx: f * rand(160, 460), vy: rand(-100, 100), drag: 2.2, life: rand(0.2, 0.42),
            size: rand(1.5, 3.6), color: '#dcfffc', len: rand(0.04, 0.1)
          });
        }
      } else if (this.kind === 'phoenix') {
        for (let i = 0; i < 2; i++) {
          fx.add({
            kind: 'flame', x: this.x - f * rand(30, 190), y: this.y + rand(-115, 115),
            vx: -f * rand(100, 300) + rand(-40, 40), vy: rand(-150, 90),
            drag: 1.8, gravity: -130, life: rand(0.25, 0.55), size: rand(10, 27),
            color: pick(['#ffb347', '#ffd36e', '#ff7f3a', '#ffe7ae']), alpha: 0.88
          });
        }
        if (Math.random() < 0.75) {
          fx.add({
            kind: 'ember', x: this.x - f * rand(10, 190), y: this.y + rand(-110, 110),
            vx: -f * rand(80, 360) + rand(-40, 40), vy: rand(-180, 80),
            drag: 1.3, gravity: -120, life: rand(0.32, 0.7), size: rand(2, 5),
            color: pick(['#ffe3a0', '#ffb35a', '#ff8c42']), alpha: 0.95
          });
        }
      }
    }

    _detonate(target) {
      const fx = this.game.fx;
      const g = this.game;
      if (this.kind === 'fireball') {
        fx.flameHit(this.x, this.y, this.dir, 1.25);
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * TAU + rand(-0.2, 0.2);
          const sp = rand(120, 380);
          fx.add({ kind: 'flame', x: this.x, y: this.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, drag: 2.6, gravity: -60, life: rand(0.25, 0.5), size: rand(12, 30), color: pick(['#ffb347', '#ffd36e', '#ff7f3a']), alpha: 0.9 });
        }
        fx.addRing({ x: this.x, y: this.y, radius: 20, grow: 100, color: '#ffb957', life: 0.32, width: 7 });
        fx.addMark(target.x, 704, '#ff7a35', 78, 3.2);
        g.shake = Math.max(g.shake, 0.55);
      } else if (this.kind === 'windDragon') {
        const tx = target.x;
        const ty = target.y - 118;
        fx.addRing({ x: tx, y: ty, radius: 30, grow: 360, color: '#8dfaf2', life: 0.56, width: 10 });
        fx.addRing({ x: tx, y: ty, radius: 44, grow: 250, color: '#24c4cc', life: 0.48, width: 16 });
        for (let i = 0; i < 30; i++) {
          const a = rand(0, TAU);
          const sp = rand(160, 880);
          fx.add({ kind: i % 3 ? 'wind' : 'streak', x: tx + rand(-85, 85), y: ty + rand(-90, 90), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 70, drag: 2.3, life: rand(0.32, 0.8), size: rand(3, 8), color: pick(['#9dfbf4', '#58f1e9', '#2cd0d3', '#d9fffc']), rot: rand(0, TAU), vr: rand(-7, 7), alpha: 0.85, len: rand(0.04, 0.1) });
        }
        fx.addMark(tx, 704, '#4dece2', 170, 5.5);
        fx.addFlash('#c9fffb', 0.15, 0.16);
        g.shake = Math.max(g.shake, 1.05);
      } else if (this.kind === 'phoenix') {
        const tx = target.x;
        const ty = target.y - 116;
        fx.addRing({ x: tx, y: ty, radius: 30, grow: 380, color: '#ffd783', life: 0.58, width: 11 });
        fx.addRing({ x: tx, y: ty, radius: 46, grow: 270, color: '#ff8745', life: 0.5, width: 17 });
        fx.flameHit(tx, ty, this.dir, 2.0);
        for (let i = 0; i < 34; i++) {
          const a = rand(0, TAU);
          const sp = rand(150, 900);
          fx.add({ kind: 'flame', x: tx + rand(-90, 90), y: ty + rand(-90, 90), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 90, drag: 2.4, gravity: -120, life: rand(0.32, 0.8), size: rand(11, 32), color: pick(['#ffc05c', '#ff9f43', '#ff7235', '#ffe6a0']), alpha: 0.9 });
        }
        fx.addMark(tx, 704, '#ff8a3d', 180, 5.5);
        fx.addFlash('#ffe0a3', 0.16, 0.17);
        g.shake = Math.max(g.shake, 1.1);
      }
    }

    _expire(opponent) {
      this.dead = true;
      if (this.kind === 'fireball' && this.x > -50 && this.x < 1500) {
        this.game.fx.flameHit(this.x, this.y, this.dir, 0.55);
      }
    }

    draw(ctx, time) {
      if (this.dead) return;
      if (this.kind === 'fireball') this._drawFireball(ctx, time);
      else if (this.kind === 'windDragon') this._drawWindDragon(ctx, time);
      else if (this.kind === 'phoenix') this._drawPhoenix(ctx, time);
    }

  }

  /* ------------------------------------------------------------------ */
  /*  正式版忍术视觉：正常混合为主，保留清晰造型与色彩层次                 */
  /* ------------------------------------------------------------------ */

  Projectile.prototype._drawFireball = function (ctx, time) {
    const r = this.r;
    const dir = this.dir;
    ctx.save();
    ctx.translate(this.x, this.y);
    // 柔和的外围热浪
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.72;
    const halo = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 2.35);
    halo.addColorStop(0, 'rgba(255,177,85,.56)');
    halo.addColorStop(0.42, 'rgba(240,115,55,.24)');
    halo.addColorStop(1, 'rgba(210,80,44,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, r * 2.35, 0, TAU);
    ctx.fill();
    ctx.restore();

    ctx.scale(dir, 1);
    // 向身后拖曳的成束火焰
    const tongue = (oy, len, wid, bright) => {
      const g = ctx.createLinearGradient(r * 0.25, 0, -len, 0);
      if (bright) {
        g.addColorStop(0, 'rgba(255,226,128,.96)');
        g.addColorStop(0.4, 'rgba(255,165,72,.9)');
        g.addColorStop(0.78, 'rgba(238,100,46,.6)');
        g.addColorStop(1, 'rgba(180,57,37,0)');
      } else {
        g.addColorStop(0, 'rgba(255,163,69,.9)');
        g.addColorStop(0.42, 'rgba(239,103,49,.8)');
        g.addColorStop(0.8, 'rgba(196,65,40,.5)');
        g.addColorStop(1, 'rgba(140,41,35,0)');
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(r * 0.25, oy - wid);
      ctx.bezierCurveTo(-len * 0.22, oy - wid * 1.35, -len * 0.62, oy - wid * 0.65 + Math.sin(time * 14 + oy) * 6, -len, oy + Math.sin(time * 12 + oy * 0.2) * 4);
      ctx.bezierCurveTo(-len * 0.58, oy + wid * 0.7, -len * 0.2, oy + wid * 1.1, r * 0.25, oy + wid);
      ctx.closePath();
      ctx.fill();
    };
    tongue(r * 0.28, r * (2.05 + Math.sin(time * 15) * 0.12), r * 0.34, false);
    tongue(-r * 0.42, r * 1.62, r * 0.25, false);
    tongue(r * 0.58, r * 1.48, r * 0.23, false);
    tongue(-r * 0.1, r * 2.2, r * 0.22, true);
    tongue(-r * 0.5, r * 1.58, r * 0.15, true);
    tongue(r * 0.54, r * 1.38, r * 0.15, true);
    // 火球主体：深红→橙→金→象牙白
    const body = ctx.createRadialGradient(r * 0.22, -r * 0.25, r * 0.04, 0, 0, r * 1.08);
    body.addColorStop(0, '#fffbe8');
    body.addColorStop(0.24, '#ffe993');
    body.addColorStop(0.5, '#ffb447');
    body.addColorStop(0.78, '#f26c32');
    body.addColorStop(0.94, '#c53d2e');
    body.addColorStop(1, 'rgba(135,33,34,.9)');
    ctx.fillStyle = body;
    ctx.beginPath();
    const wob = 1 + Math.sin(time * 18 + this.seed) * 0.035;
    ctx.arc(0, 0, r * wob, 0, TAU);
    ctx.fill();
    // 火球表面的卷曲焰纹
    ctx.strokeStyle = 'rgba(255,242,179,.78)';
    ctx.lineWidth = 3.1;
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const a = time * 8.5 + i * 2.1 + this.seed;
      ctx.beginPath();
      ctx.arc(0, 0, r * (0.48 + i * 0.15), a, a + 0.92 + i * 0.12);
      ctx.stroke();
    }
    // 升腾的小火舌轮廓
    ctx.fillStyle = 'rgba(255,206,103,.8)';
    for (let i = 0; i < 3; i++) {
      const a = -0.75 + i * 0.7 + Math.sin(time * 9 + i) * 0.15;
      const rr = r * 0.89;
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * rr, Math.sin(a) * rr, r * 0.16, r * 0.27, a + 1.1, 0, TAU);
      ctx.fill();
    }
    const core = ctx.createRadialGradient(r * 0.1, -r * 0.09, 0, r * 0.05, -r * 0.04, r * 0.4);
    core.addColorStop(0, 'rgba(255,255,246,.98)');
    core.addColorStop(0.52, 'rgba(255,244,192,.78)');
    core.addColorStop(1, 'rgba(255,205,110,0)');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(r * 0.05, -r * 0.04, r * 0.44, 0, TAU);
    ctx.fill();
    ctx.restore();
  };

  Projectile.prototype._drawWindDragon = function (ctx, time) {
    const dir = this.dir;
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.scale(dir, 1);

    // 环绕风压的冷色光
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.8;
    const aura = ctx.createRadialGradient(-24, 0, 12, -24, 0, 220);
    aura.addColorStop(0, 'rgba(47,225,223,.3)');
    aura.addColorStop(0.5, 'rgba(20,143,180,.14)');
    aura.addColorStop(1, 'rgba(12,94,151,0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(-24, 0, 220, 0, TAU);
    ctx.fill();
    ctx.restore();

    // 尾部卷起的风刃
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let k = 0; k < 3; k++) {
      const a = time * 5.2 + k * 2.1;
      ctx.save();
      ctx.translate(-164 - k * 22, Math.sin(a) * 26);
      ctx.rotate(a * 0.33 + k * 0.5);
      ctx.strokeStyle = k === 0 ? 'rgba(160,255,247,.82)' : k === 1 ? 'rgba(86,232,229,.7)' : 'rgba(214,255,252,.64)';
      ctx.lineWidth = 9 - k * 2.4;
      ctx.lineCap = 'round';
      ctx.shadowColor = '#3ae7e5';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(0, 0, 30 + k * 16, -0.68 + k * 0.5, 1.86 + k * 0.4);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    // 龙身中心线
    const pts = [];
    const N = 36;
    for (let i = 0; i <= N; i++) {
      const s = i / N;
      const x = -208 + 294 * s;
      const y = Math.sin(s * 9.4 - time * 8.6) * 29 * Math.pow(s, 1.12) + Math.sin(s * 4.2 + 0.5) * 13 * s;
      const w = 4 + Math.sin(Math.pow(s, 0.87) * Math.PI) * 32 * (0.42 + s * 0.62);
      pts.push({ x, y, w, s });
    }

    // 背鳍：风青色半透明鳍片，带深色描边
    ctx.save();
    for (let i = 5; i < N - 2; i += 4) {
      const p = pts[i];
      const finH = 16 + p.w * 0.84;
      const finG = ctx.createLinearGradient(p.x, p.y - p.w * 0.4, p.x - 34, p.y - p.w * 0.45 - finH);
      finG.addColorStop(0, '#28c7d2');
      finG.addColorStop(0.55, '#84fbf3');
      finG.addColorStop(1, '#e1fffc');
      ctx.fillStyle = finG;
      ctx.strokeStyle = '#073d5e';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(p.x + 12, p.y - p.w * 0.34);
      ctx.quadraticCurveTo(p.x - 4, p.y - p.w * 0.5 - finH * 0.52, p.x - 38, p.y - p.w * 0.48 - finH);
      ctx.quadraticCurveTo(p.x - 22, p.y - p.w * 0.5 - finH * 0.3, p.x - 15, p.y - p.w * 0.34);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    // 龙身分层：墨蓝描边、深青底色、亮青中层、白青高光
    const strokeBody = (widthMul, color, offsetFactor, alpha) => {
      ctx.save();
      ctx.globalAlpha = alpha == null ? 1 : alpha;
      ctx.strokeStyle = color;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 0; i < N; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const w = ((a.w + b.w) * 0.5) * widthMul;
        const off = offsetFactor || 0;
        ctx.lineWidth = Math.max(1.4, w);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y - a.w * off);
        ctx.lineTo(b.x, b.y - b.w * off);
        ctx.stroke();
      }
      ctx.restore();
    };
    strokeBody(1.34, '#052b47', 0);
    strokeBody(1.03, '#0f8ca8', 0);
    strokeBody(0.78, '#22bfcb', 0.02);
    strokeBody(0.5, '#50ebe4', 0.055);
    strokeBody(0.23, '#d8fffc', 0.105, 0.96);

    // 鳞片与水波光点
    ctx.save();
    for (let i = 4; i < N - 2; i += 2) {
      const p = pts[i];
      ctx.strokeStyle = 'rgba(4,70,101,.6)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(p.x, p.y + p.w * 0.04, p.w * 0.31, 0.18, 2.1);
      ctx.stroke();
      if (i % 4 === 0) {
        ctx.strokeStyle = 'rgba(197,255,251,.68)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(p.x + 2.5, p.y + p.w * 0.02, p.w * 0.22, 0.34, 1.86);
        ctx.stroke();
      }
    }
    // 腹侧暗部，增加圆柱体积感
    ctx.globalAlpha = 0.26;
    strokeBody(0.34, '#063b5d', -0.22, 0.7);
    ctx.restore();

    // 前爪（风青色利爪）
    ctx.save();
    const paw = pts[28];
    ctx.translate(paw.x + 2, paw.y + paw.w * 0.42);
    ctx.strokeStyle = '#073b5b';
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(14, 18, 8, 32);
    ctx.stroke();
    ctx.strokeStyle = '#4ce2dd';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(14, 18, 8, 32);
    ctx.stroke();
    ctx.lineCap = 'round';
    for (let k = 0; k < 3; k++) {
      const sx = 8 + (k - 1) * 3;
      const sy = 30;
      const ex = sx + (k - 1) * 13 + 2;
      const ey = sy + 17 + (k === 1 ? 5 : 0);
      ctx.strokeStyle = '#062f4a';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(sx + (k - 1) * 8, sy + 9, ex, ey);
      ctx.stroke();
      ctx.strokeStyle = '#d8fffc';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(sx + (k - 1) * 8, sy + 9, ex, ey);
      ctx.stroke();
    }
    ctx.restore();

    // 龙头
    const hx = pts[N].x;
    const hy = pts[N].y;
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(Math.sin(time * 8.6 - 0.6) * 0.075);
    // 龙角（位于头后）
    for (const k of [-1, 1]) {
      ctx.save();
      ctx.scale(1, k);
      ctx.beginPath();
      ctx.moveTo(-10, -31);
      ctx.quadraticCurveTo(-28, -66, -68, -76);
      ctx.quadraticCurveTo(-52, -56, -38, -45);
      ctx.quadraticCurveTo(-46, -52, -51, -59);
      ctx.quadraticCurveTo(-37, -44, -24, -29);
      ctx.closePath();
      const hg = ctx.createLinearGradient(-60, -70, -12, -30);
      hg.addColorStop(0, '#e3fffc');
      hg.addColorStop(0.6, '#8df7f1');
      hg.addColorStop(1, '#2acbd2');
      ctx.fillStyle = hg;
      ctx.fill();
      ctx.strokeStyle = '#073b5b';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
    }
    // 龙须（头后/头前）
    const whisker = (x0, y0, c1x, c1y, c2x, c2y, x1, y1) => {
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#062f4a';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.bezierCurveTo(c1x, c1y, c2x, c2y, x1, y1);
      ctx.stroke();
      ctx.strokeStyle = '#d8fffc';
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.bezierCurveTo(c1x, c1y, c2x, c2y, x1, y1);
      ctx.stroke();
    };
    whisker(72, -15, 106, -44, 148, -34, 170, -58);
    whisker(57, 17, 90, 50, 132, 42, 157, 61);
    // 头部主体
    const headPath = () => {
      ctx.beginPath();
      ctx.moveTo(-42, -22);
      ctx.quadraticCurveTo(-28, -50, 8, -45);
      ctx.quadraticCurveTo(35, -43, 58, -31);
      ctx.quadraticCurveTo(86, -26, 116, -18);
      ctx.quadraticCurveTo(92, -6, 62, -5);
      ctx.lineTo(22, 4);
      ctx.lineTo(51, 11);
      ctx.quadraticCurveTo(88, 12, 114, 25);
      ctx.quadraticCurveTo(76, 40, 36, 36);
      ctx.quadraticCurveTo(-4, 38, -38, 18);
      ctx.closePath();
    };
    const hg = ctx.createLinearGradient(-40, -20, 108, 20);
    hg.addColorStop(0, '#0f8da8');
    hg.addColorStop(0.38, '#20bfca');
    hg.addColorStop(0.72, '#70f3eb');
    hg.addColorStop(1, '#d7fffb');
    ctx.save();
    ctx.shadowColor = 'rgba(72,245,237,.55)';
    ctx.shadowBlur = 12;
    headPath();
    ctx.fillStyle = hg;
    ctx.fill();
    ctx.restore();
    headPath();
    ctx.strokeStyle = '#062f4a';
    ctx.lineWidth = 3.6;
    ctx.stroke();
    // 头顶月光甲片
    ctx.beginPath();
    ctx.moveTo(-22, -36);
    ctx.quadraticCurveTo(0, -30, 28, -36);
    ctx.quadraticCurveTo(48, -34, 66, -25);
    ctx.strokeStyle = 'rgba(220,255,252,.82)';
    ctx.lineWidth = 3.2;
    ctx.stroke();
    // 口腔
    ctx.beginPath();
    ctx.moveTo(12, -2);
    ctx.quadraticCurveTo(52, -10, 102, -9);
    ctx.quadraticCurveTo(72, 8, 22, 9);
    ctx.closePath();
    ctx.fillStyle = '#063653';
    ctx.fill();
    ctx.strokeStyle = '#06243c';
    ctx.lineWidth = 2;
    ctx.stroke();
    // 利齿
    ctx.fillStyle = '#f3fffd';
    ctx.strokeStyle = '#0b5370';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 4; i++) {
      const tx = 30 + i * 19;
      ctx.beginPath();
      ctx.moveTo(tx, -7 + i * 1.1);
      ctx.lineTo(tx + 10, -7.5 + i * 1.1);
      ctx.lineTo(tx + 4.5, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    // 下颚牙
    for (let i = 0; i < 3; i++) {
      const tx = 50 + i * 16;
      ctx.beginPath();
      ctx.moveTo(tx, 10);
      ctx.lineTo(tx + 7, 10);
      ctx.lineTo(tx + 4.4, 1.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    // 鼻息
    ctx.fillStyle = '#0b4c6d';
    ctx.beginPath();
    ctx.ellipse(105, -16, 3.5, 2.1, -0.25, 0, TAU);
    ctx.fill();
    // 眼睛（凌厉的亮白竖瞳）
    ctx.save();
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#f8ffff';
    ctx.beginPath();
    ctx.moveTo(12, -25);
    ctx.quadraticCurveTo(29, -38, 49, -26);
    ctx.quadraticCurveTo(33, -19, 17, -22);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#083a54';
    ctx.beginPath();
    ctx.ellipse(33, -27, 3.4, 7.4, 0.32, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#c8fffc';
    ctx.beginPath();
    ctx.arc(31, -30, 1.6, 0, TAU);
    ctx.fill();
    // 眉骨
    ctx.strokeStyle = '#07334e';
    ctx.lineWidth = 4.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(6, -36);
    ctx.quadraticCurveTo(30, -45, 56, -31);
    ctx.stroke();
    ctx.strokeStyle = '#affff8';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(12, -39);
    ctx.quadraticCurveTo(31, -45, 50, -35);
    ctx.stroke();
    ctx.restore();
    ctx.restore();
  };

  Projectile.prototype._drawPhoenix = function (ctx, time) {
    const dir = this.dir;
    const flap = Math.sin(time * 15 + this.seed) * 0.16;
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.scale(dir, 1);

    // 边缘暖光（滤色低强度）
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.82;
    const aura = ctx.createRadialGradient(-10, 0, 12, -10, 0, 220);
    aura.addColorStop(0, 'rgba(255,168,76,.34)');
    aura.addColorStop(0.5, 'rgba(255,106,54,.14)');
    aura.addColorStop(1, 'rgba(214,64,45,0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(-10, 0, 220, 0, TAU);
    ctx.fill();
    ctx.restore();

    // 尾羽：五条渐变流火翎羽
    const tails = [
      { dy: -42, len: 236, bend: -36, width: 15, c0: '#ffe7a0', c1: '#ffa148', c2: '#e54b3d' },
      { dy: -18, len: 272, bend: -20, width: 21, c0: '#fff0b1', c1: '#ffb44f', c2: '#f15a3f' },
      { dy: 6, len: 288, bend: -2, width: 23, c0: '#ffe28a', c1: '#ff9a44', c2: '#ea4d3e' },
      { dy: 28, len: 238, bend: 20, width: 18, c0: '#ffd87e', c1: '#ff8f43', c2: '#d93c3c' },
      { dy: 48, len: 190, bend: 38, width: 13, c0: '#ffd47b', c1: '#fa8540', c2: '#bd303b' }
    ];
    ctx.save();
    ctx.lineCap = 'round';
    for (const t of tails) {
      const wob = Math.sin(time * 15 + t.dy * 0.13 + this.seed) * 11;
      const x0 = -22;
      const y0 = t.dy * 0.42;
      const x3 = -t.len;
      const y3 = t.dy + t.bend * 1.8 + wob;
      const grad = ctx.createLinearGradient(x0, y0, x3, y3);
      grad.addColorStop(0, t.c0);
      grad.addColorStop(0.32, t.c1);
      grad.addColorStop(0.78, t.c2);
      grad.addColorStop(1, 'rgba(143,34,49,.18)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = t.width;
      ctx.shadowColor = 'rgba(255,132,61,.55)';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.bezierCurveTo(-t.len * 0.36, t.dy - 8 + wob, -t.len * 0.72, t.dy + t.bend + wob, x3, y3);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,244,196,.68)';
      ctx.lineWidth = t.width * 0.27;
      ctx.beginPath();
      ctx.moveTo(x0 - 8, y0);
      ctx.bezierCurveTo(-t.len * 0.36, t.dy - 8 + wob, -t.len * 0.72, t.dy + t.bend + wob, x3 * 0.9, y3 * 0.9);
      ctx.stroke();
      // 翎眼金斑
      const ex = -t.len * 0.72;
      const ey = t.dy + t.bend * 0.9 + wob;
      ctx.fillStyle = 'rgba(255,233,156,.88)';
      ctx.beginPath();
      ctx.ellipse(ex, ey, 5.2, 3.2, -0.2, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#d84a35';
      ctx.beginPath();
      ctx.ellipse(ex, ey, 2.2, 1.4, -0.2, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    // 双翼
    const drawWing = (side, lift) => {
      ctx.save();
      ctx.scale(1, side);
      ctx.rotate(lift);
      const g = ctx.createLinearGradient(0, 0, -64, 174);
      g.addColorStop(0, '#fff4c2');
      g.addColorStop(0.18, '#ffd76b');
      g.addColorStop(0.42, '#ffae4d');
      g.addColorStop(0.68, '#ff7d40');
      g.addColorStop(0.9, '#e4493e');
      g.addColorStop(1, '#98263f');
      ctx.fillStyle = g;
      ctx.strokeStyle = '#7e2425';
      ctx.lineWidth = 2.6;
      ctx.lineJoin = 'round';
      ctx.shadowColor = 'rgba(255,128,58,.55)';
      ctx.shadowBlur = 12;
      // 主翼外形
      ctx.beginPath();
      ctx.moveTo(-8, 4);
      ctx.bezierCurveTo(-20, 56, -46, 118, -100, 170);
      ctx.bezierCurveTo(-46, 155, -20, 147, 6, 130);
      ctx.bezierCurveTo(8, 144, 12, 158, 18, 171);
      ctx.bezierCurveTo(24, 128, 38, 80, 52, 36);
      ctx.bezierCurveTo(38, 60, 24, 77, 18, 78);
      ctx.bezierCurveTo(28, 48, 33, 24, 41, 4);
      ctx.bezierCurveTo(25, 23, 12, 30, 0, 27);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.stroke();
      // 主翼骨与分羽亮线
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(255,247,195,.9)';
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.moveTo(2, 10);
      ctx.quadraticCurveTo(-15, 72, -79, 146);
      ctx.moveTo(12, 12);
      ctx.quadraticCurveTo(22, 72, 13, 149);
      ctx.moveTo(25, 10);
      ctx.quadraticCurveTo(31, 48, 31, 92);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(132,35,31,.35)';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(-6, 32);
      ctx.quadraticCurveTo(-17, 86, -66, 142);
      ctx.moveTo(24, 37);
      ctx.quadraticCurveTo(23, 81, 14, 123);
      ctx.stroke();
      // 次级飞羽：层层叠叠的暖色羽片
      const feathers = [
        { a: [-5, 43], c: [-23, 75], b: [-55, 103], w: 1 },
        { a: [-14, 58], c: [-33, 90], b: [-76, 121], w: 1 },
        { a: [-22, 75], c: [-44, 105], b: [-92, 139], w: 0.9 },
        { a: [-30, 93], c: [-50, 123], b: [-96, 156], w: 0.7 }
      ];
      for (let i = 0; i < feathers.length; i++) {
        const f = feathers[i];
        const fg = ctx.createLinearGradient(f.a[0], f.a[1], f.b[0], f.b[1]);
        fg.addColorStop(0, 'rgba(255,239,172,.92)');
        fg.addColorStop(0.46, 'rgba(255,176,82,.9)');
        fg.addColorStop(1, 'rgba(224,82,55,.8)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.moveTo(f.a[0], f.a[1]);
        ctx.quadraticCurveTo(f.c[0] - 9, f.c[1] + 8, f.b[0], f.b[1]);
        ctx.quadraticCurveTo(f.c[0] + 15, f.c[1] - 6, f.a[0] + 13, f.a[1] + 5);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(128,36,32,.4)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
      ctx.restore();
    };
    drawWing(-1, flap);
    drawWing(1, -flap + 0.08);

    // 身躯
    ctx.save();
    ctx.shadowColor = 'rgba(255,139,66,.5)';
    ctx.shadowBlur = 12;
    const bg = ctx.createLinearGradient(-74, 0, 116, 0);
    bg.addColorStop(0, '#e25238');
    bg.addColorStop(0.24, '#ff8f43');
    bg.addColorStop(0.55, '#ffd365');
    bg.addColorStop(0.82, '#fff0a8');
    bg.addColorStop(1, '#fff9df');
    ctx.fillStyle = bg;
    ctx.strokeStyle = '#8a2a24';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-78, 2);
    ctx.bezierCurveTo(-44, -32, 4, -37, 36, -24);
    ctx.bezierCurveTo(64, -35, 90, -34, 108, -23);
    ctx.lineTo(133, -9);
    ctx.lineTo(104, -3);
    ctx.bezierCurveTo(84, 7, 63, 16, 40, 19);
    ctx.bezierCurveTo(7, 36, -38, 30, -78, 2);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.stroke();
    // 羽毛层次弧线
    ctx.strokeStyle = 'rgba(194,83,42,.5)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-44, 4);
    ctx.quadraticCurveTo(-16, 22, 24, 14);
    ctx.moveTo(-28, -6);
    ctx.quadraticCurveTo(-4, 8, 22, 4);
    ctx.stroke();
    // 头冠火焰
    const crests = [
      { pts: [[70, -29], [71, -61], [59, -46], [46, -59], [52, -29]], c0: '#fff0a8', c1: '#ffab45' },
      { pts: [[82, -30], [99, -62], [90, -39], [103, -45], [93, -28]], c0: '#ffe38a', c1: '#ff913e' },
      { pts: [[57, -27], [43, -53], [37, -35], [24, -46], [34, -22]], c0: '#ffe995', c1: '#ff9a42' }
    ];
    for (const c of crests) {
      const cg = ctx.createLinearGradient(50, -24, 80, -60);
      cg.addColorStop(0, c.c1);
      cg.addColorStop(1, c.c0);
      ctx.fillStyle = cg;
      ctx.strokeStyle = '#973725';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(c.pts[0][0], c.pts[0][1]);
      for (let i = 1; i < c.pts.length; i++) ctx.lineTo(c.pts[i][0], c.pts[i][1]);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    // 鸟喙
    const beak = ctx.createLinearGradient(100, -20, 145, -5);
    beak.addColorStop(0, '#ffbd45');
    beak.addColorStop(1, '#fff0a0');
    ctx.fillStyle = beak;
    ctx.strokeStyle = '#8c3321';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(104, -22);
    ctx.lineTo(146, -8);
    ctx.lineTo(107, -3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(105, -9);
    ctx.lineTo(130, -7);
    ctx.lineTo(107, 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 眼睛
    ctx.fillStyle = '#fffbe2';
    ctx.beginPath();
    ctx.ellipse(88, -21, 5.6, 3.3, 0.12, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#6c261e';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#a23224';
    ctx.beginPath();
    ctx.ellipse(89.5, -21, 2, 2.8, 0.12, 0, TAU);
    ctx.fill();
    // 胸口光核
    const core = ctx.createRadialGradient(28, -3, 1, 28, -3, 28);
    core.addColorStop(0, 'rgba(255,255,241,.96)');
    core.addColorStop(0.44, 'rgba(255,239,164,.66)');
    core.addColorStop(1, 'rgba(255,192,92,0)');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(28, -3, 28, 0, TAU);
    ctx.fill();
    ctx.restore();
    ctx.restore();
  };

  window.ShinobiFX = FXManager;
  window.ShinobiProjectile = Projectile;
})();
