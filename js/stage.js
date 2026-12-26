/* 忍界对决 · 月下天守场景
 * 全部场景均由 Canvas 2D 代码绘制：满月、群山、天守阁、鸟居、石灯与飘叶。
 */
(function () {
  'use strict';

  const W = 1440;
  const H = 810;
  const FLOOR = 704;
  const TAU = Math.PI * 2;

  function mulberry32(a) {
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function fillPath(ctx, pts, fill) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }

  function strokePolyline(ctx, pts, color, lw) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.strokeStyle = color;
    ctx.lineWidth = lw || 1;
    ctx.stroke();
  }

  class Stage {
    constructor() {
      const rand = mulberry32(20261226);
      this.rand = rand;
      this.width = W;
      this.height = H;
      this.floorY = FLOOR;
      this.moon = { x: 720, y: 276, r: 172 };
      this.stars = [];
      for (let i = 0; i < 104; i++) {
        this.stars.push({
          x: rand() * W,
          y: 16 + rand() * 420,
          r: 0.55 + rand() * 1.35,
          a: 0.25 + rand() * 0.65,
          phase: rand() * TAU,
          speed: 0.5 + rand() * 1.8
        });
      }
      this.clouds = [];
      for (let i = 0; i < 6; i++) {
        this.clouds.push({
          x: rand() * (W + 420) - 180,
          y: 190 + rand() * 260,
          w: 180 + rand() * 280,
          h: 20 + rand() * 30,
          speed: 3 + rand() * 8,
          alpha: 0.07 + rand() * 0.12,
          phase: rand() * TAU
        });
      }
      const cols = ['#ff9fb4', '#ffc2b4', '#ffd8c8', '#e8758e', '#ffb58c', '#f6a4a9'];
      this.petals = [];
      for (let i = 0; i < 32; i++) {
        const near = i > 21;
        this.petals.push({
          x: rand() * W,
          y: rand() * H,
          size: near ? 7 + rand() * 6 : 3.6 + rand() * 4.8,
          vx: -28 - rand() * 56,
          vy: 28 + rand() * 52,
          rot: rand() * TAU,
          vr: (rand() - 0.5) * 3.4,
          sway: 16 + rand() * 40,
          phase: rand() * TAU,
          depth: near ? 1 : 0.45,
          color: cols[Math.floor(rand() * cols.length)],
          type: rand() < 0.72 ? 'petal' : 'leaf',
          near
        });
      }
      this.embers = [];
      for (let i = 0; i < 20; i++) {
        this.embers.push({
          x: rand() * W,
          y: rand() * H,
          r: 0.8 + rand() * 2.2,
          vy: -(10 + rand() * 26),
          drift: 8 + rand() * 22,
          phase: rand() * TAU,
          speed: 0.6 + rand() * 1.8,
          alpha: 0.3 + rand() * 0.55
        });
      }
      this.floorCracks = [];
      for (let i = 0; i < 10; i++) {
        const x = 20 + rand() * 1400;
        const y = 711 + rand() * 82;
        const pts = [[x, y]];
        let cx = x;
        let cy = y;
        const n = 2 + Math.floor(rand() * 3);
        for (let j = 0; j < n; j++) {
          cx += (rand() - 0.3) * 26;
          cy += (rand() - 0.35) * 7;
          pts.push([cx, cy]);
        }
        this.floorCracks.push(pts);
      }
      // 远山轮廓（从远到近）
      this.ridges = [
        {
          color: '#202650', rim: 'rgba(149,136,192,.22)', pts: [
            [-140, 520], [-40, 468], [60, 478], [172, 414], [242, 452], [338, 404], [404, 442],
            [512, 430], [596, 468], [686, 448], [774, 475], [866, 440], [958, 462], [1042, 408],
            [1124, 444], [1210, 402], [1292, 442], [1376, 425], [1480, 468], [1580, 446]
          ]
        },
        {
          color: '#171d43', rim: 'rgba(118,124,188,.16)', pts: [
            [-140, 564], [-24, 500], [78, 532], [168, 494], [264, 548], [366, 520], [480, 564],
            [560, 524], [636, 566], [724, 552], [826, 588], [910, 536], [990, 566], [1096, 506],
            [1172, 538], [1262, 494], [1362, 544], [1462, 514], [1580, 556]
          ]
        },
        {
          color: '#0f1531', rim: 'rgba(90,105,164,.11)', pts: [
            [-140, 616], [-30, 574], [72, 598], [184, 562], [284, 608], [392, 590], [504, 606],
            [602, 574], [690, 604], [800, 614], [912, 584], [1024, 604], [1128, 568], [1232, 612],
            [1322, 580], [1422, 604], [1580, 576]
          ]
        }
      ];
      // 预生成萤火与灯火反光配色
      this._seedData();
    }

    _seedData() {
      // 地面石砖：每一排使用不同砖宽，制造透视层次
      this.rows = [
        { y: 704, h: 25, tile: 112, off: 20, shade: 'rgba(81,94,136,.17)' },
        { y: 729, h: 31, tile: 148, off: 62, shade: 'rgba(68,80,122,.18)' },
        { y: 760, h: 33, tile: 190, off: 12, shade: 'rgba(52,64,104,.2)' },
        { y: 793, h: 34, tile: 240, off: 96, shade: 'rgba(38,49,86,.24)' }
      ];
    }

    update(dt, wind) {
      const time = performance.now() / 1000;
      for (const c of this.clouds) {
        c.x += c.speed * dt * (wind ? 1.6 : 1);
        if (c.x > W + 320) c.x = -360;
      }
      for (const p of this.petals) {
        const gust = wind ? wind : 0;
        p.x += (p.vx * (1 + gust * 1.2) + Math.sin(time * 1.3 + p.phase) * p.sway) * dt;
        p.y += (p.vy * (1 + gust * 0.3) + Math.cos(time * 0.9 + p.phase) * 12) * dt;
        p.rot += (p.vr + gust * 1.8) * dt;
        if (p.x < -40) p.x = W + 30;
        if (p.y > H + 30) {
          p.y = -30;
          p.x = Math.random() * W;
        }
        if (p.x > W + 50) p.x = -30;
      }
      for (const e of this.embers) {
        e.y += e.vy * dt;
        e.x += Math.sin(time * 0.8 + e.phase) * e.drift * dt;
        if (e.y < -20) {
          e.y = H + 20;
          e.x = Math.random() * W;
        }
      }
    }

    drawBack(ctx, time, camX) {
      // 天空
      const sky = ctx.createLinearGradient(0, 0, 0, 704);
      sky.addColorStop(0, '#050817');
      sky.addColorStop(0.27, '#0d1230');
      sky.addColorStop(0.52, '#1c2047');
      sky.addColorStop(0.73, '#342f56');
      sky.addColorStop(0.9, '#563a5a');
      sky.addColorStop(1, '#302b4e');
      ctx.fillStyle = sky;
      ctx.fillRect(-80, -10, W + 160, 830);
      // 星尘与天幕氛围
      const sx = camX * 0.88;
      ctx.save();
      ctx.translate(sx, 0);
      for (const s of this.stars) {
        const tw = 0.58 + Math.sin(time * s.speed + s.phase) * 0.42;
        ctx.globalAlpha = s.a * tw;
        ctx.fillStyle = s.r > 1.3 ? '#eef2ff' : '#b7c7f1';
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, TAU);
        ctx.fill();
        if (s.r > 1.55) {
          ctx.strokeStyle = 'rgba(216,230,255,.55)';
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(s.x - 4.5, s.y);
          ctx.lineTo(s.x + 4.5, s.y);
          ctx.moveTo(s.x, s.y - 4.5);
          ctx.lineTo(s.x, s.y + 4.5);
          ctx.stroke();
        }
      }
      ctx.restore();
      ctx.globalAlpha = 1;
      // 远空极光般的夜雾
      ctx.save();
      const aura = ctx.createRadialGradient(720, 290, 20, 720, 310, 690);
      aura.addColorStop(0, 'rgba(189,173,247,.20)');
      aura.addColorStop(0.38, 'rgba(111,108,207,.11)');
      aura.addColorStop(0.72, 'rgba(91,66,143,.045)');
      aura.addColorStop(1, 'rgba(25,20,69,0)');
      ctx.fillStyle = aura;
      ctx.fillRect(-80, 0, W + 160, 620);
      ctx.restore();
      // 满月
      ctx.save();
      ctx.translate(camX * 0.9, 0);
      const m = this.moon;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const halo = ctx.createRadialGradient(m.x, m.y, m.r * 0.7, m.x, m.y, m.r * 3.1);
      halo.addColorStop(0, 'rgba(255,225,173,.28)');
      halo.addColorStop(0.34, 'rgba(243,183,151,.12)');
      halo.addColorStop(0.68, 'rgba(161,132,202,.055)');
      halo.addColorStop(1, 'rgba(100,90,180,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r * 3.1, 0, TAU);
      ctx.fill();
      ctx.restore();
      // 月盘
      ctx.save();
      const mg = ctx.createRadialGradient(m.x - 52, m.y - 64, 18, m.x, m.y, m.r);
      mg.addColorStop(0, '#fffbea');
      mg.addColorStop(0.36, '#fff1cc');
      mg.addColorStop(0.72, '#ffdba3');
      mg.addColorStop(1, '#eeb782');
      ctx.shadowColor = 'rgba(255,209,148,.5)';
      ctx.shadowBlur = 30;
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, TAU);
      ctx.fill();
      ctx.shadowBlur = 0;
      // 月海纹理
      ctx.save();
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r - 1, 0, TAU);
      ctx.clip();
      const patches = [
        [-74, -56, 46, 34, 0.12], [-24, -92, 30, 22, 0.085], [50, -72, 46, 28, 0.1],
        [92, -10, 38, 48, 0.1], [-98, 24, 38, 46, 0.095], [-33, 4, 56, 38, 0.085],
        [32, 36, 52, 34, 0.11], [-50, 86, 45, 24, 0.075], [80, 92, 36, 22, 0.075],
        [-12, 122, 28, 16, 0.065], [118, -102, 24, 16, 0.05]
      ];
      for (const p of patches) {
        const rg = ctx.createRadialGradient(m.x + p[0], m.y + p[1], 2, m.x + p[0], m.y + p[1], p[2]);
        rg.addColorStop(0, `rgba(177,126,112,${p[4]})`);
        rg.addColorStop(0.72, `rgba(193,138,119,${p[4] * 0.65})`);
        rg.addColorStop(1, 'rgba(198,145,120,0)');
        ctx.fillStyle = rg;
        ctx.save();
        ctx.translate(m.x + p[0], m.y + p[1]);
        ctx.scale(1, p[3] / p[2]);
        ctx.beginPath();
        ctx.arc(0, 0, p[2], 0, TAU);
        ctx.fill();
        ctx.restore();
      }
      // 月缘暗部
      const limb = ctx.createRadialGradient(m.x - 30, m.y - 40, m.r * 0.5, m.x, m.y, m.r);
      limb.addColorStop(0, 'rgba(103,67,116,0)');
      limb.addColorStop(0.82, 'rgba(109,66,109,.05)');
      limb.addColorStop(1, 'rgba(87,51,101,.28)');
      ctx.fillStyle = limb;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, TAU);
      ctx.fill();
      ctx.restore();
      ctx.restore();
      ctx.restore();

      // 流云
      ctx.save();
      ctx.translate(camX * 0.86, 0);
      for (const c of this.clouds) this._drawCloud(ctx, c.x, c.y, c.w, c.h, c.alpha, time, c.phase);
      ctx.restore();

      // 群山
      for (let i = 0; i < this.ridges.length; i++) {
        const rd = this.ridges[i];
        const factor = 0.93 - i * 0.045;
        ctx.save();
        ctx.translate(camX * (1 - factor), 0);
        const g = ctx.createLinearGradient(0, 390, 0, 704);
        g.addColorStop(0, rd.color);
        g.addColorStop(0.64, rd.color);
        g.addColorStop(1, i === 2 ? '#11152c' : '#1b2040');
        fillPath(ctx, rd.pts.concat([[1580, 730], [-140, 730]]), g);
        // 月光沿山脊勾边
        ctx.save();
        ctx.globalAlpha = 0.8;
        strokePolyline(ctx, rd.pts, rd.rim, 1.5);
        ctx.restore();
        // 山体折线暗纹
        ctx.save();
        ctx.globalAlpha = 0.16;
        for (let j = 2; j < rd.pts.length - 1; j += 3) {
          const p = rd.pts[j];
          ctx.beginPath();
          ctx.moveTo(p[0], p[1] + 3);
          ctx.lineTo(p[0] - 36 - (j % 3) * 11, p[1] + 70 + (j % 4) * 13);
          ctx.lineTo(p[0] - 14, p[1] + 120);
          ctx.strokeStyle = '#7882b7';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
        ctx.restore();
        ctx.restore();
      }
      // 山间流雾
      ctx.save();
      const mist = ctx.createLinearGradient(0, 520, 0, 690);
      mist.addColorStop(0, 'rgba(151,142,199,0)');
      mist.addColorStop(0.46, 'rgba(158,141,194,.11)');
      mist.addColorStop(1, 'rgba(94,107,154,.02)');
      ctx.fillStyle = mist;
      ctx.fillRect(-80, 520, W + 160, 180);
      ctx.globalAlpha = 0.1;
      for (let i = 0; i < 4; i++) {
        const mx = ((time * (6 + i * 2.2) + i * 370) % (W + 500)) - 250;
        const mg2 = ctx.createRadialGradient(mx, 590 + i * 17, 20, mx, 590 + i * 17, 280);
        mg2.addColorStop(0, '#c1b8e4');
        mg2.addColorStop(1, 'rgba(193,184,228,0)');
        ctx.fillStyle = mg2;
        ctx.beginPath();
        ctx.ellipse(mx, 590 + i * 17, 280, 34, 0, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      // 远处建筑群
      ctx.save();
      ctx.translate(camX * 0.38, 0);
      // 左侧小塔与树影
      this._drawTrees(ctx, time);
      this._drawPagoda(ctx, 162, 612, 5, 66, 38, 26, 27, time);
      // 鸟居
      this._drawTorii(ctx, 346, 692, 0.92, time);
      // 右侧天守阁
      this._drawKeep(ctx, 1152, 616, 1.0, time);
      // 小屋与分析轮廓
      this._drawRoofHouse(ctx, 1004, 620, 1.0);
      this._drawRoofHouse(ctx, 510, 628, 0.72);
      ctx.restore();
      // 中景薄雾
      ctx.save();
      const mist2 = ctx.createLinearGradient(0, 570, 0, 708);
      mist2.addColorStop(0, 'rgba(112,115,166,0)');
      mist2.addColorStop(0.6, 'rgba(126,124,174,.11)');
      mist2.addColorStop(1, 'rgba(44,47,89,.16)');
      ctx.fillStyle = mist2;
      ctx.fillRect(-80, 570, W + 160, 138);
      ctx.restore();

      // 石砌擂台
      this._drawFloor(ctx, time, camX);
      // 石灯
      ctx.save();
      ctx.translate(camX, 0);
      this._drawStoneLantern(ctx, 50, 704, 1.04, time, -1);
      this._drawStoneLantern(ctx, 1392, 704, 1.04, time, 1);
      ctx.restore();
      // 远景落叶（在角色之后）
      ctx.save();
      ctx.translate(camX * 0.94, 0);
      for (const p of this.petals) {
        if (!p.near) this._drawPetal(ctx, p, time);
      }
      ctx.restore();
    }

    drawFront(ctx, time, camX) {
      // 近景飘叶与流萤（在角色之前）
      ctx.save();
      ctx.translate(camX * 1.04, 0);
      for (const p of this.petals) {
        if (p.near) this._drawPetal(ctx, p, time);
      }
      for (const e of this.embers) {
        const a = e.alpha * (0.55 + Math.sin(time * e.speed * 2 + e.phase) * 0.45);
        ctx.save();
        ctx.globalAlpha = Math.max(0, a);
        ctx.shadowColor = '#ffb765';
        ctx.shadowBlur = 10;
        ctx.fillStyle = '#ffd58f';
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    drawOverlay(ctx, time) {
      // 屏幕暗角与底部渐暗，提高 HUD 可读性
      const vig = ctx.createRadialGradient(720, 390, 260, 720, 420, 870);
      vig.addColorStop(0, 'rgba(3,5,15,0)');
      vig.addColorStop(0.66, 'rgba(3,5,15,.14)');
      vig.addColorStop(1, 'rgba(2,4,12,.67)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, W, H);
      const bottom = ctx.createLinearGradient(0, 660, 0, H);
      bottom.addColorStop(0, 'rgba(3,5,14,0)');
      bottom.addColorStop(1, 'rgba(3,5,14,.58)');
      ctx.fillStyle = bottom;
      ctx.fillRect(0, 660, W, 150);
      const top = ctx.createLinearGradient(0, 0, 0, 150);
      top.addColorStop(0, 'rgba(3,5,14,.52)');
      top.addColorStop(1, 'rgba(3,5,14,0)');
      ctx.fillStyle = top;
      ctx.fillRect(0, 0, W, 150);
    }

    /* ----------------------------- 场景细节 ----------------------------- */

    _drawCloud(ctx, x, y, w, h, alpha, time, phase) {
      ctx.save();
      ctx.globalAlpha = alpha;
      const g = ctx.createLinearGradient(0, y - h, 0, y + h);
      g.addColorStop(0, 'rgba(163,152,211,1)');
      g.addColorStop(0.45, 'rgba(100,95,162,1)');
      g.addColorStop(1, 'rgba(56,53,109,.2)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(x, y, w * 0.5, h * 0.5, 0, 0, TAU);
      ctx.ellipse(x + w * 0.24, y - h * 0.3, w * 0.28, h * 0.55, 0, 0, TAU);
      ctx.ellipse(x - w * 0.22, y - h * 0.16, w * 0.3, h * 0.42, 0, 0, TAU);
      ctx.ellipse(x + w * 0.05, y - h * 0.58, w * 0.2, h * 0.48, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    _drawPetal(ctx, p, time) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot + Math.sin(time * 1.4 + p.phase) * 0.3);
      const s = p.size * (p.near ? 1 : 0.9);
      ctx.globalAlpha = p.near ? 0.84 : 0.58;
      ctx.fillStyle = p.color;
      if (p.type === 'leaf') {
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.quadraticCurveTo(s * 0.9, -s * 0.3, 0, s);
        ctx.quadraticCurveTo(-s * 0.85, 0, 0, -s);
        ctx.fill();
        ctx.strokeStyle = 'rgba(116,42,69,.45)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(0, -s * 0.7);
        ctx.lineTo(0, s * 0.7);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.bezierCurveTo(s * 0.9, -s * 0.9, s * 1.15, s * 0.1, s * 0.15, s);
        ctx.bezierCurveTo(-s * 0.42, s * 0.56, -s * 0.88, -s * 0.2, 0, -s);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,240,237,.4)';
        ctx.beginPath();
        ctx.ellipse(-s * 0.15, -s * 0.22, s * 0.28, s * 0.44, 0.4, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }

    _drawTrees(ctx, time) {
      const clusters = [
        { x: 34, y: 626, s: 1.35 }, { x: 92, y: 636, s: 0.92 }, { x: 280, y: 648, s: 0.82 },
        { x: 438, y: 628, s: 1.05 }, { x: 928, y: 642, s: 0.84 }, { x: 1044, y: 644, s: 1.1 }, { x: 1408, y: 634, s: 1.25 }
      ];
      for (const c of clusters) {
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.scale(c.s, c.s);
        ctx.fillStyle = '#0b1026';
        // 树干
        ctx.beginPath();
        ctx.moveTo(-5, 22);
        ctx.quadraticCurveTo(-2, -16, 5, -58);
        ctx.lineTo(11, -58);
        ctx.quadraticCurveTo(6, -14, 8, 22);
        ctx.closePath();
        ctx.fill();
        // 层叠的松枝
        const layers = [
          { y: -102, w: 30 }, { y: -82, w: 48 }, { y: -58, w: 68 }, { y: -32, w: 88 }, { y: -8, w: 102 }
        ];
        for (const l of layers) {
          ctx.beginPath();
          ctx.moveTo(0, l.y - 30);
          ctx.quadraticCurveTo(l.w * 0.25, l.y - 8, l.w * 0.55, l.y + 1);
          ctx.quadraticCurveTo(l.w * 0.28, l.y + 10, l.w * 0.5 + 12, l.y + 20);
          ctx.quadraticCurveTo(l.w * 0.18, l.y + 14, 0, l.y + 20);
          ctx.quadraticCurveTo(-l.w * 0.2, l.y + 16, -l.w * 0.56, l.y + 24);
          ctx.quadraticCurveTo(-l.w * 0.3, l.y + 9, -l.w * 0.5, l.y + 1);
          ctx.quadraticCurveTo(-l.w * 0.18, l.y - 7, 0, l.y - 30);
          ctx.fill();
        }
        // 月光轮廓
        ctx.globalAlpha = 0.15;
        ctx.strokeStyle = '#9f9ed0';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(5, -56);
        ctx.quadraticCurveTo(18, -46, 33, -46);
        ctx.stroke();
        ctx.restore();
      }
    }

    _drawPagoda(ctx, cx, baseY, levels, baseW, spacing, bodyH, roofH, time) {
      ctx.save();
      // 塔基
      ctx.fillStyle = '#0b1026';
      ctx.beginPath();
      ctx.moveTo(cx - baseW * 0.9, baseY);
      ctx.lineTo(cx + baseW * 0.9, baseY);
      ctx.lineTo(cx + baseW * 0.7, baseY - 14);
      ctx.lineTo(cx - baseW * 0.7, baseY - 14);
      ctx.closePath();
      ctx.fill();
      for (let i = 0; i < levels; i++) {
        const w = baseW * (1 - i * 0.105);
        const yBottom = baseY - 12 - i * spacing;
        const yTop = yBottom - bodyH;
        // 塔身
        ctx.fillStyle = i % 2 ? '#0e1630' : '#0b1229';
        ctx.fillRect(cx - w / 2, yTop, w, bodyH);
        // 木柱
        ctx.fillStyle = 'rgba(58,65,108,.38)';
        ctx.fillRect(cx - w / 2, yTop, 3, bodyH);
        ctx.fillRect(cx + w / 2 - 3, yTop, 3, bodyH);
        ctx.fillRect(cx - 2, yTop, 4, bodyH);
        // 亮窗
        const cols = i === 0 ? 3 : 2;
        for (let j = 0; j < cols; j++) {
          const wx = cx - w * 0.28 + (j * w * 0.56) / Math.max(1, cols - 1);
          const wy = yTop + bodyH * 0.36;
          const flicker = 0.78 + Math.sin(time * 2.2 + i * 1.7 + j * 2.3) * 0.13;
          ctx.save();
          ctx.shadowColor = 'rgba(255,177,92,.85)';
          ctx.shadowBlur = 11;
          ctx.fillStyle = `rgba(255,190,104,${flicker})`;
          ctx.beginPath();
          ctx.roundRect(wx - 3, wy, 6, bodyH * 0.42, 1.5);
          ctx.fill();
          ctx.restore();
          ctx.fillStyle = 'rgba(37,23,44,.65)';
          ctx.fillRect(wx - 0.6, wy, 1.2, bodyH * 0.42);
        }
        // 飞檐翘角屋顶
        const rw = w * 1.58 + 17;
        const ry = yTop - roofH * 0.48;
        const tipLift = 8 + i * 0.8;
        ctx.beginPath();
        ctx.moveTo(cx - rw / 2 - 15, ry - tipLift);
        ctx.quadraticCurveTo(cx - rw / 2 - 3, ry + roofH * 0.34, cx - rw * 0.35, ry + roofH * 0.42);
        ctx.lineTo(cx - rw * 0.35, ry + roofH);
        ctx.lineTo(cx + rw * 0.35, ry + roofH);
        ctx.lineTo(cx + rw * 0.35, ry + roofH * 0.42);
        ctx.quadraticCurveTo(cx + rw / 2 + 3, ry + roofH * 0.34, cx + rw / 2 + 15, ry - tipLift);
        ctx.quadraticCurveTo(cx + rw * 0.28, ry - roofH * 0.04, cx + w * 0.36, ry - roofH * 0.36);
        ctx.lineTo(cx - w * 0.36, ry - roofH * 0.36);
        ctx.quadraticCurveTo(cx - rw * 0.28, ry - roofH * 0.04, cx - rw / 2 - 15, ry - tipLift);
        ctx.closePath();
        const rg = ctx.createLinearGradient(0, ry - tipLift, 0, ry + roofH);
        rg.addColorStop(0, '#1d2748');
        rg.addColorStop(0.4, '#111a35');
        rg.addColorStop(1, '#090f23');
        ctx.fillStyle = rg;
        ctx.fill();
        ctx.strokeStyle = 'rgba(114,117,166,.32)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(cx - rw / 2 - 14, ry - tipLift + 1);
        ctx.quadraticCurveTo(cx - rw / 2 - 2, ry + roofH * 0.34, cx - rw * 0.35, ry + roofH * 0.42);
        ctx.stroke();
        // 屋脊月光
        ctx.strokeStyle = 'rgba(173,168,213,.33)';
        ctx.beginPath();
        ctx.moveTo(cx - w * 0.36, ry - roofH * 0.36);
        ctx.lineTo(cx + w * 0.36, ry - roofH * 0.36);
        ctx.stroke();
        // 风铎（小铃）
        ctx.strokeStyle = 'rgba(231,194,131,.45)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(cx - rw / 2 - 11, ry - tipLift + 2);
        ctx.lineTo(cx - rw / 2 - 11 + Math.sin(time * 2 + i) * 2.5, ry - tipLift + 13);
        ctx.stroke();
      }
      // 塔刹
      const topY = baseY - 12 - (levels - 1) * spacing - bodyH - roofH * 0.82;
      ctx.strokeStyle = 'rgba(198,176,154,.55)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(cx, topY);
      ctx.lineTo(cx, topY - 34);
      ctx.stroke();
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        ctx.ellipse(cx, topY - 8 - k * 7, 7 - k * 1.6, 2, 0, 0, TAU);
        ctx.strokeStyle = 'rgba(214,186,149,.62)';
        ctx.lineWidth = 1.7;
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(242,204,146,.8)';
      ctx.beginPath();
      ctx.arc(cx, topY - 35, 2.3, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    _drawKeep(ctx, cx, baseY, scale, time) {
      ctx.save();
      ctx.translate(cx, baseY);
      ctx.scale(scale, scale);
      // 石垣
      ctx.beginPath();
      ctx.moveTo(-142, 2);
      ctx.lineTo(146, 2);
      ctx.lineTo(112, -39);
      ctx.lineTo(-110, -39);
      ctx.closePath();
      const sg = ctx.createLinearGradient(0, -40, 0, 2);
      sg.addColorStop(0, '#1a2340');
      sg.addColorStop(1, '#0c132b');
      ctx.fillStyle = sg;
      ctx.fill();
      ctx.strokeStyle = 'rgba(111,119,163,.2)';
      ctx.lineWidth = 1.2;
      for (let r = 0; r < 3; r++) {
        const y = -8 - r * 11;
        const w = 134 - r * 10;
        ctx.beginPath();
        ctx.moveTo(-w, y);
        ctx.lineTo(w, y);
        ctx.stroke();
        for (let k = -4; k <= 4; k++) {
          ctx.beginPath();
          ctx.moveTo(k * 28 + (r % 2) * 12, y);
          ctx.lineTo(k * 28 + 3 + (r % 2) * 12, y - 11);
          ctx.stroke();
        }
      }
      // 主体三到四重檐
      const tiers = [
        { w: 158, h: 42, y: -39, rw: 230 },
        { w: 124, h: 38, y: -104, rw: 196 },
        { w: 96, h: 34, y: -160, rw: 156 },
        { w: 68, h: 30, y: -208, rw: 114 }
      ];
      for (let i = 0; i < tiers.length; i++) {
        const t = tiers[i];
        const top = t.y - t.h;
        // 墙体
        const wg = ctx.createLinearGradient(-t.w / 2, 0, t.w / 2, 0);
        wg.addColorStop(0, '#090f24');
        wg.addColorStop(0.5, '#131b36');
        wg.addColorStop(1, '#0a1026');
        ctx.fillStyle = wg;
        ctx.fillRect(-t.w / 2, top, t.w, t.h);
        // 白色漆墙（月光下偏蓝灰）
        ctx.fillStyle = 'rgba(60,69,105,.3)';
        ctx.fillRect(-t.w / 2 + 8, top + 6, t.w - 16, t.h - 16);
        // 柱
        ctx.fillStyle = '#090f23';
        for (let k = -2; k <= 2; k++) ctx.fillRect(k * (t.w / 5.5) - 2, top, 4, t.h);
        // 灯火窗
        for (let k = -1; k <= 1; k++) {
          const wx = k * (t.w * 0.26) + (i % 2 ? 8 : 0);
          const glow = 0.74 + Math.sin(time * 2 + i + k * 1.3) * 0.12;
          ctx.save();
          ctx.shadowColor = 'rgba(255,162,80,.9)';
          ctx.shadowBlur = 12;
          ctx.fillStyle = `rgba(255,187,99,${glow})`;
          ctx.beginPath();
          ctx.roundRect(wx - 4.5, top + t.h * 0.28, 9, t.h * 0.46, 2);
          ctx.fill();
          ctx.restore();
          ctx.fillStyle = 'rgba(35,21,37,.72)';
          ctx.fillRect(wx - 0.7, top + t.h * 0.28, 1.4, t.h * 0.46);
          ctx.fillRect(wx - 4.5, top + t.h * 0.48, 9, 1.2);
        }
        // 檐
        const ry = top - 9;
        const rh = 24 + i * 2;
        const rw = t.rw;
        const tip = 15 + i * 2;
        ctx.beginPath();
        ctx.moveTo(-rw / 2 - 22, ry - tip);
        ctx.quadraticCurveTo(-rw / 2 - 2, ry + 11, -rw * 0.34, ry + 7);
        ctx.lineTo(-rw * 0.34, ry + rh);
        ctx.lineTo(rw * 0.34, ry + rh);
        ctx.lineTo(rw * 0.34, ry + 7);
        ctx.quadraticCurveTo(rw / 2 + 2, ry + 11, rw / 2 + 22, ry - tip);
        ctx.quadraticCurveTo(rw * 0.3, ry - 4, t.w * 0.38, ry - rh * 0.6);
        ctx.lineTo(-t.w * 0.38, ry - rh * 0.6);
        ctx.quadraticCurveTo(-rw * 0.3, ry - 4, -rw / 2 - 22, ry - tip);
        ctx.closePath();
        const rg = ctx.createLinearGradient(0, ry - tip, 0, ry + rh);
        rg.addColorStop(0, '#263256');
        rg.addColorStop(0.38, '#131d3a');
        rg.addColorStop(1, '#080e21');
        ctx.fillStyle = rg;
        ctx.fill();
        // 瓦棱线
        ctx.strokeStyle = 'rgba(133,144,193,.15)';
        ctx.lineWidth = 1;
        for (let k = -4; k <= 4; k++) {
          ctx.beginPath();
          ctx.moveTo(k * (t.w * 0.09), ry - rh * 0.52);
          ctx.lineTo(k * (rw * 0.105), ry + rh * 0.8);
          ctx.stroke();
        }
        // 檐口月光线
        ctx.strokeStyle = 'rgba(190,185,229,.36)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-rw / 2 - 22, ry - tip);
        ctx.quadraticCurveTo(-rw / 2 - 2, ry + 11, -rw * 0.34, ry + 7);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(rw / 2 + 22, ry - tip);
        ctx.quadraticCurveTo(rw / 2 + 2, ry + 11, rw * 0.34, ry + 7);
        ctx.stroke();
        // 金色鸱吻
        ctx.fillStyle = 'rgba(223,184,120,.72)';
        ctx.beginPath();
        ctx.moveTo(-t.w * 0.38 - 3, ry - rh * 0.6);
        ctx.quadraticCurveTo(-t.w * 0.38 - 12, ry - rh * 0.6 - 10, -t.w * 0.38 + 2, ry - rh * 0.6 - 15);
        ctx.quadraticCurveTo(-t.w * 0.38 + 4, ry - rh * 0.6 - 7, -t.w * 0.38 + 7, ry - rh * 0.6);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(t.w * 0.38 + 3, ry - rh * 0.6);
        ctx.quadraticCurveTo(t.w * 0.38 + 12, ry - rh * 0.6 - 10, t.w * 0.38 - 2, ry - rh * 0.6 - 15);
        ctx.quadraticCurveTo(t.w * 0.38 - 4, ry - rh * 0.6 - 7, t.w * 0.38 - 7, ry - rh * 0.6);
        ctx.closePath();
        ctx.fill();
        // 檐角风铎
        ctx.strokeStyle = 'rgba(231,194,131,.5)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(-rw / 2 - 18, ry - tip + 2);
        ctx.lineTo(-rw / 2 - 18 + Math.sin(time * 2.1 + i * 0.8) * 3, ry - tip + 16);
        ctx.stroke();
      }
      // 顶脊与金鯱
      const topY = -208 - 30 - 9 - 24 * 0.6;
      ctx.strokeStyle = 'rgba(219,186,133,.7)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-26, topY);
      ctx.lineTo(26, topY);
      ctx.stroke();
      ctx.fillStyle = 'rgba(233,196,134,.86)';
      ctx.beginPath();
      ctx.arc(-26, topY - 7, 3.6, 0, TAU);
      ctx.arc(26, topY - 7, 3.6, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    _drawRoofHouse(ctx, cx, baseY, s) {
      ctx.save();
      ctx.translate(cx, baseY);
      ctx.scale(s, s);
      ctx.fillStyle = '#0d1329';
      ctx.fillRect(-52, -30, 104, 30);
      ctx.beginPath();
      ctx.moveTo(-86, -26);
      ctx.quadraticCurveTo(-62, -28, -42, -53);
      ctx.lineTo(42, -53);
      ctx.quadraticCurveTo(62, -28, 86, -26);
      ctx.lineTo(75, -18);
      ctx.lineTo(-75, -18);
      ctx.closePath();
      ctx.fillStyle = '#0b1126';
      ctx.fill();
      ctx.strokeStyle = 'rgba(136,139,188,.24)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-86, -26);
      ctx.quadraticCurveTo(-62, -28, -42, -53);
      ctx.lineTo(42, -53);
      ctx.stroke();
      // 暖色窗
      ctx.save();
      ctx.shadowColor = 'rgba(255,172,93,.8)';
      ctx.shadowBlur = 10;
      ctx.fillStyle = 'rgba(255,189,109,.72)';
      ctx.fillRect(-24, -19, 12, 13);
      ctx.fillRect(20, -19, 10, 13);
      ctx.restore();
      ctx.restore();
    }

    _drawTorii(ctx, cx, baseY, s, time) {
      ctx.save();
      ctx.translate(cx, baseY);
      ctx.scale(s, s);
      // 柱子
      const pillar = ctx.createLinearGradient(-112, 0, 110, 0);
      pillar.addColorStop(0, '#2d1733');
      pillar.addColorStop(0.5, '#4b1c38');
      pillar.addColorStop(1, '#291530');
      for (const px of [-88, 88]) {
        ctx.fillStyle = pillar;
        ctx.beginPath();
        ctx.moveTo(px - 15, 0);
        ctx.lineTo(px + 15, 0);
        ctx.lineTo(px + 11, -198);
        ctx.lineTo(px - 11, -198);
        ctx.closePath();
        ctx.fill();
        // 柱脚石与金箍
        ctx.fillStyle = '#11152c';
        ctx.fillRect(px - 21, -12, 42, 15);
        ctx.fillStyle = 'rgba(214,174,117,.42)';
        ctx.fillRect(px - 12, -28, 24, 5);
        ctx.fillStyle = 'rgba(173,102,104,.35)';
        ctx.fillRect(px + 3, -190, 4, 160);
      }
      // 贯（下横梁）
      ctx.fillStyle = '#421a36';
      ctx.beginPath();
      ctx.moveTo(-124, -158);
      ctx.lineTo(124, -158);
      ctx.lineTo(119, -138);
      ctx.lineTo(-119, -138);
      ctx.closePath();
      ctx.fill();
      // 额束
      ctx.fillStyle = '#2b1834';
      ctx.fillRect(-11, -190, 22, 44);
      ctx.strokeStyle = 'rgba(232,192,126,.65)';
      ctx.lineWidth = 2;
      ctx.strokeRect(-8, -186, 16, 36);
      // 笠木（顶部弯梁）
      ctx.beginPath();
      ctx.moveTo(-154, -221);
      ctx.quadraticCurveTo(-112, -201, 0, -204);
      ctx.quadraticCurveTo(112, -201, 154, -221);
      ctx.lineTo(148, -197);
      ctx.quadraticCurveTo(108, -183, 0, -184);
      ctx.quadraticCurveTo(-108, -183, -148, -197);
      ctx.closePath();
      const tg = ctx.createLinearGradient(0, -221, 0, -183);
      tg.addColorStop(0, '#5c263f');
      tg.addColorStop(0.6, '#3b1934');
      tg.addColorStop(1, '#25142e');
      ctx.fillStyle = tg;
      ctx.fill();
      // 岛木第二层
      ctx.fillStyle = '#321933';
      ctx.beginPath();
      ctx.moveTo(-141, -196);
      ctx.quadraticCurveTo(-90, -181, 0, -184);
      ctx.quadraticCurveTo(90, -181, 141, -196);
      ctx.lineTo(136, -183);
      ctx.quadraticCurveTo(85, -172, 0, -173);
      ctx.quadraticCurveTo(-85, -172, -136, -183);
      ctx.closePath();
      ctx.fill();
      // 月光檐边
      ctx.strokeStyle = 'rgba(235,179,174,.28)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-151, -220);
      ctx.quadraticCurveTo(-110, -201, 0, -204);
      ctx.quadraticCurveTo(110, -201, 151, -220);
      ctx.stroke();
      // 注连绳（细绳与纸垂）
      ctx.strokeStyle = 'rgba(218,184,140,.55)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-92, -151);
      ctx.quadraticCurveTo(0, -127, 92, -151);
      ctx.stroke();
      ctx.fillStyle = 'rgba(246,230,211,.64)';
      for (let i = -2; i <= 2; i++) {
        const px = i * 33;
        const py = -142 + Math.abs(i) * 2.6 + Math.sin(time * 2.1 + i) * 1.4;
        ctx.beginPath();
        ctx.moveTo(px - 4, py);
        ctx.lineTo(px + 3, py);
        ctx.lineTo(px + 6, py + 15);
        ctx.lineTo(px + 1, py + 12);
        ctx.lineTo(px + 2, py + 25);
        ctx.lineTo(px - 6, py + 18);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    _drawStoneLantern(ctx, x, baseY, s, time, side) {
      ctx.save();
      ctx.translate(x, baseY);
      ctx.scale(s, s);
      const stone = '#131b34';
      const lit = '#ffbe70';
      // 光晕
      const glow = ctx.createRadialGradient(0, -126, 2, 0, -126, 180);
      glow.addColorStop(0, 'rgba(255,178,96,.37)');
      glow.addColorStop(0.32, 'rgba(255,139,72,.13)');
      glow.addColorStop(1, 'rgba(255,120,60,0)');
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, -126, 180, 0, TAU);
      ctx.fill();
      ctx.restore();
      // 基座
      ctx.fillStyle = stone;
      ctx.beginPath();
      ctx.roundRect(-27, -17, 54, 17, 4);
      ctx.fill();
      ctx.fillStyle = '#1c2845';
      ctx.fillRect(-20, -22, 40, 6);
      // 柱身
      ctx.fillStyle = '#16203b';
      ctx.beginPath();
      ctx.moveTo(-11, -22);
      ctx.lineTo(11, -22);
      ctx.lineTo(9, -86);
      ctx.lineTo(-9, -86);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#0d152b';
      ctx.fillRect(4, -84, 5, 62);
      // 中台
      ctx.fillStyle = stone;
      ctx.beginPath();
      ctx.moveTo(-22, -86);
      ctx.lineTo(22, -86);
      ctx.lineTo(27, -98);
      ctx.lineTo(-27, -98);
      ctx.closePath();
      ctx.fill();
      // 火袋
      ctx.fillStyle = '#0d152b';
      ctx.fillRect(-20, -131, 40, 33);
      ctx.save();
      ctx.shadowColor = 'rgba(255,172,89,.95)';
      ctx.shadowBlur = 18;
      const fl = 0.86 + Math.sin(time * 7.3 + side) * 0.06 + Math.sin(time * 12.7) * 0.035;
      ctx.fillStyle = `rgba(255,188,104,${fl})`;
      ctx.beginPath();
      ctx.roundRect(-12, -127, 24, 24, 4);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = 'rgba(74,38,38,.72)';
      ctx.fillRect(-1.5, -127, 3, 24);
      ctx.fillRect(-12, -116, 24, 2.2);
      // 火苗
      ctx.fillStyle = '#fff2c2';
      ctx.beginPath();
      ctx.ellipse(Math.sin(time * 5 + side) * 3, -112, 3.6, 6.5, Math.sin(time * 6) * 0.2, 0, TAU);
      ctx.fill();
      // 顶盖
      ctx.fillStyle = stone;
      ctx.beginPath();
      ctx.moveTo(-37, -132);
      ctx.quadraticCurveTo(-22, -138, -13, -149);
      ctx.lineTo(13, -149);
      ctx.quadraticCurveTo(22, -138, 37, -132);
      ctx.quadraticCurveTo(20, -126, 0, -128);
      ctx.quadraticCurveTo(-20, -126, -37, -132);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#1d2a47';
      ctx.beginPath();
      ctx.moveTo(-36, -133);
      ctx.quadraticCurveTo(-20, -139, -12, -149);
      ctx.lineTo(0, -149);
      ctx.quadraticCurveTo(-12, -139, -36, -133);
      ctx.closePath();
      ctx.fill();
      // 宝珠
      ctx.fillStyle = '#18233f';
      ctx.beginPath();
      ctx.ellipse(0, -154, 8, 7, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#273857';
      ctx.beginPath();
      ctx.ellipse(-2, -156, 3, 2, -0.3, 0, TAU);
      ctx.fill();
      // 地面暖光
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const gl = ctx.createRadialGradient(0, 0, 4, 0, 0, 160);
      gl.addColorStop(0, 'rgba(255,168,88,.22)');
      gl.addColorStop(1, 'rgba(255,120,60,0)');
      ctx.fillStyle = gl;
      ctx.beginPath();
      ctx.ellipse(0, 0, 160, 38, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
      // 飘浮火星
      for (let i = 0; i < 3; i++) {
        const ph = (time * (0.32 + i * 0.09) + i * 0.34 + (side > 0 ? 0.4 : 0)) % 1;
        ctx.globalAlpha = (1 - ph) * 0.8;
        ctx.fillStyle = '#ffd17d';
        ctx.beginPath();
        ctx.arc(Math.sin(time * 1.7 + i * 2.4) * 15 * (0.4 + ph), -142 - ph * 63, 1.8 - ph, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }

    _drawFloor(ctx, time, camX) {
      ctx.save();
      ctx.translate(camX, 0);
      // 主台面
      const base = ctx.createLinearGradient(0, FLOOR, 0, H);
      base.addColorStop(0, '#303756');
      base.addColorStop(0.1, '#232b48');
      base.addColorStop(0.46, '#1a203b');
      base.addColorStop(1, '#0c1024');
      ctx.fillStyle = base;
      ctx.fillRect(-120, FLOOR, 1680, 120);
      // 台面暖色泛光与冷色月光
      const moonPool = ctx.createLinearGradient(0, FLOOR, 0, 800);
      moonPool.addColorStop(0, 'rgba(189,189,242,.25)');
      moonPool.addColorStop(0.25, 'rgba(137,142,211,.09)');
      moonPool.addColorStop(1, 'rgba(80,95,160,0)');
      ctx.fillStyle = moonPool;
      ctx.beginPath();
      ctx.moveTo(390, FLOOR);
      ctx.lineTo(1050, FLOOR);
      ctx.lineTo(1280, 810);
      ctx.lineTo(160, 810);
      ctx.closePath();
      ctx.fill();
      // 两翼灯火
      for (const lx of [50, 1392]) {
        const lg = ctx.createRadialGradient(lx, FLOOR + 10, 4, lx, FLOOR + 22, 255);
        lg.addColorStop(0, 'rgba(255,172,90,.28)');
        lg.addColorStop(0.5, 'rgba(255,127,70,.07)');
        lg.addColorStop(1, 'rgba(255,120,60,0)');
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.ellipse(lx, FLOOR + 22, 255, 74, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
      // 石板分排
      for (let r = 0; r < this.rows.length; r++) {
        const row = this.rows[r];
        if (r % 2 === 0) {
          ctx.fillStyle = row.shade;
          ctx.fillRect(-120, row.y, 1680, row.h);
        }
        // 横向砖缝
        ctx.strokeStyle = r === 0 ? 'rgba(189,181,217,.22)' : 'rgba(10,14,30,.62)';
        ctx.lineWidth = r === 0 ? 1.4 : 1.8;
        ctx.beginPath();
        ctx.moveTo(-120, row.y);
        ctx.lineTo(1560, row.y);
        ctx.stroke();
        ctx.strokeStyle = r === 0 ? 'rgba(239,221,197,.22)' : 'rgba(107,118,158,.17)';
        ctx.beginPath();
        ctx.moveTo(-120, row.y + 1.5);
        ctx.lineTo(1560, row.y + 1.5);
        ctx.stroke();
        // 纵向砖缝
        const skew = (r - 1.5) * 5;
        for (let x = row.off - row.tile * 3; x < W + 140; x += row.tile) {
          ctx.strokeStyle = 'rgba(8,12,27,.54)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(x + r * 14, row.y + 1);
          ctx.lineTo(x + r * 14 + skew, row.y + row.h);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(121,130,171,.11)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x + r * 14 + 1.8, row.y + 2);
          ctx.lineTo(x + r * 14 + skew + 1.8, row.y + row.h - 1);
          ctx.stroke();
        }
      }
      // 台沿高光
      const lip = ctx.createLinearGradient(0, FLOOR - 1, 0, FLOOR + 7);
      lip.addColorStop(0, 'rgba(230,217,207,.58)');
      lip.addColorStop(0.35, 'rgba(189,171,179,.24)');
      lip.addColorStop(1, 'rgba(76,81,124,0)');
      ctx.fillStyle = lip;
      ctx.fillRect(-120, FLOOR - 1, 1680, 8);
      // 中心封印阵（镂刻在石板上的擂台纹章）
      ctx.save();
      ctx.translate(720, 744);
      ctx.scale(1, 0.16);
      const sealA = 0.3 + Math.sin(time * 1.3) * 0.06;
      ctx.lineWidth = 3;
      ctx.strokeStyle = `rgba(113,177,221,${sealA})`;
      for (const rr of [148, 316, 354]) {
        ctx.beginPath();
        ctx.arc(0, 0, rr, 0, TAU);
        ctx.stroke();
      }
      ctx.lineWidth = 4;
      ctx.strokeStyle = `rgba(224,181,120,${sealA * 0.62})`;
      ctx.beginPath();
      ctx.arc(0, 0, 328, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = `rgba(129,189,228,${sealA * 0.9})`;
      ctx.lineWidth = 2.5;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + time * 0.06;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 157, Math.sin(a) * 157);
        ctx.lineTo(Math.cos(a + 0.2) * 307, Math.sin(a + 0.2) * 307);
        ctx.lineTo(Math.cos(a + 0.77) * 307, Math.sin(a + 0.77) * 307);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(Math.cos(a + 0.5) * 336, Math.sin(a + 0.5) * 336, 8, 0, TAU);
        ctx.stroke();
      }
      // 中央双旋纹（原创风火纹）
      ctx.strokeStyle = `rgba(215,227,245,${sealA * 0.88})`;
      ctx.lineWidth = 5;
      for (const sgn of [-1, 1]) {
        ctx.beginPath();
        for (let t = 0; t <= 1; t += 0.02) {
          const ang = sgn * t * 2.4 + Math.PI * 0.1;
          const rr = 22 + 100 * t;
          const px = sgn * (Math.cos(ang) * rr + 40);
          const py = Math.sin(ang) * rr;
          if (t === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.restore();
      // 裂纹
      for (const crack of this.floorCracks) {
        strokePolyline(ctx, crack, 'rgba(7,10,22,.58)', 1.8);
        ctx.save();
        ctx.translate(0, 1.3);
        strokePolyline(ctx, crack, 'rgba(111,126,168,.13)', 1);
        ctx.restore();
      }
      // 台面细小光点
      ctx.fillStyle = 'rgba(255,211,161,.42)';
      for (let i = 0; i < 8; i++) {
        const px = 130 + ((i * 197 + Math.sin(time * 0.4 + i) * 16) % 1180);
        const py = FLOOR + 9 + (i * 7) % 32;
        ctx.globalAlpha = 0.3 + Math.sin(time * 2 + i) * 0.18;
        ctx.beginPath();
        ctx.arc(px, py, 1.2, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      // 底部压暗
      const end = ctx.createLinearGradient(0, 768, 0, H);
      end.addColorStop(0, 'rgba(4,7,20,0)');
      end.addColorStop(1, 'rgba(4,7,20,.76)');
      ctx.fillStyle = end;
      ctx.fillRect(-120, 768, 1680, 52);
      // 擂台两侧围栏剪影
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(side < 0 ? -110 : 1550, FLOOR + 12);
        ctx.fillStyle = 'rgba(7,11,25,.75)';
        ctx.fillRect(-22, -44, 44, 48);
        ctx.beginPath();
        ctx.moveTo(-34, -44);
        ctx.quadraticCurveTo(0, -53, 34, -44);
        ctx.lineTo(26, -34);
        ctx.lineTo(-26, -34);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
  }

  window.ShinobiStage = Stage;
})();
