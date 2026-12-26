/* 忍界对决 · 手绘矢量角色
 * 使用 Canvas 2D 实时绘制，无外部图片素材。
 * 每个角色都有独立的骨架、服装、发饰、表情与动态姿势。
 */
(function () {
  'use strict';

  const DEFS = window.SHINOBI_CHARACTERS;
  const Art = (window.SHINOBI_ART = {});
  const TAU = Math.PI * 2;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (t) => t * t * (3 - 2 * t);

  /* ------------------------------------------------------------------ */
  /*  基础绘制工具                                                       */
  /* ------------------------------------------------------------------ */

  function line(ctx, a, b, color, width) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  function poly(ctx, pts, fill, stroke, lw) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw || 3;
      ctx.stroke();
    }
  }

  function ell(ctx, x, y, rx, ry, fill, stroke, lw, rot) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rot || 0, 0, TAU);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw || 3;
      ctx.stroke();
    }
  }

  function taperLine(ctx, a, b, wa, wb, fill) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    ctx.beginPath();
    ctx.moveTo(a.x + nx * wa * 0.5, a.y + ny * wa * 0.5);
    ctx.lineTo(b.x + nx * wb * 0.5, b.y + ny * wb * 0.5);
    ctx.lineTo(b.x - nx * wb * 0.5, b.y - ny * wb * 0.5);
    ctx.lineTo(a.x - nx * wa * 0.5, a.y - ny * wa * 0.5);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }

  /**
   * 飘带 / 围巾 / 马尾：沿一条带正弦波动的曲线生成有厚度的布料。
   */
  function drawRibbon(ctx, o) {
    const N = o.samples || 20;
    const pts = [];
    for (let i = 0; i <= N; i++) {
      const s = i / N;
      const wave = Math.sin(o.phase - s * o.waveFreq) * o.waveAmp * s;
      const x = o.x + o.dx * s + wave * (o.waveX == null ? 0.42 : o.waveX);
      const y = o.y + o.dy * s + Math.cos(o.phase * 0.82 - s * o.waveFreq * 0.8) * o.waveAmp * 0.36 * s;
      const w = lerp(o.w0, o.w1, Math.pow(s, 0.8));
      pts.push({ x, y, s, w });
    }
    const top = [];
    const bot = [];
    for (let i = 0; i <= N; i++) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[Math.min(N, i + 1)];
      let tx = p1.x - p0.x;
      let ty = p1.y - p0.y;
      const len = Math.hypot(tx, ty) || 1;
      tx /= len;
      ty /= len;
      const nx = -ty;
      const ny = tx;
      const p = pts[i];
      top.push({ x: p.x + nx * p.w * 0.5, y: p.y + ny * p.w * 0.5 });
      bot.push({ x: p.x - nx * p.w * 0.5, y: p.y - ny * p.w * 0.5 });
    }
    const build = () => {
      ctx.beginPath();
      ctx.moveTo(top[0].x, top[0].y);
      for (let i = 1; i <= N; i++) ctx.lineTo(top[i].x, top[i].y);
      for (let i = N; i >= 0; i--) ctx.lineTo(bot[i].x, bot[i].y);
      ctx.closePath();
    };
    const grad = ctx.createLinearGradient(o.x, o.y, o.x + o.dx, o.y + o.dy);
    const cols = o.colors;
    for (let i = 0; i < cols.length; i++) grad.addColorStop(i / (cols.length - 1), cols[i]);
    ctx.save();
    if (o.glow) {
      ctx.shadowColor = o.glow;
      ctx.shadowBlur = o.glowBlur || 12;
    }
    build();
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.shadowBlur = 0;
    if (o.lw !== 0) {
      build();
      ctx.strokeStyle = o.outline || '#07131f';
      ctx.lineWidth = o.lw || 3;
      ctx.stroke();
    }
    if (o.highlight) {
      ctx.beginPath();
      for (let i = 0; i <= N; i++) {
        const s = pts[i].s;
        const x = lerp(top[i].x, bot[i].x, 0.24);
        const y = lerp(top[i].y, bot[i].y, 0.24);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
        if (s > 0.86) break;
      }
      ctx.strokeStyle = o.highlight;
      ctx.lineWidth = o.highlightWidth || 2;
      ctx.globalAlpha = o.highlightAlpha || 0.7;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    return { start: pts[0], end: pts[N], pts };
  }

  /* ------------------------------------------------------------------ */
  /*  骨架                                                               */
  /* ------------------------------------------------------------------ */

  const SKELETON = {
    soran: { torso: 58, upper: 28, fore: 28, thigh: 44, shin: 46, head: 25, headBase: 24 },
    hiyan: { torso: 52, upper: 26, fore: 26, thigh: 42, shin: 43, head: 24, headBase: 23 }
  };

  function limbChain(root, angles, l1, l2) {
    const j = { x: root.x + Math.sin(angles[0]) * l1, y: root.y + Math.cos(angles[0]) * l1 };
    const e = { x: j.x + Math.sin(angles[1]) * l2, y: j.y + Math.cos(angles[1]) * l2 };
    return { root, joint: j, end: e };
  }

  function makeRig(def, pose) {
    const d = SKELETON[def.id];
    const hip = { x: pose.hipX, y: pose.hipY };
    const s = Math.sin(pose.lean);
    const c = Math.cos(pose.lean);
    const neck = { x: hip.x + s * d.torso, y: hip.y - c * d.torso };
    const shoulderF = { x: hip.x + 5 * c + 51 * s, y: hip.y + 5 * s - 51 * c };
    const shoulderB = { x: hip.x - 7 * c + 51 * s, y: hip.y - 7 * s - 51 * c };
    const armF = limbChain(shoulderF, pose.armF, d.upper, d.fore);
    const armB = limbChain(shoulderB, pose.armB, d.upper, d.fore);
    const hipF = { x: hip.x + 3.5, y: hip.y + 1 };
    const hipB = { x: hip.x - 4, y: hip.y + 1 };
    const legF = limbChain(hipF, pose.legF, d.thigh, d.shin);
    const legB = limbChain(hipB, pose.legB, d.thigh, d.shin);
    const headRot = pose.lean * 0.35 + pose.headTilt;
    const head = {
      x: neck.x + Math.sin(headRot) * 3,
      y: neck.y - Math.cos(headRot) * d.headBase
    };
    return { def, d, hip, neck, shoulderF, shoulderB, armF, armB, legF, legB, head, headRot };
  }

  function rotAbout(x, y, ox, oy, a) {
    const c = Math.cos(a);
    const s = Math.sin(a);
    return { x: ox + (x - ox) * c - (y - oy) * s, y: oy + (x - ox) * s + (y - oy) * c };
  }

  /* ------------------------------------------------------------------ */
  /*  苍岚 · 岚影剑士                                                    */
  /* ------------------------------------------------------------------ */

  const SC = {
    outline: '#06111d',
    outlineSoft: '#0c2333',
    skin: '#f0c49e',
    skinBack: '#c89379',
    skinShade: '#cc9177',
    hair: '#d8eef1',
    hairLight: '#f5ffff',
    hairShade: '#8bb3bc',
    hairDark: '#5c8492',
    clothDark: '#0c2237',
    cloth: '#143a52',
    clothMid: '#1c4d67',
    clothLight: '#2b6a82',
    teal: '#2bd8cf',
    tealDark: '#0d7d8a',
    tealGlow: '#9bfff8',
    wrap: '#d8e9e8',
    wrapBack: '#9bb9c0',
    gold: '#e7c580',
    goldDark: '#8d692f',
    pants: '#101e31',
    pantsFront: '#1a3046',
    pantsBack: '#0b1626',
    boot: '#143349',
    bootBack: '#0b2031',
    steel: '#dcf7f8',
    steelDark: '#538c9e',
    eye: '#1fcdd0'
  };

  function drawSoranBlade(ctx, hand, angle, pose) {
    ctx.save();
    ctx.translate(hand.x, hand.y);
    ctx.rotate(Math.PI / 2 - angle);
    // 简洁刀柄：深青握把 + 单道青色缠带
    ctx.lineCap = 'round';
    line(ctx, { x: -21, y: 0 }, { x: 11, y: 0 }, SC.outline, 9.5);
    line(ctx, { x: -20, y: 0 }, { x: 11, y: 0 }, '#164456', 5);
    line(ctx, { x: -3, y: 0 }, { x: 4, y: 0 }, SC.teal, 3.5);
    // 护手：简化成干净的青金菱形
    ctx.beginPath();
    ctx.moveTo(11, -10);
    ctx.lineTo(19, -7);
    ctx.lineTo(21, 0);
    ctx.lineTo(19, 7);
    ctx.lineTo(11, 10);
    ctx.lineTo(14, 0);
    ctx.closePath();
    ctx.fillStyle = '#d9c486';
    ctx.fill();
    ctx.strokeStyle = SC.outline;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    // 刀身：清爽双色钢面，不加刃纹、铭文与装饰线
    const g = ctx.createLinearGradient(0, -6, 0, 6);
    g.addColorStop(0, '#f4ffff');
    g.addColorStop(0.58, '#c6e8ec');
    g.addColorStop(1, '#7fb5c4');
    ctx.beginPath();
    ctx.moveTo(20, -6.2);
    ctx.lineTo(104, -5.4);
    ctx.lineTo(137, 0);
    ctx.lineTo(108, 4.6);
    ctx.lineTo(20, 6);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = SC.outline;
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.restore();
  }

  function drawSoranLeg(ctx, leg, footA, front) {
    const pants = front ? SC.pantsFront : SC.pantsBack;
    const wrap = front ? SC.wrap : SC.wrapBack;
    const boot = front ? SC.boot : SC.bootBack;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // 轮廓
    line(ctx, leg.root, leg.joint, SC.outline, 29);
    line(ctx, leg.joint, leg.end, SC.outline, 22);
    // 裤腿
    line(ctx, leg.root, leg.joint, pants, 23);
    // 绑腿
    line(ctx, leg.joint, leg.end, wrap, 16);
    // 裤脚压住绑腿顶部
    const kx = lerp(leg.root.x, leg.joint.x, 0.9);
    const ky = lerp(leg.root.y, leg.joint.y, 0.9);
    line(ctx, { x: kx, y: ky }, { x: leg.joint.x, y: leg.joint.y + 1 }, pants, 20);
    // 靴子
    const toe = { x: leg.end.x + Math.sin(footA) * 17, y: leg.end.y + Math.cos(footA) * 17 };
    line(ctx, leg.end, toe, SC.outline, 22);
    line(ctx, { x: leg.end.x, y: leg.end.y - 0.5 }, { x: toe.x, y: toe.y - 0.5 }, boot, 15.5);
    // 唯一保留的靴口青色束带
    line(ctx, { x: leg.end.x - 3, y: leg.end.y - 6 }, { x: leg.end.x + 3, y: leg.end.y + 2 }, SC.tealDark, 3);
  }

  function drawSoranArm(ctx, arm, front) {
    const cloth = front ? SC.clothMid : SC.clothDark;
    const wrap = front ? SC.wrap : SC.wrapBack;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    line(ctx, arm.root, arm.joint, SC.outline, 25);
    line(ctx, arm.joint, arm.end, SC.outline, 22);
    line(ctx, arm.root, arm.joint, cloth, 19);
    line(ctx, arm.joint, arm.end, wrap, 16);
    // 肘部青色束环
    const dx = arm.joint.x - arm.root.x;
    const dy = arm.joint.y - arm.root.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    // 肘部一条青色束环即可，不再叠加护腕金边与碎高光
    line(ctx, { x: arm.joint.x - nx * 7, y: arm.joint.y - ny * 7 }, { x: arm.joint.x + nx * 7, y: arm.joint.y + ny * 7 }, front ? SC.tealDark : SC.tealDark, 5);
    line(ctx, { x: arm.joint.x - nx * 7, y: arm.joint.y - ny * 7 }, { x: arm.joint.x + nx * 7, y: arm.joint.y + ny * 7 }, SC.teal, 2.2);
  }

  function drawSoranScarfTail(ctx, rig, pose, time) {
    const flow = clamp(pose.flow == null ? 0.25 : pose.flow, 0, 1.9);
    const anchor = { x: rig.neck.x - 7, y: rig.neck.y + 5 };
    // 单层围巾：用完整大色块与一条亮边表现风感，去掉暗色叠层
    drawRibbon(ctx, {
      x: anchor.x,
      y: anchor.y,
      dx: -(39 + flow * 78),
      dy: 68 - flow * 70,
      w0: 19,
      w1: 1.6,
      waveAmp: 4 + flow * 5,
      waveFreq: 6.1,
      phase: time * (4.3 + flow * 4.8) + 0.15,
      colors: ['#0e8792', '#22cfc4', '#7af3e7'],
      outline: '#062c3b',
      lw: 3,
      highlight: 'rgba(224,255,251,.7)',
      highlightWidth: 2,
      glow: flow > 0.9 ? 'rgba(54,235,222,.3)' : null,
      glowBlur: 10
    });
  }

  function drawSoranHairTail(ctx, rig, pose, time) {
    const flow = clamp(pose.flow == null ? 0.25 : pose.flow, 0, 1.9);
    const anchor = rotAbout(rig.head.x - 5, rig.head.y - 19, rig.head.x, rig.head.y, rig.headRot);
    // 单束银色高马尾：去掉暗色底层，只用银蓝渐变与一条高光
    drawRibbon(ctx, {
      x: anchor.x,
      y: anchor.y,
      dx: -(46 + flow * 38),
      dy: 72 - flow * 41,
      w0: 14,
      w1: 1.1,
      waveAmp: 3 + flow * 4,
      waveFreq: 5.2,
      phase: time * (3.5 + flow * 4.1) + 0.9,
      colors: [SC.hairShade, SC.hair, SC.hairLight],
      outline: '#102432',
      lw: 2.8,
      highlight: 'rgba(255,255,255,.62)',
      highlightWidth: 2
    });
    // 束发环
    ctx.save();
    ctx.translate(anchor.x, anchor.y);
    ctx.rotate(rig.headRot - 0.64);
    ctx.beginPath();
    ctx.roundRect(-4.5, -8, 9, 16, 3);
    ctx.fillStyle = SC.teal;
    ctx.fill();
    ctx.strokeStyle = SC.outline;
    ctx.lineWidth = 2.2;
    ctx.stroke();
    line(ctx, { x: -1.5, y: -6 }, { x: -1.5, y: 5 }, '#bafff8', 1.6);
    ctx.restore();
  }

  function drawSoranCoattails(ctx, rig, pose, time) {
    const flow = clamp(pose.flow == null ? 0.25 : pose.flow, 0, 1.9);
    const wave = Math.sin(time * (4.5 + flow * 2.2) + 0.7) * (3 + flow * 3);
    ctx.save();
    ctx.translate(rig.hip.x, rig.hip.y);
    ctx.rotate(pose.lean);
    // 后摆
    const tipX = -30 - flow * 30 + wave;
    const tipY = 62 - flow * 40 + Math.abs(wave) * 0.25;
    ctx.beginPath();
    ctx.moveTo(-13, -3);
    ctx.quadraticCurveTo(-25 - flow * 8, 10, tipX, tipY);
    ctx.quadraticCurveTo(-25 - flow * 9, tipY * 0.65 + 4, -10 + wave * 0.1, 20);
    ctx.lineTo(1, 4);
    ctx.closePath();
    ctx.fillStyle = SC.clothDark;
    ctx.fill();
    ctx.strokeStyle = SC.outline;
    ctx.lineWidth = 3.2;
    ctx.stroke();
    // 青色滚边
    ctx.beginPath();
    ctx.moveTo(-14, 4);
    ctx.quadraticCurveTo(-26 - flow * 8, 18, tipX + 3, tipY - 2);
    ctx.strokeStyle = SC.tealDark;
    ctx.lineWidth = 2.5;
    ctx.globalAlpha = 0.8;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function drawSoranTorso(ctx, rig, pose, time) {
    ctx.save();
    ctx.translate(rig.hip.x, rig.hip.y);
    ctx.rotate(pose.lean);
    // 躯干底形
    ctx.beginPath();
    ctx.moveTo(-15, 6);
    ctx.quadraticCurveTo(-20, -20, -20, -38);
    ctx.quadraticCurveTo(-20, -54, -11, -62);
    ctx.lineTo(11, -62);
    ctx.quadraticCurveTo(22, -52, 21, -35);
    ctx.quadraticCurveTo(17, -14, 15, 6);
    ctx.closePath();
    const g = ctx.createLinearGradient(-20, -60, 18, 5);
    g.addColorStop(0, SC.cloth);
    g.addColorStop(0.55, SC.clothMid);
    g.addColorStop(1, '#0c263c');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = SC.outline;
    ctx.lineWidth = 3.4;
    ctx.stroke();
    // 前襟浅色交领
    ctx.beginPath();
    ctx.moveTo(2, -62);
    ctx.lineTo(12, -62);
    ctx.quadraticCurveTo(7, -44, -1, -29);
    ctx.quadraticCurveTo(3, -15, 9, 4);
    ctx.lineTo(2, 5);
    ctx.quadraticCurveTo(-9, -13, -7, -28);
    ctx.quadraticCurveTo(-1, -46, 2, -62);
    ctx.closePath();
    const lg = ctx.createLinearGradient(0, -60, 0, 4);
    lg.addColorStop(0, '#eefafa');
    lg.addColorStop(1, '#b9d6d8');
    ctx.fillStyle = lg;
    ctx.fill();
    ctx.strokeStyle = SC.outlineSoft;
    ctx.lineWidth = 2;
    ctx.stroke();
    // 青色内领
    ctx.beginPath();
    ctx.moveTo(12, -62);
    ctx.lineTo(17, -60);
    ctx.quadraticCurveTo(9, -39, 1, -26);
    ctx.lineTo(5, -22);
    ctx.quadraticCurveTo(15, -38, 19, -53);
    ctx.closePath();
    ctx.fillStyle = SC.tealDark;
    ctx.fill();
    ctx.strokeStyle = SC.outline;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    // 腰间束带
    ctx.beginPath();
    ctx.roundRect(-17, -5, 34, 13, 3);
    const bg = ctx.createLinearGradient(0, -5, 0, 8);
    bg.addColorStop(0, '#1a8f9b');
    bg.addColorStop(0.5, '#0f6978');
    bg.addColorStop(1, '#0b4d5e');
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = SC.outline;
    ctx.lineWidth = 2.6;
    ctx.stroke();
    line(ctx, { x: -14, y: -2 }, { x: 14, y: -2 }, 'rgba(127,237,228,.75)', 1.7);
    // 风纹腰扣
    ctx.save();
    ctx.translate(8, 1.5);
    ctx.rotate(Math.PI / 4);
    poly(ctx, [[-4.8, 0], [0, -4.8], [4.8, 0], [0, 4.8]], SC.gold, SC.outline, 1.8);
    ctx.restore();
    ctx.restore();
  }

  function drawSoranPauldron(ctx, rig, pose) {
    ctx.save();
    ctx.translate(rig.shoulderF.x, rig.shoulderF.y);
    ctx.rotate(pose.lean);
    ctx.beginPath();
    ctx.moveTo(-14, -3);
    ctx.quadraticCurveTo(-11, -15, 3, -16);
    ctx.quadraticCurveTo(18, -15, 21, -6);
    ctx.lineTo(18, 6);
    ctx.quadraticCurveTo(10, 13, 0, 9);
    ctx.lineTo(-10, 4);
    ctx.closePath();
    const g = ctx.createLinearGradient(-8, -16, 12, 12);
    g.addColorStop(0, '#2e6b80');
    g.addColorStop(0.5, '#1b4d64');
    g.addColorStop(1, '#0e2c43');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = SC.outline;
    ctx.lineWidth = 2.8;
    ctx.stroke();
    // 甲片高光
    ctx.beginPath();
    ctx.moveTo(-9, -4);
    ctx.quadraticCurveTo(-5, -11, 4, -12);
    ctx.strokeStyle = '#6bd1d0';
    ctx.lineWidth = 2.3;
    ctx.globalAlpha = 0.85;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function drawSoranScarfCollar(ctx, rig, pose, time) {
    ctx.save();
    ctx.translate(rig.neck.x, rig.neck.y + 4);
    ctx.rotate(pose.lean * 0.7);
    ctx.beginPath();
    ctx.moveTo(-18, 1);
    ctx.quadraticCurveTo(-14, -9, 1, -8);
    ctx.quadraticCurveTo(15, -7, 20, 1);
    ctx.quadraticCurveTo(15, 10, 1, 10);
    ctx.quadraticCurveTo(-14, 10, -18, 1);
    ctx.closePath();
    const g = ctx.createLinearGradient(-16, -8, 16, 10);
    g.addColorStop(0, '#0f7f8d');
    g.addColorStop(0.55, '#23bfba');
    g.addColorStop(1, '#138f9a');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = SC.outline;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-12, -2);
    ctx.quadraticCurveTo(0, -7, 14, -2);
    ctx.strokeStyle = 'rgba(169,255,247,.8)';
    ctx.lineWidth = 2;
    ctx.stroke();
    // 围巾结
    ctx.save();
    ctx.translate(-14, 3);
    ctx.rotate(-0.25);
    ell(ctx, 0, 0, 5.6, 6.2, '#1fc7bf', SC.outline, 2.2);
    ctx.restore();
    ctx.restore();
  }

  function drawSoranHead(ctx, rig, pose, time) {
    const hx = rig.head.x;
    const hy = rig.head.y;
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(rig.headRot);
    // 颈部
    ctx.beginPath();
    ctx.moveTo(-4, 14);
    ctx.lineTo(-3, 29);
    ctx.lineTo(10, 29);
    ctx.lineTo(9, 15);
    ctx.closePath();
    ctx.fillStyle = SC.skinShade;
    ctx.fill();
    ctx.strokeStyle = SC.outline;
    ctx.lineWidth = 2.6;
    ctx.stroke();
    // 后层尖发
    ctx.beginPath();
    ctx.moveTo(-16, -17);
    ctx.lineTo(-33, -23);
    ctx.lineTo(-23, -11);
    ctx.lineTo(-37, -6);
    ctx.lineTo(-24, 0);
    ctx.lineTo(-33, 10);
    ctx.lineTo(-19, 9);
    ctx.lineTo(-15, 15);
    ctx.closePath();
    ctx.fillStyle = SC.hairDark;
    ctx.fill();
    ctx.strokeStyle = '#102432';
    ctx.lineWidth = 2.8;
    ctx.stroke();
    // 耳
    ell(ctx, -8, 4, 5.5, 7.5, SC.skinShade, '#4d2b28', 2.4, -0.15);
    ctx.beginPath();
    ctx.arc(-8, 4, 3, 0.2, 1.8);
    ctx.strokeStyle = '#8e5d50';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // 面部
    ctx.beginPath();
    ctx.moveTo(-16, -9);
    ctx.bezierCurveTo(-18, -25, -5, -29, 6, -27);
    ctx.bezierCurveTo(18, -27, 25, -17, 25, -5);
    ctx.bezierCurveTo(25, 4, 23, 10, 19, 15);
    ctx.quadraticCurveTo(15, 23, 7, 24);
    ctx.quadraticCurveTo(-4, 22, -12, 12);
    ctx.quadraticCurveTo(-17, 5, -16, -9);
    ctx.closePath();
    const fg = ctx.createLinearGradient(-12, -22, 22, 20);
    fg.addColorStop(0, '#f8d8b5');
    fg.addColorStop(0.55, SC.skin);
    fg.addColorStop(1, '#dca685');
    ctx.fillStyle = fg;
    ctx.fill();
    ctx.strokeStyle = '#3a2021';
    ctx.lineWidth = 3;
    ctx.stroke();
    // 下颌阴影
    ctx.beginPath();
    ctx.moveTo(-10, 13);
    ctx.quadraticCurveTo(1, 22, 13, 18);
    ctx.strokeStyle = 'rgba(155,92,79,.42)';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    // 眼睛
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(8, -2.5);
    ctx.quadraticCurveTo(15, -8, 23, -4);
    ctx.quadraticCurveTo(18, 3.5, 10, 2.2);
    ctx.closePath();
    ctx.fillStyle = '#f7fffe';
    ctx.fill();
    ctx.strokeStyle = '#182b38';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // 虹膜
    ctx.beginPath();
    ctx.ellipse(16.5, -2, 4.2, 4.9, 0, 0, TAU);
    const ig = ctx.createLinearGradient(0, -7, 0, 3);
    ig.addColorStop(0, '#087d8c');
    ig.addColorStop(0.55, '#18c7cc');
    ig.addColorStop(1, '#a3fff8');
    ctx.fillStyle = ig;
    ctx.fill();
    ctx.strokeStyle = '#083b46';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ell(ctx, 16.8, -2, 1.8, 3, '#052531');
    ell(ctx, 15.2, -4.2, 1.35, 1.35, '#ffffff');
    // 上眼线
    ctx.beginPath();
    ctx.moveTo(6, -3.2);
    ctx.quadraticCurveTo(15, -9.5, 24.5, -4.7);
    ctx.strokeStyle = '#122534';
    ctx.lineWidth = 3;
    ctx.stroke();
    // 眼尾
    ctx.beginPath();
    ctx.moveTo(8, -4.5);
    ctx.lineTo(4.8, -6.2);
    ctx.strokeStyle = '#122534';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
    // 眉毛
    ctx.beginPath();
    ctx.moveTo(5.5, -11);
    ctx.quadraticCurveTo(14, -14.5, 23, -11);
    ctx.strokeStyle = '#6d929d';
    ctx.lineWidth = 2.7;
    ctx.stroke();
    // 鼻与嘴
    ctx.beginPath();
    ctx.moveTo(24, 2.5);
    ctx.quadraticCurveTo(27, 6, 22.5, 7.5);
    ctx.strokeStyle = '#935f54';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(12, 14);
    ctx.quadraticCurveTo(17, 16, 22, 13);
    ctx.strokeStyle = '#6e3c3a';
    ctx.lineWidth = 2.3;
    ctx.stroke();
    // 额边发丝阴影
    ctx.beginPath();
    ctx.moveTo(-12, -12);
    ctx.lineTo(-5, -17);
    ctx.lineTo(1, -10);
    ctx.closePath();
    ctx.fillStyle = 'rgba(181,116,98,.3)';
    ctx.fill();
    // 前发：顶部翘起的银色尖发
    const spikeFill = () => {
      const hg = ctx.createLinearGradient(-12, -42, 14, -15);
      hg.addColorStop(0, SC.hairLight);
      hg.addColorStop(0.55, SC.hair);
      hg.addColorStop(1, SC.hairShade);
      return hg;
    };
    // 后上方翘发
    ctx.beginPath();
    ctx.moveTo(-16, -19);
    ctx.lineTo(-32, -33);
    ctx.lineTo(-11, -28);
    ctx.closePath();
    ctx.fillStyle = SC.hairShade;
    ctx.fill();
    ctx.strokeStyle = '#102432';
    ctx.lineWidth = 2.8;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-9, -24);
    ctx.lineTo(-3, -42);
    ctx.lineTo(4, -28);
    ctx.closePath();
    ctx.fillStyle = SC.hair;
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(5, -26);
    ctx.lineTo(17, -40);
    ctx.lineTo(16, -25);
    ctx.closePath();
    ctx.fillStyle = SC.hairLight;
    ctx.fill();
    ctx.stroke();
    // 主发顶
    ctx.beginPath();
    ctx.moveTo(-21, -4);
    ctx.quadraticCurveTo(-25, -19, -12, -28);
    ctx.quadraticCurveTo(1, -36, 16, -28);
    ctx.quadraticCurveTo(26, -22, 27, -12);
    ctx.lineTo(23, -8);
    ctx.lineTo(17, -14);
    ctx.lineTo(11, -8);
    ctx.lineTo(7, -15);
    ctx.lineTo(1, -9);
    ctx.lineTo(-4, -15);
    ctx.lineTo(-10, -7);
    ctx.lineTo(-15, -12);
    ctx.lineTo(-19, -4);
    ctx.closePath();
    ctx.fillStyle = spikeFill();
    ctx.fill();
    ctx.strokeStyle = '#102432';
    ctx.lineWidth = 3;
    ctx.stroke();
    // 发丝高光
    ctx.beginPath();
    ctx.moveTo(-12, -24);
    ctx.quadraticCurveTo(0, -31, 14, -25);
    ctx.strokeStyle = 'rgba(255,255,255,.85)';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-4, -23);
    ctx.quadraticCurveTo(5, -27, 14, -22);
    ctx.strokeStyle = 'rgba(104,160,173,.55)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-9, -13);
    ctx.lineTo(-7, -6);
    ctx.moveTo(9, -20);
    ctx.lineTo(11, -12);
    ctx.strokeStyle = 'rgba(92,138,150,.6)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // 耳侧鬓角
    ctx.beginPath();
    ctx.moveTo(-4, -9);
    ctx.quadraticCurveTo(-2, 0, 1, 7);
    ctx.lineTo(-4, 3);
    ctx.lineTo(-8, 8);
    ctx.quadraticCurveTo(-7, -2, -9, -9);
    ctx.closePath();
    ctx.fillStyle = SC.hair;
    ctx.fill();
    ctx.strokeStyle = '#102432';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.restore();
  }

  function drawSoranFist(ctx, arm, pose, time) {
    const hand = arm.end;
    const a = pose.armF[1];
    ctx.save();
    ctx.translate(hand.x, hand.y);
    ctx.rotate(Math.PI / 2 - a);
    // 手掌
    ell(ctx, 3, 0, 9.5, 8, SC.skin, '#2b1d20', 2.7);
    // 手套背甲
    ctx.beginPath();
    ctx.moveTo(-5, -7);
    ctx.lineTo(6, -8);
    ctx.lineTo(10, -2);
    ctx.lineTo(8, 4);
    ctx.lineTo(-4, 4);
    ctx.closePath();
    ctx.fillStyle = SC.clothMid;
    ctx.fill();
    ctx.strokeStyle = SC.outline;
    ctx.lineWidth = 2.2;
    ctx.stroke();
    line(ctx, { x: -1, y: -4 }, { x: 5, y: -4.5 }, SC.teal, 1.8);
    // 指节
    ctx.beginPath();
    ctx.moveTo(4, 3);
    ctx.quadraticCurveTo(9, 3, 11, 0);
    ctx.strokeStyle = '#b98069';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }

  function drawSoran(ctx, rig, pose, time, ent) {
    // 背后层次
    drawSoranScarfTail(ctx, rig, pose, time);
    drawSoranHairTail(ctx, rig, pose, time);
    drawSoranCoattails(ctx, rig, pose, time);
    // 后腿、后臂
    drawSoranLeg(ctx, rig.legB, pose.footB, false);
    drawSoranArm(ctx, rig.armB, false);
    // 躯干
    drawSoranTorso(ctx, rig, pose, time);
    // 前腿、围巾
    drawSoranLeg(ctx, rig.legF, pose.footF, true);
    drawSoranScarfCollar(ctx, rig, pose, time);
    // 头部
    drawSoranHead(ctx, rig, pose, time);
    // 剑与持剑手
    drawSoranBlade(ctx, rig.armF.end, pose.blade, pose);
    drawSoranArm(ctx, rig.armF, true);
    drawSoranFist(ctx, rig.armF, pose, time);
    // 肩甲压在前臂之上
    drawSoranPauldron(ctx, rig, pose);
  }

  /* ------------------------------------------------------------------ */
  /*  绯焰 · 绯炎拳忍                                                    */
  /* ------------------------------------------------------------------ */

  const HC = {
    outline: '#230b19',
    outlineSoft: '#421322',
    skin: '#f5c9a6',
    skinLight: '#ffe0be',
    skinBack: '#d79f88',
    skinShade: '#c78875',
    hair: '#35142d',
    hairMid: '#5c1a36',
    hairHi: '#9b2848',
    hairTip: '#ff7342',
    hairLine: '#1b0918',
    top: '#bc2641',
    topLight: '#e54752',
    topDark: '#74192f',
    black: '#241323',
    blackLight: '#3d1c32',
    gold: '#f2c35d',
    goldLight: '#ffe6a3',
    goldDark: '#9b6528',
    wrap: '#f1d5b9',
    wrapBack: '#c9a18e',
    boot: '#281526',
    bootBack: '#170d1b',
    glove: '#2b1424',
    eye: '#ffaf35',
    ember: '#ff8a3d',
    flame: '#ffd468'
  };

  function drawHiyanArm(ctx, arm, front, pose, time) {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // 轮廓
    line(ctx, arm.root, arm.joint, HC.outline, 25);
    line(ctx, arm.joint, arm.end, HC.outline, 22);
    // 上臂肌肤
    line(ctx, arm.root, arm.joint, front ? HC.skin : HC.skinBack, 18.5);
    // 绷带前臂
    line(ctx, arm.joint, arm.end, front ? HC.wrap : HC.wrapBack, 15);
    const dx = arm.end.x - arm.joint.x;
    const dy = arm.end.y - arm.joint.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    // 简洁绷带：只保留一道斜向缠绕线
    ctx.strokeStyle = front ? '#b18573' : '#8f6c66';
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = front ? 0.68 : 0.38;
    for (let i = 0; i < 1; i++) {
      const p = 0.5;
      const cx = arm.joint.x + dx * p;
      const cy = arm.joint.y + dy * p;
      ctx.beginPath();
      ctx.moveTo(cx + nx * 6.5 + dx / len * 2.2, cy + ny * 6.5 + dy / len * 2.2);
      ctx.lineTo(cx - nx * 6.5 - dx / len * 2.2, cy - ny * 6.5 - dy / len * 2.2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // 护腕金边
    const wx = lerp(arm.joint.x, arm.end.x, 0.2);
    const wy = lerp(arm.joint.y, arm.end.y, 0.2);
    line(ctx, { x: wx - nx * 7.5, y: wy - ny * 7.5 }, { x: wx + nx * 7.5, y: wy + ny * 7.5 }, front ? HC.gold : HC.goldDark, 3.8);
  }

  function drawHiyanFist(ctx, arm, front, pose, time) {
    const hand = arm.end;
    const st = pose || {};
    const blaze = clamp(st.blaze == null ? 0.15 : st.blaze, 0, 2);
    const pulse = 1 + Math.sin(time * 13 + (front ? 0 : 1.2)) * 0.08;
    ctx.save();
    ctx.translate(hand.x, hand.y);
    // 火焰光晕
    if (blaze > 0.05) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const gr = ctx.createRadialGradient(0, 0, 2, 0, 0, (21 + blaze * 15) * pulse);
      gr.addColorStop(0, `rgba(255,230,160,${Math.min(0.52, 0.16 + blaze * 0.2)})`);
      gr.addColorStop(0.4, `rgba(255,132,60,${Math.min(0.32, 0.08 + blaze * 0.15)})`);
      gr.addColorStop(1, 'rgba(255,90,30,0)');
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.arc(0, 0, (21 + blaze * 15) * pulse, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    // 手套
    ell(ctx, 1.5, 0, 10.4, 9.6, front ? HC.glove : '#21101e', HC.outline, 2.7);
    // 绷带掌心
    ctx.beginPath();
    ctx.ellipse(3, 0.8, 6.4, 6.9, 0, -0.8, 1.9);
    ctx.strokeStyle = front ? HC.wrap : HC.wrapBack;
    ctx.lineWidth = 3.2;
    ctx.stroke();
    // 金色指虎护片
    ctx.beginPath();
    ctx.moveTo(3.8, -8.8);
    ctx.quadraticCurveTo(9.6, -7.4, 11.2, -1.4);
    ctx.strokeStyle = front ? HC.gold : HC.goldDark;
    ctx.lineWidth = 2.8;
    ctx.stroke();
    // 火星
    if (blaze > 0.5 && front) {
      ctx.fillStyle = '#ffe6a8';
      for (let i = 0; i < 2; i++) {
        const a = time * 5.2 + i * 2.1;
        const r = 14 + blaze * 5 + Math.sin(time * 9 + i) * 3;
        ell(ctx, Math.cos(a) * r + 3, Math.sin(a) * r * 0.7 - 4, 1.5 + (i % 2), 1.5 + (i % 2), '#ffd276');
      }
    }
    ctx.restore();
  }

  function drawHiyanLeg(ctx, leg, footA, front) {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // 轮廓
    line(ctx, leg.root, leg.joint, HC.outline, 23.5);
    line(ctx, leg.joint, leg.end, HC.outline, 22);
    // 大腿
    line(ctx, leg.root, leg.joint, front ? HC.skin : HC.skinBack, 17);
    // 长靴
    line(ctx, leg.joint, leg.end, front ? HC.boot : HC.bootBack, 16.5);
    const dx = leg.end.x - leg.joint.x;
    const dy = leg.end.y - leg.joint.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    // 只保留靴口金边，去掉红边、靴面红纹、金靴尖与脚踝金环等碎装饰
    line(ctx, { x: leg.joint.x + dx / len * 4 - nx * 8, y: leg.joint.y + dy / len * 4 - ny * 8 }, { x: leg.joint.x + dx / len * 4 + nx * 8, y: leg.joint.y + dy / len * 4 + ny * 8 }, front ? HC.gold : HC.goldDark, 4);
    // 足部
    const toe = { x: leg.end.x + Math.sin(footA) * 16.5, y: leg.end.y + Math.cos(footA) * 16.5 };
    line(ctx, leg.end, toe, HC.outline, 21);
    line(ctx, leg.end, toe, front ? HC.boot : HC.bootBack, 15);
  }

  function drawHiyanTails(ctx, rig, pose, time) {
    const flow = clamp(pose.flow == null ? 0.3 : pose.flow, 0, 1.9);
    const anchor = { x: rig.hip.x - 9, y: rig.hip.y + 1 };
    // 单条赤红长摆：去掉金色叠层，保留干净的绯红到橙金渐变
    drawRibbon(ctx, {
      x: anchor.x,
      y: anchor.y,
      dx: -(43 + flow * 60),
      dy: 76 - flow * 56,
      w0: 18,
      w1: 1.3,
      waveAmp: 4.5 + flow * 5,
      waveFreq: 6.1,
      phase: time * (4.3 + flow * 3.9) + 0.4,
      colors: ['#781a35', '#c12a45', '#f26b4d', '#ffb160'],
      outline: HC.outline,
      lw: 3,
      highlight: 'rgba(255,205,150,.58)',
      highlightWidth: 1.8,
      glow: flow > 1.1 ? 'rgba(255,110,62,.22)' : null,
      glowBlur: 9
    });
  }

  function drawHiyanHairTail(ctx, rig, pose, time) {
    const flow = clamp(pose.flow == null ? 0.3 : pose.flow, 0, 1.9);
    const anchor = rotAbout(rig.head.x - 6, rig.head.y - 21, rig.head.x, rig.head.y, rig.headRot);
    // 单束绯红渐变高马尾：去掉暗色叠层与细小挑染线
    drawRibbon(ctx, {
      x: anchor.x,
      y: anchor.y,
      dx: -(48 + flow * 38),
      dy: 90 - flow * 61,
      w0: 17,
      w1: 1.6,
      waveAmp: 4 + flow * 4,
      waveFreq: 5.1,
      phase: time * (3.9 + flow * 3.8) + 0.8,
      colors: ['#3a1830', HC.hairMid, '#a52b48', '#ff7d4d'],
      outline: HC.hairLine,
      lw: 2.9,
      highlight: 'rgba(255,154,132,.45)',
      highlightWidth: 2
    });
    // 金色发环
    ctx.save();
    ctx.translate(anchor.x, anchor.y);
    ctx.rotate(rig.headRot - 0.72);
    ctx.beginPath();
    ctx.roundRect(-4, -8, 8, 16, 2.5);
    ctx.fillStyle = HC.gold;
    ctx.fill();
    ctx.strokeStyle = HC.hairLine;
    ctx.lineWidth = 2.1;
    ctx.stroke();
    line(ctx, { x: -1, y: -5.5 }, { x: -1, y: 5 }, HC.goldLight, 1.6);
    ctx.restore();
  }

  function drawHiyanTorso(ctx, rig, pose, time) {
    const flow = clamp(pose.flow == null ? 0.3 : pose.flow, 0, 1.9);
    ctx.save();
    ctx.translate(rig.hip.x, rig.hip.y);
    ctx.rotate(pose.lean);
    // 贴身赤红上衣
    ctx.beginPath();
    ctx.moveTo(-12, 5);
    ctx.quadraticCurveTo(-16, -13, -16, -29);
    ctx.quadraticCurveTo(-17, -45, -10, -55);
    ctx.lineTo(7, -56);
    ctx.quadraticCurveTo(18, -48, 17, -32);
    ctx.quadraticCurveTo(15, -14, 12, 5);
    ctx.closePath();
    const g = ctx.createLinearGradient(-17, -52, 15, 5);
    g.addColorStop(0, HC.topDark);
    g.addColorStop(0.42, HC.top);
    g.addColorStop(0.8, HC.topLight);
    g.addColorStop(1, '#9d1e39');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = HC.outline;
    ctx.lineWidth = 3.2;
    ctx.stroke();
    // 黑色交叠胸襟
    ctx.beginPath();
    ctx.moveTo(1, -56);
    ctx.lineTo(10, -56);
    ctx.quadraticCurveTo(10, -38, 4, -22);
    ctx.quadraticCurveTo(0, -10, 7, 4);
    ctx.lineTo(0, 5);
    ctx.quadraticCurveTo(-8, -10, -3, -25);
    ctx.quadraticCurveTo(2, -42, 1, -56);
    ctx.closePath();
    ctx.fillStyle = HC.black;
    ctx.fill();
    ctx.strokeStyle = HC.outline;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    // 金线
    ctx.beginPath();
    ctx.moveTo(9, -54);
    ctx.quadraticCurveTo(8, -38, 2, -22);
    ctx.quadraticCurveTo(-1, -10, 5, 3);
    ctx.strokeStyle = HC.gold;
    ctx.lineWidth = 2;
    ctx.stroke();
    // 高领
    ctx.beginPath();
    ctx.moveTo(1, -58);
    ctx.lineTo(9, -57);
    ctx.lineTo(10, -64);
    ctx.lineTo(3, -65);
    ctx.closePath();
    ctx.fillStyle = HC.black;
    ctx.fill();
    ctx.strokeStyle = HC.outline;
    ctx.lineWidth = 2;
    ctx.stroke();
    // 金色腰封
    ctx.beginPath();
    ctx.roundRect(-14, -7, 28, 14, 3);
    const bg = ctx.createLinearGradient(0, -7, 0, 7);
    bg.addColorStop(0, HC.goldLight);
    bg.addColorStop(0.45, HC.gold);
    bg.addColorStop(1, HC.goldDark);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = HC.outline;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    // 前摆：赤红开衩下摆
    const sway = Math.sin(time * 5.2 + 0.8) * (2 + flow * 2.4);
    ctx.beginPath();
    ctx.moveTo(-2, 5);
    ctx.quadraticCurveTo(11, 7, 15, 5);
    ctx.quadraticCurveTo(17 + flow * 6, 26, 24 + swell(flow) + sway, 49 - flow * 26);
    ctx.quadraticCurveTo(12, 43 - flow * 8, 7, 51 - flow * 30);
    ctx.quadraticCurveTo(5, 26, -2, 5);
    ctx.closePath();
    ctx.fillStyle = HC.top;
    ctx.fill();
    ctx.strokeStyle = HC.outline;
    ctx.lineWidth = 2.8;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(13, 9);
    ctx.quadraticCurveTo(17, 25, 23 + swell(flow) + sway, 44 - flow * 25);
    ctx.strokeStyle = HC.gold;
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.restore();
  }

  function swell(v) {
    return v * 9;
  }

  function drawHiyanHead(ctx, rig, pose, time) {
    ctx.save();
    ctx.translate(rig.head.x, rig.head.y);
    ctx.rotate(rig.headRot);
    // 颈部
    ctx.beginPath();
    ctx.moveTo(-4, 13);
    ctx.lineTo(-3, 25);
    ctx.lineTo(8, 25);
    ctx.lineTo(8, 15);
    ctx.closePath();
    ctx.fillStyle = HC.skinShade;
    ctx.fill();
    ctx.strokeStyle = HC.outline;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    // 后发底
    ctx.beginPath();
    ctx.moveTo(-16, -17);
    ctx.lineTo(-30, -24);
    ctx.lineTo(-22, -10);
    ctx.lineTo(-32, -3);
    ctx.lineTo(-23, 1);
    ctx.lineTo(-28, 13);
    ctx.lineTo(-16, 12);
    ctx.lineTo(-11, 20);
    ctx.closePath();
    ctx.fillStyle = HC.hairMid;
    ctx.fill();
    ctx.strokeStyle = HC.hairLine;
    ctx.lineWidth = 2.7;
    ctx.stroke();
    // 耳
    ell(ctx, -8, 4, 5, 7, HC.skinShade, '#5e2e2e', 2.3, -0.16);
    ell(ctx, -8.4, 4.4, 1.6, 3.1, '#b97f71');
    // 面部
    ctx.beginPath();
    ctx.moveTo(-16, -8);
    ctx.bezierCurveTo(-18, -24, -4, -28, 7, -26);
    ctx.bezierCurveTo(20, -25, 25, -14, 25, -3);
    ctx.bezierCurveTo(25, 6, 23, 12, 18, 18);
    ctx.quadraticCurveTo(12, 25, 4, 23);
    ctx.quadraticCurveTo(-8, 18, -13, 10);
    ctx.quadraticCurveTo(-17, 3, -16, -8);
    ctx.closePath();
    const fg = ctx.createLinearGradient(-12, -22, 24, 20);
    fg.addColorStop(0, '#ffe0c1');
    fg.addColorStop(0.5, HC.skin);
    fg.addColorStop(1, '#e3aa8f');
    ctx.fillStyle = fg;
    ctx.fill();
    ctx.strokeStyle = '#432024';
    ctx.lineWidth = 2.9;
    ctx.stroke();
    // 眼睛：琥珀色大眼
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(7, -2.5);
    ctx.quadraticCurveTo(15, -9.4, 24.5, -4.2);
    ctx.quadraticCurveTo(19.5, 4.6, 10.5, 2.8);
    ctx.closePath();
    const wg = ctx.createLinearGradient(0, -8, 0, 4);
    wg.addColorStop(0, '#fffdf4');
    wg.addColorStop(1, '#e9e1d8');
    ctx.fillStyle = wg;
    ctx.fill();
    ctx.strokeStyle = '#34121c';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // 虹膜
    ctx.beginPath();
    ctx.ellipse(16.7, -2.1, 4.9, 5.5, 0.06, 0, TAU);
    const ig = ctx.createLinearGradient(0, -8, 0, 4);
    ig.addColorStop(0, '#8d2c17');
    ig.addColorStop(0.38, '#e66c25');
    ig.addColorStop(0.75, '#ffc245');
    ig.addColorStop(1, '#fff0a3');
    ctx.fillStyle = ig;
    ctx.fill();
    ctx.strokeStyle = '#4e1b16';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ell(ctx, 17.1, -2.2, 2, 3.4, '#341018');
    ell(ctx, 15.2, -4.6, 1.6, 1.6, '#ffffff');
    ell(ctx, 19.2, 0.3, 1, 1, 'rgba(255,245,190,.9)');
    // 眼线睫毛
    ctx.beginPath();
    ctx.moveTo(5.5, -3);
    ctx.quadraticCurveTo(15, -10.4, 25.6, -5.2);
    ctx.strokeStyle = '#28101a';
    ctx.lineWidth = 3.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(7.4, -4.8);
    ctx.lineTo(3.5, -7.2);
    ctx.strokeStyle = '#28101a';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(12, 3.2);
    ctx.quadraticCurveTo(18, 5.4, 23.4, 0.2);
    ctx.strokeStyle = 'rgba(61,24,31,.6)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
    // 英气眉
    ctx.beginPath();
    ctx.moveTo(5.5, -11.5);
    ctx.quadraticCurveTo(15, -15.5, 24.5, -11);
    ctx.strokeStyle = '#4a1b2c';
    ctx.lineWidth = 2.9;
    ctx.stroke();
    // 鼻、唇
    ctx.beginPath();
    ctx.moveTo(24, 3);
    ctx.quadraticCurveTo(26.5, 6.3, 22.7, 7.2);
    ctx.strokeStyle = '#9c635b';
    ctx.lineWidth = 1.7;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(12.5, 14.2);
    ctx.quadraticCurveTo(17, 16.6, 22, 13.2);
    ctx.quadraticCurveTo(18, 17.6, 13.5, 16.2);
    ctx.closePath();
    ctx.fillStyle = '#c95b62';
    ctx.fill();
    ctx.strokeStyle = '#783b43';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    // 刘海前发
    // 顶部发束与侧边飘绺
    ctx.beginPath();
    ctx.moveTo(-22, -5);
    ctx.quadraticCurveTo(-28, -22, -12, -31);
    ctx.quadraticCurveTo(4, -37, 18, -29);
    ctx.quadraticCurveTo(27, -22, 28, -11);
    ctx.lineTo(23, -6);
    ctx.lineTo(20, -15);
    ctx.quadraticCurveTo(15, -12, 11, -7);
    ctx.lineTo(9, -17);
    ctx.quadraticCurveTo(4, -13, -1, -8);
    ctx.lineTo(-3, -17);
    ctx.quadraticCurveTo(-8, -13, -12, -6);
    ctx.lineTo(-15, -12);
    ctx.closePath();
    const hg = ctx.createLinearGradient(-15, -32, 20, -5);
    hg.addColorStop(0, HC.hairHi);
    hg.addColorStop(0.35, HC.hairMid);
    hg.addColorStop(1, HC.hair);
    ctx.fillStyle = hg;
    ctx.fill();
    ctx.strokeStyle = HC.hairLine;
    ctx.lineWidth = 2.9;
    ctx.stroke();
    // 发顶高光
    ctx.beginPath();
    ctx.moveTo(-14, -24);
    ctx.quadraticCurveTo(0, -33, 15, -24);
    ctx.strokeStyle = 'rgba(255,130,122,.5)';
    ctx.lineWidth = 2.7;
    ctx.stroke();
    // 耳侧长鬓发（带焰色发梢）
    ctx.beginPath();
    ctx.moveTo(-13, -11);
    ctx.quadraticCurveTo(-18, 4, -14, 20);
    ctx.quadraticCurveTo(-13, 27, -18, 33);
    ctx.quadraticCurveTo(-9, 28, -7, 17);
    ctx.quadraticCurveTo(-7, 3, -8, -10);
    ctx.closePath();
    const sg = ctx.createLinearGradient(-12, -10, -15, 34);
    sg.addColorStop(0, HC.hairHi);
    sg.addColorStop(0.65, HC.hairMid);
    sg.addColorStop(1, HC.hairTip);
    ctx.fillStyle = sg;
    ctx.fill();
    ctx.strokeStyle = HC.hairLine;
    ctx.lineWidth = 2.3;
    ctx.stroke();
    // 前额侧斜马尾刘海，发梢带一点火光
    ctx.beginPath();
    ctx.moveTo(18, -24);
    ctx.quadraticCurveTo(29, -16, 30, -5);
    ctx.quadraticCurveTo(28, 2, 25, 8);
    ctx.quadraticCurveTo(25, 1, 23, -6);
    ctx.quadraticCurveTo(22, -15, 15, -20);
    ctx.closePath();
    const rg = ctx.createLinearGradient(22, -20, 27, 8);
    rg.addColorStop(0, HC.hairMid);
    rg.addColorStop(0.55, HC.hairHi);
    rg.addColorStop(1, HC.hairTip);
    ctx.fillStyle = rg;
    ctx.fill();
    ctx.strokeStyle = HC.hairLine;
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.restore();
  }

  function drawHiyan(ctx, rig, pose, time, ent) {
    drawHiyanHairTail(ctx, rig, pose, time);
    drawHiyanTails(ctx, rig, pose, time);
    drawHiyanLeg(ctx, rig.legB, pose.footB, false);
    drawHiyanArm(ctx, rig.armB, false, pose, time);
    drawHiyanTorso(ctx, rig, pose, time);
    drawHiyanLeg(ctx, rig.legF, pose.footF, true);
    drawHiyanHead(ctx, rig, pose, time);
    drawHiyanArm(ctx, rig.armF, true, pose, time);
    drawHiyanFist(ctx, rig.armF, true, pose, time);
    drawHiyanFist(ctx, rig.armB, false, pose, time);
  }

  /* ------------------------------------------------------------------ */
  /*  姿势库                                                             */
  /* ------------------------------------------------------------------ */

  const POSE_DEFAULTS = {
    soran: {
      hipX: 0, hipY: -98, lean: 0.09, headTilt: -0.025,
      armF: [0.6, 1.24], armB: [-0.4, -0.04],
      legF: [0.24, -0.06], legB: [-0.25, -0.12],
      flow: 0.25, blade: 0.98, blaze: 0
    },
    hiyan: {
      hipX: 0, hipY: -92, lean: 0.065, headTilt: -0.025,
      armF: [0.62, 1.95], armB: [-0.28, 2.34],
      legF: [0.22, -0.03], legB: [-0.24, -0.1],
      flow: 0.32, blade: 0, blaze: 0.15
    }
  };

  function makePoseFactory(id) {
    const base = POSE_DEFAULTS[id];
    return function P(over) {
      const o = Object.assign({}, base, over || {});
      o.armF = (over && over.armF ? over.armF : base.armF).slice();
      o.armB = (over && over.armB ? over.armB : base.armB).slice();
      o.legF = (over && over.legF ? over.legF : base.legF).slice();
      o.legB = (over && over.legB ? over.legB : base.legB).slice();
      o.footF = over && over.footF != null ? over.footF : clamp(1.44 + o.legF[1] * 0.58, 0.42, 2.2);
      o.footB = over && over.footB != null ? over.footB : clamp(1.44 + o.legB[1] * 0.58, 0.42, 2.2);
      return o;
    };
  }

  const PS = makePoseFactory('soran');
  const PH = makePoseFactory('hiyan');

  function lerpPose(a, b, t) {
    const o = {};
    for (const k of ['hipX', 'hipY', 'lean', 'headTilt', 'flow', 'blade', 'blaze', 'footF', 'footB']) {
      o[k] = lerp(a[k], b[k], t);
    }
    for (const k of ['armF', 'armB', 'legF', 'legB']) {
      o[k] = [lerp(a[k][0], b[k][0], t), lerp(a[k][1], b[k][1], t)];
    }
    return o;
  }

  function samplePose(keys, t) {
    if (t <= keys[0].t) return keys[0].p;
    const last = keys[keys.length - 1];
    if (t >= last.t) return last.p;
    for (let i = 0; i < keys.length - 1; i++) {
      const a = keys[i];
      const b = keys[i + 1];
      if (t >= a.t && t <= b.t) {
        const u = (t - a.t) / Math.max(0.0001, b.t - a.t);
        return lerpPose(a.p, b.p, smooth(u));
      }
    }
    return last.p;
  }

  const K = (t, p) => ({ t, p });

  /* ---------------------------- 苍岚姿势 ---------------------------- */

  function soranIdle(t) {
    const b = Math.sin(t * 2.3);
    const b2 = Math.sin(t * 1.45 + 0.5);
    return PS({
      hipY: -98 + b * 1.35,
      lean: 0.09 + b * 0.008,
      headTilt: -0.025 + b2 * 0.012,
      armF: [0.6 + b * 0.022, 1.24 + b * 0.03],
      armB: [-0.4 - b * 0.018, -0.04 - b * 0.024],
      flow: 0.25 + b2 * 0.045,
      blade: 0.98 + Math.sin(t * 1.9 + 0.3) * 0.032
    });
  }

  function soranRun(ent, t) {
    const p = ent.runPhase || 0;
    const s = Math.sin(p);
    const c = Math.cos(p);
    const legFront = [0.13 + 0.7 * s, 0.13 + 0.7 * s - (0.16 + 0.98 * Math.max(0, c))];
    const s2 = Math.sin(p + Math.PI);
    const c2 = Math.cos(p + Math.PI);
    const legBack = [0.13 + 0.7 * s2, 0.13 + 0.7 * s2 - (0.16 + 0.98 * Math.max(0, c2))];
    const pump = Math.sin(p);
    return PS({
      hipY: -94 + Math.abs(c) * 2.2,
      lean: 0.24 + 0.02 * s,
      headTilt: -0.065,
      armF: [0.18 - 0.22 * pump, 0.98 - 0.14 * pump],
      armB: [-0.04 + 0.64 * pump, 1.32 + 0.6 * pump],
      legF: legFront,
      legB: legBack,
      flow: 0.98 + 0.08 * s,
      blade: 1.08 + 0.06 * Math.sin(p * 2 + 0.4)
    });
  }

  function soranJump(ent) {
    const rise = PS({
      hipY: -100, lean: 0.13, headTilt: -0.035,
      armF: [-0.08, 0.42], armB: [0.62, 1.38],
      legF: [0.74, 0.18], legB: [-0.3, -0.92],
      flow: 0.75, blade: 0.95
    });
    const fall = PS({
      hipY: -98, lean: 0.07, headTilt: -0.01,
      armF: [0.64, 1.2], armB: [-0.88, -0.55],
      legF: [0.42, 0.03], legB: [-0.34, -0.58],
      flow: 0.58, blade: 0.9
    });
    const u = clamp((ent.vy + 360) / 520, 0, 1);
    return lerpPose(rise, fall, u);
  }

  function soranDash() {
    return PS({
      hipY: -90, lean: 0.48, headTilt: -0.14,
      armF: [-0.6, -1.05], armB: [0.95, 1.55], blade: -0.45,
      legF: [1.0, 0.5], legB: [-0.95, -0.62], flow: 1.55
    });
  }

  function soranGuard(t) {
    const n = Math.sin(t * 21) * 0.35;
    return PS({
      hipY: -92, lean: 0.04, headTilt: -0.015,
      armF: [0.82 + n * 0.02, 1.55], armB: [0.48, 1.72], blade: 2.12,
      legF: [0.38, -0.04], legB: [-0.42, -0.18], flow: 0.34
    });
  }

  function soranHit(ent, t) {
    if (!ent.grounded) {
      return PS({
        hipY: -100, lean: -0.4, headTilt: -0.14,
        armF: [0.3, 0.75], armB: [-1.02, -0.62], blade: 0.7,
        legF: [0.68, 0.22], legB: [-0.34, -0.62], flow: 1.05
      });
    }
    const shake = Math.sin(t * 46) * 0.03;
    return PS({
      hipY: -95, lean: -0.26 + shake, headTilt: -0.12,
      armF: [0.08, 0.55], armB: [-0.84, -0.48], blade: 1.22,
      legF: [0.5, 0.16], legB: [-0.36, -0.48], flow: 0.8
    });
  }

  function soranLying(t) {
    return PS({
      hipX: -8 + Math.sin(t * 2.5) * 1, hipY: -37, lean: -1.22, headTilt: 0.3,
      armF: [0.35, 1.01], armB: [-0.32, -0.64], blade: 1.48,
      legF: [1.05, 1.72], legB: [-0.02, 0.35], footF: 1.3, footB: 1.35, flow: 0.16
    });
  }

  function soranVictory(t) {
    const b = Math.sin(t * 2.6);
    return PS({
      hipY: -98 + b * 1.2, lean: 0.035, headTilt: 0.025 + b * 0.01,
      armF: [0.45, 1.08 + b * 0.04], armB: [-0.28, 0.18], blade: 1.42 - b * 0.035,
      legF: [0.27, -0.04], legB: [-0.3, -0.13], flow: 0.78 + b * 0.08
    });
  }

  const SORAN_MOVE_POSES = {
    basic1: [
      K(0, PS({})),
      K(0.06, PS({ hipY: -96, lean: -0.08, headTilt: 0.015, armF: [-0.55, -1.65], armB: [0.55, 1.45], blade: -1.95, legF: [0.3, -0.05], legB: [-0.34, -0.2], flow: 0.45 })),
      K(0.1, PS({ hipY: -96, lean: 0.29, headTilt: -0.09, armF: [1.05, 1.58], armB: [-0.9, -0.3], blade: 1.12, legF: [0.58, 0.1], legB: [-0.58, -0.45], flow: 0.86 })),
      K(0.17, PS({ hipY: -96, lean: 0.27, headTilt: -0.08, armF: [1.16, 1.68], armB: [-0.85, -0.24], blade: 1.3, legF: [0.58, 0.1], legB: [-0.58, -0.45], flow: 0.8 })),
      K(0.25, PS({ hipY: -96, lean: 0.2, armF: [0.95, 1.5], armB: [-0.58, 0.06], blade: 1.2, legF: [0.46, 0.02], legB: [-0.46, -0.32], flow: 0.6 })),
      K(0.34, PS({ flow: 0.34 }))
    ],
    basic2: [
      K(0, PS({ hipY: -95, lean: 0.2, armF: [1.04, 1.42], armB: [-0.6, 0.1], blade: 0.62, legF: [0.45, 0.08], legB: [-0.5, -0.38], flow: 0.65 })),
      K(0.07, PS({ hipY: -95, lean: 0.22, headTilt: -0.06, armF: [0.92, 1.34], armB: [-0.9, -0.25], blade: 0.34, legF: [0.52, 0.08], legB: [-0.55, -0.4], flow: 0.7 })),
      K(0.108, PS({ hipY: -95, lean: 0.06, headTilt: -0.03, armF: [1.22, 1.88], armB: [-0.75, -0.2], blade: 2.28, legF: [0.55, 0.08], legB: [-0.52, -0.38], flow: 0.95 })),
      K(0.19, PS({ hipY: -96, lean: 0.04, headTilt: -0.018, armF: [1.26, 2.02], armB: [-0.65, -0.1], blade: 2.5, legF: [0.48, 0.05], legB: [-0.48, -0.32], flow: 0.8 })),
      K(0.28, PS({ hipY: -97, lean: 0.06, armF: [0.95, 1.6], armB: [-0.5, 0.02], blade: 1.65, legF: [0.38, 0.0], legB: [-0.4, -0.25], flow: 0.55 })),
      K(0.35, PS({ flow: 0.34 }))
    ],
    basic3: [
      K(0, PS({ hipY: -94, lean: 0.08, armF: [0.8, 1.5], armB: [0.35, 1.2], blade: 1.8, legF: [0.4, 0.02], legB: [-0.45, -0.25], flow: 0.5 })),
      K(0.055, PS({ hipY: -89, lean: -0.04, headTilt: 0.02, armF: [-0.5, -1.35], armB: [0.9, 1.55], blade: -2.15, legF: [0.48, 0.02], legB: [-0.55, -0.4], flow: 0.6 })),
      K(0.105, PS({ hipY: -92, lean: 0.08, headTilt: -0.02, armF: [-0.15, 0.35], armB: [0.95, 1.6], blade: -1.6, legF: [0.42, -0.02], legB: [-0.35, -0.5], flow: 1.05 })),
      K(0.16, PS({ hipY: -90, lean: 0.37, headTilt: -0.11, armF: [1.32, 1.58], armB: [-1.05, -0.58], blade: 1.46, legF: [0.78, 0.12], legB: [-0.9, -0.64], flow: 1.24 })),
      K(0.24, PS({ hipY: -91, lean: 0.31, headTilt: -0.09, armF: [1.16, 1.68], armB: [-0.9, -0.35], blade: 1.05, legF: [0.72, 0.1], legB: [-0.8, -0.55], flow: 0.98 })),
      K(0.36, PS({ hipY: -93, lean: 0.18, armF: [0.92, 1.52], armB: [-0.5, 0.2], blade: 1.1, legF: [0.5, 0.02], legB: [-0.52, -0.35], flow: 0.7 })),
      K(0.52, PS({ hipY: -97, lean: 0.1, armF: [0.68, 1.3], armB: [-0.42, 0.02], blade: 1.0, flow: 0.4 })),
      K(0.62, PS({ flow: 0.34 }))
    ],
    airAttack: [
      K(0, PS({ hipY: -100, lean: 0.1, armF: [1.7, 2.7], armB: [-0.3, 0.3], blade: 2.85, legF: [0.55, 0.2], legB: [-0.25, -0.72], flow: 0.8 })),
      K(0.06, PS({ hipY: -100, lean: 0.05, headTilt: -0.02, armF: [1.75, 2.75], armB: [-0.45, 0.15], blade: 2.96, legF: [0.6, 0.24], legB: [-0.28, -0.76], flow: 0.86 })),
      K(0.108, PS({ hipY: -100, lean: 0.3, headTilt: -0.08, armF: [1.08, 1.62], armB: [-0.85, -0.45], blade: 0.92, legF: [0.78, 0.25], legB: [-0.42, -0.85], flow: 1.02 })),
      K(0.22, PS({ hipY: -100, lean: 0.26, headTilt: -0.07, armF: [0.95, 1.45], armB: [-0.7, -0.2], blade: 0.65, legF: [0.65, 0.15], legB: [-0.35, -0.78], flow: 0.9 })),
      K(0.38, PS({ hipY: -100, lean: 0.12, armF: [0.75, 1.35], armB: [-0.45, 0.0], blade: 1.0, legF: [0.46, 0.02], legB: [-0.3, -0.6], flow: 0.65 })),
      K(0.56, PS({ flow: 0.4 }))
    ],
    skill1: [
      K(0, PS({ hipY: -92, lean: 0.2, headTilt: -0.04, armF: [-0.45, -0.9], armB: [0.8, 1.55], blade: -0.65, legF: [0.55, 0.05], legB: [-0.6, -0.45], flow: 0.8 })),
      K(0.065, PS({ hipY: -89, lean: 0.44, headTilt: -0.13, armF: [-0.62, -1.18], armB: [0.95, 1.55], blade: -1.35, legF: [0.94, 0.42], legB: [-0.9, -0.58], flow: 1.6 })),
      K(0.105, PS({ hipY: -92, lean: 0.32, headTilt: -0.08, armF: [1.24, 1.58], armB: [-0.9, -0.35], blade: 1.32, legF: [0.82, 0.15], legB: [-0.85, -0.62], flow: 1.45 })),
      K(0.16, PS({ hipY: -92, lean: 0.22, headTilt: -0.05, armF: [1.1, 1.68], armB: [-0.7, -0.2], blade: 1.95, legF: [0.6, 0.04], legB: [-0.6, -0.45], flow: 1.3 })),
      K(0.225, PS({ hipY: -91, lean: 0.35, headTilt: -0.1, armF: [1.34, 1.63], armB: [-1.0, -0.6], blade: 1.05, legF: [0.86, 0.18], legB: [-0.88, -0.64], flow: 1.5 })),
      K(0.32, PS({ hipY: -92, lean: 0.32, headTilt: -0.08, armF: [1.2, 1.72], armB: [-0.7, -0.1], blade: 1.25, legF: [0.78, 0.15], legB: [-0.8, -0.58], flow: 1.0 })),
      K(0.47, PS({ hipY: -95, lean: 0.16, armF: [0.75, 1.4], armB: [-0.4, 0.1], blade: 1.05, legF: [0.5, -0.02], legB: [-0.5, -0.3], flow: 0.55 })),
      K(0.64, PS({ flow: 0.34 }))
    ],
    skill2: [
      K(0, PS({ hipY: -82, lean: 0.32, headTilt: -0.06, armF: [0.25, 0.8], armB: [-0.5, 0.2], blade: 0.35, legF: [0.65, 0.05], legB: [-0.7, -0.45], flow: 0.7 })),
      K(0.06, PS({ hipY: -95, lean: 0.16, armF: [0.15, 0.65], armB: [-0.65, -0.2], blade: 0.1, legF: [0.45, -0.35], legB: [-0.1, -0.8], flow: 1.1 })),
      K(0.12, PS({ hipY: -100, lean: -0.08, headTilt: 0.02, armF: [1.65, 2.6], armB: [0.65, 1.45], blade: 2.75, legF: [0.62, 0.1], legB: [-0.35, -0.92], flow: 1.45 })),
      K(0.21, PS({ hipY: -102, lean: -0.12, headTilt: 0.02, armF: [1.82, 2.82], armB: [0.45, 1.25], blade: 3.0, legF: [0.72, 0.25], legB: [-0.42, -0.98], flow: 1.55 })),
      K(0.34, PS({ hipY: -100, lean: 0.02, armF: [1.45, 2.4], armB: [0.3, 0.9], blade: 2.6, legF: [0.58, 0.05], legB: [-0.3, -0.75], flow: 1.15 })),
      K(0.46, PS({ hipY: -98, lean: 0.12, headTilt: -0.04, armF: [0.9, 1.65], armB: [-0.3, 0.1], blade: 1.25, legF: [0.42, -0.02], legB: [-0.3, -0.6], flow: 0.8 })),
      K(0.64, PS({ hipY: -97, lean: 0.08, armF: [0.65, 1.3], armB: [-0.35, 0.0], blade: 1.02, legF: [0.35, -0.04], legB: [-0.25, -0.2], flow: 0.45 })),
      K(0.78, PS({ flow: 0.34 }))
    ],
    ult: [
      K(0, PS({ flow: 0.32 })),
      K(0.12, PS({ hipY: -94, lean: 0.03, headTilt: 0.01, armF: [0.55, 1.2], armB: [0.25, 0.8], blade: 1.0, legF: [0.32, -0.02], legB: [-0.35, -0.2], flow: 0.5 })),
      K(0.3, PS({ hipY: -90, lean: -0.06, armF: [-0.2, -0.55], armB: [0.65, 1.55], blade: -0.9, legF: [0.46, 0.0], legB: [-0.52, -0.4], flow: 0.95 })),
      K(0.49, PS({ hipY: -88, lean: -0.08, headTilt: 0.03, armF: [-0.55, -1.5], armB: [0.85, 1.58], blade: -2.15, legF: [0.5, 0.02], legB: [-0.55, -0.45], flow: 1.3 })),
      K(0.535, PS({ hipY: -89, lean: 0.05, armF: [-0.1, 0.55], armB: [0.95, 1.6], blade: -1.55, legF: [0.62, 0.02], legB: [-0.68, -0.52], flow: 1.55 })),
      K(0.58, PS({ hipY: -89, lean: 0.4, headTilt: -0.12, armF: [1.34, 1.62], armB: [-1.1, -0.65], blade: 1.44, legF: [0.84, 0.16], legB: [-0.92, -0.67], flow: 1.65 })),
      K(0.78, PS({ hipY: -91, lean: 0.35, headTilt: -0.09, armF: [1.26, 1.66], armB: [-0.9, -0.3], blade: 1.25, legF: [0.8, 0.13], legB: [-0.88, -0.63], flow: 1.3 })),
      K(1.0, PS({ hipY: -94, lean: 0.22, headTilt: -0.04, armF: [0.96, 1.52], armB: [-0.55, 0.0], blade: 1.06, legF: [0.58, 0.02], legB: [-0.62, -0.4], flow: 0.9 })),
      K(1.25, PS({ hipY: -97, lean: 0.1, armF: [0.68, 1.3], armB: [-0.42, -0.02], blade: 1.0, legF: [0.32, -0.04], legB: [-0.3, -0.18], flow: 0.5 })),
      K(1.5, PS({ flow: 0.34 }))
    ]
  };

  /* ---------------------------- 绯焰姿势 ---------------------------- */

  function hiyanIdle(t) {
    const b = Math.sin(t * 2.75);
    const b2 = Math.sin(t * 1.6 + 0.4);
    return PH({
      hipY: -92 + b * 1.5,
      lean: 0.065 + b * 0.012,
      headTilt: -0.025 + b2 * 0.012,
      armF: [0.62 + b * 0.035, 1.95 + b * 0.04],
      armB: [-0.28 - b * 0.03, 2.34 + b * 0.035],
      legF: [0.22 + b * 0.004, -0.03],
      legB: [-0.24 - b * 0.004, -0.1],
      flow: 0.32 + b2 * 0.05,
      blaze: 0.16 + b2 * 0.05
    });
  }

  function hiyanRun(ent) {
    const p = ent.runPhase || 0;
    const s = Math.sin(p);
    const c = Math.cos(p);
    const legFront = [0.14 + 0.72 * s, 0.14 + 0.72 * s - (0.15 + 1.02 * Math.max(0, c))];
    const s2 = Math.sin(p + Math.PI);
    const c2 = Math.cos(p + Math.PI);
    const legBack = [0.14 + 0.72 * s2, 0.14 + 0.72 * s2 - (0.15 + 1.02 * Math.max(0, c2))];
    const sp = Math.sin(p + Math.PI);
    const sb = Math.sin(p);
    return PH({
      hipY: -89 + Math.abs(c) * 2.4,
      lean: 0.23 + 0.018 * s,
      headTilt: -0.06,
      armF: [0.15 + 0.58 * sp, 1.92 + 0.42 * sp],
      armB: [0.15 + 0.58 * sb, 1.92 + 0.42 * sb],
      legF: legFront,
      legB: legBack,
      flow: 1.02 + 0.08 * s,
      blaze: 0.25
    });
  }

  function hiyanJump(ent) {
    const rise = PH({
      hipY: -93, lean: 0.12, headTilt: -0.03,
      armF: [0.75, 2.1], armB: [-0.45, 1.9],
      legF: [0.82, 0.22], legB: [-0.28, -0.9],
      flow: 0.78, blaze: 0.3
    });
    const fall = PH({
      hipY: -92, lean: 0.07, headTilt: -0.02,
      armF: [0.85, 2.0], armB: [-0.6, 1.45],
      legF: [0.42, 0.08], legB: [-0.36, -0.55],
      flow: 0.55, blaze: 0.24
    });
    const u = clamp((ent.vy + 380) / 560, 0, 1);
    return lerpPose(rise, fall, u);
  }

  function hiyanDash() {
    return PH({
      hipY: -86, lean: 0.5, headTilt: -0.14,
      armF: [-0.65, -1.15], armB: [-0.35, -0.85],
      legF: [1.0, 0.48], legB: [-0.98, -0.62], flow: 1.55, blaze: 0.45
    });
  }

  function hiyanGuard(t) {
    const n = Math.sin(t * 23) * 0.3;
    return PH({
      hipY: -87, lean: 0.035, headTilt: -0.01,
      armF: [0.8 + n * 0.02, 2.28], armB: [0.58, 2.12],
      legF: [0.36, -0.04], legB: [-0.4, -0.18], flow: 0.3, blaze: 0.36
    });
  }

  function hiyanHit(ent, t) {
    if (!ent.grounded) {
      return PH({
        hipY: -92, lean: -0.42, headTilt: -0.13,
        armF: [0.25, 1.25], armB: [-0.85, 1.3],
        legF: [0.7, 0.22], legB: [-0.35, -0.68], flow: 1.05, blaze: 0.05
      });
    }
    const shake = Math.sin(t * 48) * 0.03;
    return PH({
      hipY: -89, lean: -0.3 + shake, headTilt: -0.13,
      armF: [0.15, 1.2], armB: [-0.7, 1.4],
      legF: [0.5, 0.14], legB: [-0.38, -0.46], flow: 0.82, blaze: 0.05
    });
  }

  function hiyanLying(t) {
    return PH({
      hipX: -7 + Math.sin(t * 2.5) * 1, hipY: -31, lean: -1.22, headTilt: 0.31,
      armF: [0.42, 1.03], armB: [-0.3, -0.58],
      legF: [1.05, 1.72], legB: [-0.02, 0.35], footF: 1.3, footB: 1.35,
      flow: 0.16, blaze: 0
    });
  }

  function hiyanVictory(t) {
    const b = Math.sin(t * 2.8);
    return PH({
      hipY: -92 + b * 1.3, lean: 0.02, headTilt: 0.03 + b * 0.01,
      armF: [2.68 + b * 0.03, 3.0 + b * 0.025], armB: [0.46, 1.86],
      legF: [0.26, -0.04], legB: [-0.27, -0.11], flow: 0.7 + b * 0.08, blaze: 0.55 + b * 0.12
    });
  }

  const HIYAN_MOVE_POSES = {
    basic1: [
      K(0, PH({})),
      K(0.045, PH({ hipY: -92, lean: 0.09, armF: [0.22, 2.0], armB: [-0.2, 2.3], legF: [0.25, -0.03], legB: [-0.25, -0.1], flow: 0.4, blaze: 0.6 })),
      K(0.075, PH({ hipY: -91, lean: 0.25, headTilt: -0.07, armF: [0.86, 1.62], armB: [-0.25, 2.15], legF: [0.4, 0.03], legB: [-0.45, -0.35], flow: 0.75, blaze: 1.0 })),
      K(0.125, PH({ hipY: -91, lean: 0.25, headTilt: -0.07, armF: [0.9, 1.66], armB: [-0.2, 2.15], legF: [0.42, 0.03], legB: [-0.45, -0.34], flow: 0.7, blaze: 1.0 })),
      K(0.19, PH({ hipY: -92, lean: 0.12, armF: [0.65, 1.85], armB: [-0.28, 2.3], legF: [0.3, -0.02], legB: [-0.28, -0.16], flow: 0.45, blaze: 0.5 })),
      K(0.27, PH({ flow: 0.35, blaze: 0.25 }))
    ],
    basic2: [
      K(0, PH({ hipY: -92, lean: 0.15, armF: [0.68, 1.8], armB: [-0.28, 2.3], legF: [0.32, -0.02], legB: [-0.3, -0.18], flow: 0.5, blaze: 0.5 })),
      K(0.04, PH({ hipY: -90, lean: 0.12, headTilt: -0.03, armF: [-0.15, 1.3], armB: [.35, 2.25], legF: [.34, 0], legB: [-.36, -.22], flow: .55, blaze: .75 })),
      K(0.08, PH({ hipY: -90, lean: 0.32, headTilt: -0.09, armF: [0.82, 1.58], armB: [-0.55, 1.95], legF: [0.48, 0.05], legB: [-0.55, -0.4], flow: 0.95, blaze: 1.25 })),
      K(0.135, PH({ hipY: -90, lean: 0.3, headTilt: -0.085, armF: [0.86, 1.64], armB: [-0.55, 1.9], legF: [0.48, 0.05], legB: [-0.55, -0.4], flow: 0.9, blaze: 1.1 })),
      K(0.2, PH({ hipY: -91, lean: 0.14, armF: [0.68, 1.9], armB: [-0.3, 2.3], legF: [0.34, -0.01], legB: [-0.32, -0.2], flow: 0.55, blaze: 0.55 })),
      K(0.29, PH({ flow: 0.35, blaze: 0.25 }))
    ],
    basic3: [
      K(0, PH({ hipY: -92, lean: 0.12, armF: [0.7, 1.9], armB: [-0.3, 2.25], legF: [0.3, -0.02], legB: [-0.3, -0.16], flow: 0.5, blaze: 0.5 })),
      K(0.05, PH({ hipY: -93, lean: 0.02, headTilt: 0.02, armF: [0.8, 2.1], armB: [0.2, 1.6], legF: [0.5, -0.25], legB: [-0.15, -0.05], flow: 0.6, blaze: 0.8 })),
      K(0.095, PH({ hipX: -4, hipY: -94, lean: -0.24, headTilt: 0.045, armF: [0.65, 2.35], armB: [-1.1, -2.0], legF: [1.98, 1.9], footF: 2.05, legB: [-0.1, 0.04], footB: 1.5, flow: 1.15, blaze: 1.2 })),
      K(0.15, PH({ hipX: -4, hipY: -94, lean: -0.26, headTilt: 0.05, armF: [0.6, 2.4], armB: [-1.2, -2.08], legF: [2.04, 1.98], footF: 2.12, legB: [-0.1, 0.04], footB: 1.5, flow: 1.1, blaze: 1.1 })),
      K(0.225, PH({ hipX: -2, hipY: -93, lean: -0.05, headTilt: 0.015, armF: [0.65, 2.05], armB: [-0.35, 1.8], legF: [1.2, 0.35], legB: [-0.12, 0.02], flow: 0.8, blaze: 0.7 })),
      K(0.32, PH({ hipY: -92, lean: 0.08, armF: [0.68, 1.9], armB: [-0.28, 2.25], legF: [0.36, -0.02], legB: [-0.27, -0.14], flow: 0.5, blaze: 0.4 })),
      K(0.4, PH({ flow: 0.35, blaze: 0.25 }))
    ],
    basic4: [
      K(0, PH({ hipY: -91, lean: 0.1, armF: [0.68, 1.92], armB: [-0.3, 2.25], legF: [0.34, -0.02], legB: [-0.32, -0.18], flow: 0.5, blaze: 0.55 })),
      K(0.06, PH({ hipY: -87, lean: 0.02, headTilt: 0.01, armF: [0.3, 1.3], armB: [0.2, 1.3], legF: [.4, 0], legB: [-.48, -.3], flow: .6, blaze: .95 })),
      K(0.13, PH({ hipY: -88, lean: 0.15, headTilt: -0.04, armF: [0.92, 2.0], armB: [0.55, 1.88], legF: [.5, .04], legB: [-.55, -.36], flow: .95, blaze: 1.35 })),
      K(0.17, PH({ hipY: -88, lean: 0.33, headTilt: -0.095, armF: [1.3, 1.58], armB: [0.9, 1.55], legF: [0.62, 0.08], legB: [-0.68, -0.48], flow: 1.25, blaze: 1.65 })),
      K(0.25, PH({ hipY: -88, lean: 0.31, headTilt: -0.09, armF: [1.34, 1.64], armB: [0.94, 1.58], legF: [0.62, 0.08], legB: [-0.68, -0.48], flow: 1.15, blaze: 1.3 })),
      K(0.4, PH({ hipY: -90, lean: 0.19, headTilt: -0.04, armF: [1.02, 1.78], armB: [.4, 1.9], legF: [.48, .02], legB: [-.52, -.34], flow: .8, blaze: .8 })),
      K(0.52, PH({ hipY: -92, lean: 0.1, armF: [0.72, 1.94], armB: [-0.15, 2.2], legF: [.34, -.02], legB: [-.3, -.17], flow: .48, blaze: .45 })),
      K(0.64, PH({ flow: 0.35, blaze: 0.25 }))
    ],
    airAttack: [
      K(0, PH({ hipY: -94, lean: 0.12, armF: [0.65, 2.1], armB: [-0.55, 1.5], legF: [0.62, 0.0], legB: [-0.2, -0.7], flow: 0.75, blaze: 0.8 })),
      K(0.055, PH({ hipY: -93, lean: 0.3, headTilt: -0.085, armF: [0.35, 2.45], armB: [-0.65, 2.0], legF: [0.94, 0.72], legB: [-0.25, -0.9], flow: 1.05, blaze: 1.1 })),
      K(0.13, PH({ hipY: -93, lean: 0.33, headTilt: -0.09, armF: [0.28, 2.5], armB: [-0.72, 1.9], legF: [0.99, 0.78], footF: 1.96, legB: [-0.25, -0.85], flow: 1.1, blaze: 1.2 })),
      K(0.25, PH({ hipY: -93, lean: 0.3, headTilt: -0.08, armF: [0.4, 2.35], armB: [-0.6, 1.9], legF: [0.94, 0.7], legB: [-0.25, -0.85], flow: 0.95, blaze: 0.9 })),
      K(0.38, PH({ hipY: -93, lean: 0.12, armF: [0.65, 2.05], armB: [-0.35, 2.1], legF: [0.6, 0.15], legB: [-0.3, -0.55], flow: 0.7, blaze: 0.6 })),
      K(0.58, PH({ flow: 0.38, blaze: 0.3 }))
    ],
    skill1: [
      K(0, PH({})),
      K(0.08, PH({ hipY: -91, lean: -0.04, headTilt: 0.02, armF: [0.92, 2.45], armB: [0.65, 2.3], legF: [0.34, -0.02], legB: [-0.4, -0.2], flow: 0.5, blaze: 0.8 })),
      K(0.16, PH({ hipY: -90, lean: 0.08, headTilt: 0.0, armF: [1.15, 1.7], armB: [0.9, 1.8], legF: [0.42, 0.02], legB: [-0.48, -0.32], flow: 0.8, blaze: 1.15 })),
      K(0.215, PH({ hipY: -90, lean: 0.22, headTilt: -0.06, armF: [1.36, 1.56], armB: [1.06, 1.55], legF: [0.5, 0.06], legB: [-0.56, -0.4], flow: 1.05, blaze: 1.4 })),
      K(0.32, PH({ hipY: -90, lean: 0.2, headTilt: -0.05, armF: [1.3, 1.62], armB: [1.0, 1.6], legF: [.48, .05], legB: [-.52, -.38], flow: .9, blaze: .9 })),
      K(0.48, PH({ hipY: -91, lean: 0.11, armF: [0.77, 1.92], armB: [-0.15, 2.2], legF: [0.32, -0.01], legB: [-0.32, -0.2], flow: 0.5, blaze: 0.45 })),
      K(0.68, PH({ flow: 0.35, blaze: 0.25 }))
    ],
    skill2: [
      K(0, PH({ hipY: -90, lean: 0.1, armF: [0.64, 1.96], armB: [-0.28, 2.3], legF: [0.3, -0.03], legB: [-0.32, -0.17], flow: 0.45, blaze: 0.5 })),
      K(0.055, PH({ hipY: -87, lean: 0.2, headTilt: -0.05, armF: [0.55, 2.2], armB: [-0.15, 2.15], legF: [0.52, 0.04], legB: [-0.58, -0.4], flow: 0.6, blaze: 0.9 })),
      K(0.105, PH({ hipY: -88, lean: 0.15, headTilt: -0.04, armF: [0.65, 2.3], armB: [-0.2, 2.2], legF: [0.52, 0.02], legB: [-0.55, -0.4], flow: 0.9, blaze: 1.2 })),
      K(0.2, PH({ hipY: -92, lean: -0.12, headTilt: 0.02, armF: [0.55, 2.35], armB: [-0.8, 1.1], legF: [1.35, 0.75], legB: [-0.1, 0.02], flow: 1.25, blaze: 1.25 })),
      K(0.265, PH({ hipX: -3, hipY: -92, lean: -0.25, headTilt: 0.05, armF: [0.55, 2.45], armB: [-1.15, -2.0], legF: [2.02, 1.95], footF: 2.06, legB: [-0.1, 0.04], footB: 1.5, flow: 1.45, blaze: 1.45 })),
      K(0.33, PH({ hipX: -3, hipY: -92, lean: -0.27, headTilt: 0.05, armF: [0.52, 2.5], armB: [-1.22, -2.06], legF: [2.08, 2.05], footF: 2.12, legB: [-0.1, 0.04], footB: 1.5, flow: 1.4, blaze: 1.25 })),
      K(0.46, PH({ hipX: -1, hipY: -92, lean: -0.02, headTilt: 0.01, armF: [0.7, 2.15], armB: [-0.4, 1.7], legF: [1.1, 0.32], legB: [-0.14, 0.0], flow: 0.9, blaze: 0.8 })),
      K(0.58, PH({ hipY: -92, lean: 0.08, armF: [0.66, 1.96], armB: [-0.28, 2.3], legF: [0.34, -0.02], legB: [-0.28, -0.15], flow: 0.5, blaze: 0.45 })),
      K(0.76, PH({ flow: 0.35, blaze: 0.25 }))
    ],
    ult: [
      K(0, PH({ flow: 0.34, blaze: 0.4 })),
      K(0.12, PH({ hipY: -92, lean: 0.04, headTilt: 0.02, armF: [0.55, 2.15], armB: [0.15, 2.15], legF: [0.33, -0.02], legB: [-0.36, -0.2], flow: 0.55, blaze: 0.8 })),
      K(0.3, PH({ hipY: -87, lean: -0.04, headTilt: 0.03, armF: [0.7, 2.55], armB: [0.55, 2.35], legF: [0.42, -0.02], legB: [-0.45, -0.28], flow: 1.0, blaze: 1.25 })),
      K(0.49, PH({ hipY: -85, lean: -0.08, headTilt: 0.04, armF: [0.85, 2.65], armB: [0.7, 2.45], legF: [0.48, 0.0], legB: [-0.52, -0.34], flow: 1.35, blaze: 1.65 })),
      K(0.535, PH({ hipY: -87, lean: 0.02, headTilt: 0.015, armF: [1.0, 2.1], armB: [0.82, 2.0], legF: [0.52, 0.03], legB: [-0.56, -0.37], flow: 1.55, blaze: 1.65 })),
      K(0.58, PH({ hipY: -88, lean: 0.3, headTilt: -0.09, armF: [1.28, 1.58], armB: [0.98, 1.55], legF: [0.62, 0.08], legB: [-0.68, -0.48], flow: 1.6, blaze: 1.55 })),
      K(0.8, PH({ hipY: -89, lean: 0.27, headTilt: -0.07, armF: [1.24, 1.65], armB: [0.94, 1.58], legF: [0.58, 0.05], legB: [-0.65, -0.46], flow: 1.25, blaze: 1.1 })),
      K(0.98, PH({ hipY: -91, lean: 0.2, headTilt: -0.03, armF: [1.08, 1.78], armB: [0.65, 1.95], legF: [0.48, 0.02], legB: [-0.52, -0.36], flow: 0.85, blaze: 0.7 })),
      K(1.2, PH({ hipY: -92, lean: 0.1, armF: [0.72, 1.94], armB: [-0.1, 2.2], legF: [0.34, -0.02], legB: [-0.3, -0.17], flow: 0.5, blaze: 0.4 })),
      K(1.58, PH({ flow: 0.35, blaze: 0.25 }))
    ]
  };

  /* ------------------------------------------------------------------ */
  /*  对外接口                                                           */
  /* ------------------------------------------------------------------ */

  function getPose(ent, time) {
    const id = ent.charId;
    const def = DEFS[id];
    const state = ent.state || 'idle';
    const t = ent.stateTime || 0;
    if (id === 'soran') {
      if (state === 'run') return soranRun(ent, time);
      if (state === 'jump' || state === 'fall' || state === 'air') return soranJump(ent);
      if (state === 'dash') return soranDash();
      if (state === 'guard') return soranGuard(time);
      if (state === 'hit') return soranHit(ent, time);
      if (state === 'knockdown' || state === 'ko') return soranLying(time);
      if (state === 'victory') return soranVictory(time);
      if (state === 'attack' || state === 'skill1' || state === 'skill2' || state === 'ult') {
        const keys = SORAN_MOVE_POSES[ent.moveId];
        if (keys) return samplePose(keys, t);
      }
      return soranIdle(time);
    }
    if (state === 'run') return hiyanRun(ent, time);
    if (state === 'jump' || state === 'fall' || state === 'air') return hiyanJump(ent);
    if (state === 'dash') return hiyanDash();
    if (state === 'guard') return hiyanGuard(time);
    if (state === 'hit') return hiyanHit(ent, time);
    if (state === 'knockdown' || state === 'ko') return hiyanLying(time);
    if (state === 'victory') return hiyanVictory(time);
    if (state === 'attack' || state === 'skill1' || state === 'skill2' || state === 'ult') {
      const keys = HIYAN_MOVE_POSES[ent.moveId];
      if (keys) return samplePose(keys, t);
    }
    return hiyanIdle(time);
  }

  /**
   * 在世界坐标 (x, y=脚底) 处绘制角色。
   * ent 最少需要 {charId, state, stateTime, facing, vy, grounded, runPhase}。
   */
  Art.draw = function (ctx, ent, time, opts) {
    opts = opts || {};
    const def = DEFS[ent.charId];
    const pose = getPose(ent, time);
    const rig = makeRig(def, pose);
    const scale = opts.scale || 1;
    ctx.save();
    ctx.translate(ent.x, ent.y);
    ctx.scale((ent.facing || 1) * scale, scale);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (opts.alpha != null) ctx.globalAlpha = opts.alpha;
    if (def.id === 'soran') drawSoran(ctx, rig, pose, time, ent);
    else drawHiyan(ctx, rig, pose, time, ent);
    ctx.restore();
    return pose;
  };

  Art.getPose = getPose;
  Art.getRig = function (ent, time) {
    return makeRig(DEFS[ent.charId], getPose(ent, time));
  };
  Art.drawRibbon = drawRibbon;
  Art.colors = { soran: SC, hiyan: HC };

  /**
   * 菜单与结算画面的角色肖像。
   */
  Art.drawPortrait = function (canvas, charId, facing) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth || canvas.width;
    const h = canvas.clientHeight || canvas.height;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    // 人物后方的柔和辉光
    const col = DEFS[charId].themeRgb;
    const glow = ctx.createRadialGradient(w * 0.5, h * 0.55, 10, w * 0.5, h * 0.55, w * 0.62);
    glow.addColorStop(0, `rgba(${col},.24)`);
    glow.addColorStop(0.55, `rgba(${col},.065)`);
    glow.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    // 飘落的元素微粒
    ctx.save();
    for (let i = 0; i < 10; i++) {
      const a = i * 2.4 + 0.7;
      const px = w * 0.5 + Math.cos(a) * (w * 0.22 + (i % 3) * 14);
      const py = h * 0.44 + Math.sin(a * 1.7) * (h * 0.3);
      ctx.globalAlpha = 0.22 + (i % 3) * 0.12;
      ctx.fillStyle = charId === 'soran' ? '#8bfff7' : '#ffc16e';
      if (charId === 'soran') {
        ctx.beginPath();
        ctx.ellipse(px, py, 4.5, 1.6, a, 0, TAU);
        ctx.fill();
      } else {
        ell(ctx, px, py, 2.3, 2.3, '#ffc16e');
      }
    }
    ctx.restore();
    // 人物
    const ent = { charId, state: 'idle', stateTime: 0.6 + (charId === 'hiyan' ? 0.35 : 0), facing: facing || 1, vy: 0, grounded: true, runPhase: 0 };
    const scale = Math.min(w / 220, h / 244);
    ent.x = charId === 'soran' ? w * 0.32 : w * 0.44;
    ent.y = h * 0.982;
    Art.draw(ctx, ent, charId === 'soran' ? 0.72 : 1.12, { scale: scale * 1.22 });
    // 底部渐隐
    const fade = ctx.createLinearGradient(0, h * 0.78, 0, h);
    fade.addColorStop(0, 'rgba(7,10,22,0)');
    fade.addColorStop(1, 'rgba(7,10,22,.82)');
    ctx.fillStyle = fade;
    ctx.fillRect(0, h * 0.78, w, h * 0.22);
  };
})();
