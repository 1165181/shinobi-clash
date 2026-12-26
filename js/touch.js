/* 忍界对决 · 手机触屏操控
 * 手机 / 平板自动启用；桌面浏览器可用 ?touch=1 预览。
 * 触屏按钮通过虚拟键位写入与实体键盘相同的输入通道，
 * 因此离线单人、联机房主（苍岚）与联机客人（绯焰）都能直接使用。
 */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const TOUCH_ACTIONS = ['skill1', 'skill2', 'ult'];
  const MOVE_MAP = {
    p1: { left: 'KeyA', right: 'KeyD', jump: 'KeyW', guard: 'KeyS', attack: 'KeyJ', skill1: 'KeyK', skill2: 'KeyL', ult: 'KeyU' },
    p2: { left: 'ArrowLeft', right: 'ArrowRight', jump: 'ArrowUp', guard: 'ArrowDown', attack: 'Numpad1', skill1: 'Numpad2', skill2: 'Numpad3', ult: 'Numpad5' }
  };

  class TouchControls {
    constructor(game) {
      this.game = game;
      this.overlay = $('touch-controls');
      this.pid = 0;
      this.codeMap = null;
      this.pointers = new Map();
      this.visible = false;
      this.lastShow = false;
      this._layout = null;
      this.rotatedForBattle = false;
      this._compact = null;
      let forced = null;
      try { forced = new URLSearchParams(location.search).get('touch'); } catch (err) {}
      const coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
      // 部分手机浏览器（尤其是“桌面版网站”/省流/自带浏览器）会错误上报 pointer:fine、any-pointer:fine，
      // 导致只查媒体查询时整页仍按桌面排版、在手机上严重裁切。
      // 触屏适配应优先相信触控能力与手机 UA；个别触屏超级本可加 ?touch=0 强制关闭。
      const uaMobile = /Android|iPhone|iPad|iPod|Mobile|HarmonyOS|Windows Phone|UCBrowser|Quark|MQQBrowser|MicroMessenger/i.test(navigator.userAgent || '');
      const hasTouch = (navigator.maxTouchPoints || 0) > 0 || (navigator.msMaxTouchPoints || 0) > 0 || ('ontouchstart' in window);
      const noHover = !!(window.matchMedia && window.matchMedia('(hover: none)').matches);
      // 触屏笔记本通常有 maxTouchPoints 但主指针仍是鼠标(fine + hover)，不能因此把电脑端换成手机按键。
      this.enabled = forced === '1' ? true : forced === '0' ? false : !!(coarse || uaMobile || (hasTouch && noHover));
      this.buttons = this.overlay ? Array.from(this.overlay.querySelectorAll('[data-touch]')) : [];
      if (this.enabled) {
        this._relocateOverlays();
        this._bind();
      }
    }

    /** 触屏设备的菜单 / 大厅 / 暂停 / 结算不跟随 16:9 舞台缩小，而是直接铺满视口，保持可读与可点按。 */
    _relocateOverlays() {
      document.body.classList.add('touch-device');
      const viewport = $('viewport');
      ['menu', 'online-panel', 'select-screen', 'pause', 'result', 'announce', 'toast'].forEach((id) => {
        const el = $(id);
        if (el && viewport && el.parentElement !== viewport) viewport.appendChild(el);
      });
    }

    _bind() {
      for (const btn of this.buttons) {
        btn.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          if (!this.visible || !this.codeMap) return;
          const action = btn.dataset.touch;
          const code = this.codeMap[action];
          if (!code) return;
          try { btn.setPointerCapture(e.pointerId); } catch (err) {}
          this.pointers.set(e.pointerId, { btn, code });
          btn.classList.add('pressed');
          this.game.setVirtualKey(code, true);
        });
        const release = (e) => {
          const rec = this.pointers.get(e.pointerId);
          if (!rec) return;
          this.pointers.delete(e.pointerId);
          rec.btn.classList.remove('pressed');
          let stillHeld = false;
          for (const p of this.pointers.values()) if (p.code === rec.code) stillHeld = true;
          if (!stillHeld) this.game.setVirtualKey(rec.code, false);
        };
        btn.addEventListener('pointerup', release);
        btn.addEventListener('pointercancel', release);
        btn.addEventListener('lostpointercapture', release);
        btn.addEventListener('contextmenu', (e) => e.preventDefault());
      }
      const pause = $('btn-touch-pause');
      if (pause) pause.addEventListener('click', (e) => { e.preventDefault(); this.game.togglePause(); });
      const mute = $('btn-touch-mute');
      if (mute) mute.addEventListener('click', (e) => { e.preventDefault(); this.game.toggleMute(); });
      window.addEventListener('blur', () => this.releaseAll());
      document.addEventListener('visibilitychange', () => { if (document.hidden) this.releaseAll(); });
    }

    /** 每场对决开始时根据模式与联机身份决定控制哪名角色，并更新按钮文字。 */
    configure(mode) {
      if (!this.enabled) return;
      this.releaseAll();
      const role = this.game.net ? this.game.net.role : null;
      this.pid = mode === 'online' && role === 'guest' ? 1 : 0;
      this.codeMap = this.pid === 0 ? MOVE_MAP.p1 : MOVE_MAP.p2;
      const charId = (this.game.characters && this.game.characters[this.pid]) || (this.pid === 0 ? 'soran' : 'hiyan');
      const def = window.SHINOBI_CHARACTERS[charId];
      const ability = (id) => def.abilities.find((a) => a.id === id) || { glyph: '', name: '' };
      this._setButton('attack', ability('attack').glyph, '普攻', '普通攻击');
      this._setButton('skill1', ability('skill1').glyph, ability('skill1').name, ability('skill1').name);
      this._setButton('skill2', ability('skill2').glyph, ability('skill2').name, ability('skill2').name);
      this._setButton('ult', '奥', '奥义', '奥义');
      this._setButton('jump', '跃', '跳跃', '跳跃，可二段跳');
      this._setButton('guard', '守', '防御', '防御');
      this.overlay.classList.toggle('is-p2', this.pid === 1);
      for (const action of TOUCH_ACTIONS) {
        const btn = this.overlay.querySelector('[data-touch="' + action + '"]');
        if (!btn) continue;
        btn.classList.remove('cooling', 'locked', 'ready');
        const mask = btn.querySelector('.touch-cool');
        const txt = btn.querySelector('.touch-cd');
        if (mask) mask.style.height = '0%';
        if (txt) txt.textContent = '';
      }
    }

    _setButton(action, glyph, label, aria) {
      const btn = this.overlay.querySelector('[data-touch="' + action + '"]');
      if (!btn) return;
      const g = btn.querySelector('.t-glyph');
      const l = btn.querySelector('.t-label');
      if (g && glyph != null) g.textContent = glyph;
      if (l && label != null) l.textContent = label;
      if (aria) btn.setAttribute('aria-label', aria);
    }

    setVirtualKey(code, down) {
      const g = this.game;
      if (down) {
        if (window.ShinobiSound) window.ShinobiSound.unlock();
        g.rawKeys.add(code);
        g.justPressed.add(code);
      } else {
        g.rawKeys.delete(code);
      }
    }

    releaseAll() {
      if (!this.pointers.size) return;
      const codes = new Set();
      for (const rec of this.pointers.values()) {
        rec.btn.classList.remove('pressed');
        codes.add(rec.code);
      }
      this.pointers.clear();
      for (const code of codes) {
        if (this.game && this.game.rawKeys) this.game.rawKeys.delete(code);
      }
    }

    /** 每个渲染帧调用：控制显隐、横屏提示与触屏技能冷却。 */
    update() {
      if (!this.enabled) return;
      const g = this.game;
      const show = (g.mode === 'ai' || g.mode === 'online') &&
        ['intro', 'fight', 'roundEnd'].includes(g.phase) && !g.paused && !g.cutin;
      if (show !== this.visible) {
        this.visible = show;
        if (!show) this.releaseAll();
        this.overlay.classList.toggle('hidden', !show);
        document.body.classList.toggle('touch-play', show);
      }
      // 三态布局：菜单/大厅/选人/结算 竖屏原生排版；开战后的 intro/fight/roundEnd 用横屏战斗。
      // 若系统仍保持竖屏尺寸，则仅对战阶段软件旋转成横屏；大厅不再旋转。
      const portraitWindow = window.innerHeight > window.innerWidth * 1.04;
      const inBattle = (g.mode === 'ai' || g.mode === 'online') && ['intro', 'fight', 'roundEnd'].includes(g.phase);
      const rotateForBattle = portraitWindow && inBattle;
      const layout = rotateForBattle ? 'battle-landscape' : (portraitWindow ? 'portrait' : 'landscape');
      if (layout !== this._layout) {
        this._layout = layout;
        this.rotatedForBattle = rotateForBattle;
        this.releaseAll();
        document.body.classList.toggle('portrait-mode', layout === 'portrait');
        document.body.classList.toggle('force-landscape', rotateForBattle);
        this.game.resize();
      }
      const compact = rotateForBattle ? window.innerWidth <= 410 : (!portraitWindow && window.innerHeight <= 410);
      if (compact !== this._compact) {
        this._compact = compact;
        document.body.classList.toggle('compact-landscape', compact);
      }
      // 静音按钮状态同步
      const mute = $('btn-touch-mute');
      if (mute && window.ShinobiSound) {
        const muted = window.ShinobiSound.muted;
        if (mute.dataset.muted !== String(muted)) {
          mute.dataset.muted = String(muted);
          mute.textContent = muted ? '×' : '♪';
          mute.classList.toggle('is-muted', muted);
        }
      }
      if (show && this.codeMap) this._updateCooldowns(g);
    }

    _updateCooldowns(g) {
      const f = g.fighters[this.pid];
      if (!f) return;
      for (const action of TOUCH_ACTIONS) {
        const btn = this.overlay.querySelector('[data-touch="' + action + '"]');
        if (!btn) continue;
        const mask = btn.querySelector('.touch-cool');
        const txt = btn.querySelector('.touch-cd');
        let pct = 0;
        let text = '';
        let state = '';
        if (action === 'ult') {
          const ch = clamp(f.chakra, 0, 100);
          const full = ch >= 100;
          pct = full ? 0 : (1 - ch / 100) * 100;
          state = full ? 'ready' : 'locked';
        } else {
          const cd = f.cooldowns[action] || 0;
          if (cd > 0.001) {
            const move = f.def.moves[action];
            pct = clamp(cd / ((move && move.cooldown) || 1), 0, 1) * 100;
            text = cd.toFixed(1);
            state = 'cooling';
          }
        }
        const height = pct <= 0.05 ? '0%' : pct.toFixed(1) + '%';
        if (mask && mask.style.height !== height) mask.style.height = height;
        if (txt && txt.textContent !== text) txt.textContent = text;
        btn.classList.toggle('cooling', state === 'cooling');
        btn.classList.toggle('locked', state === 'locked');
        btn.classList.toggle('ready', state === 'ready');
      }
    }
  }

  window.ShinobiTouch = TouchControls;
})();
