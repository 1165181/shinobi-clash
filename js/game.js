/* 忍界对决 · SHINOBI CLASH
 * 主控制器：固定步长战斗循环、输入映射、相机、回合流程与画面合成。
 */
(function () {
  'use strict';

  const W = 1440;
  const H = 810;
  const FLOOR = 704;
  const STEP = 1 / 60;
  const ROUND_TIME = 60;
  const WINS_NEEDED = 2;
  const INTRO_CALL = 0.92;
  const INTRO_END = 1.52;
  const ROUND_END_TIME = 2.42;
  const NET_INPUT_DELAY = 3;        // 联机输入延迟补偿（逻辑帧，60Hz）
  const NET_MAX_STEPS_PER_FRAME = 4;
  const DEFS = window.SHINOBI_CHARACTERS;
  const SOUND = window.ShinobiSound;
  const EMPTY = window.ShinobiFighter.EMPTY_INPUT;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rand = (a, b) => a + Math.random() * (b - a);
  const smooth = (t) => {
    t = clamp(t, 0, 1);
    return t * t * (3 - 2 * t);
  };
  const $ = (id) => document.getElementById(id);

  const KEYMAP = [
    {
      left: ['KeyA'], right: ['KeyD'], jump: ['KeyW'], guard: ['KeyS'],
      attack: ['KeyJ'], skill1: ['KeyK'], skill2: ['KeyL'], ult: ['KeyU']
    },
    {
      left: ['ArrowLeft'], right: ['ArrowRight'], jump: ['ArrowUp'], guard: ['ArrowDown'],
      attack: ['Numpad1', 'Comma', 'Digit1'], skill1: ['Numpad2', 'Period', 'Digit2'],
      skill2: ['Numpad3', 'Slash', 'Digit3'], ult: ['Numpad5', 'ShiftRight', 'Digit4']
    }
  ];

  const GAME_CODES = new Set(['KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyJ', 'KeyK', 'KeyL', 'KeyU',
    'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
    'Numpad1', 'Numpad2', 'Numpad3', 'Numpad5', 'Comma', 'Period', 'Slash', 'ShiftRight',
    'Digit1', 'Digit2', 'Digit3', 'Digit4']);

  class Game {
    constructor() {
      this.canvas = $('game-canvas');
      this.ctx = this.canvas.getContext('2d');
      this.dpr = 1;
      this.stageEl = $('stage');
      this.stage = new window.ShinobiStage();
      this.fx = new window.ShinobiFX(this);
      this.sound = SOUND;
      this.time = 0;
      this.phase = 'menu';
      this.phaseTime = 0;
      this.paused = false;
      this.mode = 'pvp';
      this.round = 1;
      this.roundWins = [0, 0];
      this.roundTime = ROUND_TIME;
      this.roundResult = null;
      this.winnerId = null;
      this.roundEndSlow = false;
      this.hitstop = 0;
      this.shake = 0;
      this.camera = { x: 0 };
      this.projectiles = [];
      this.cutin = null;
      this.acc = 0;
      this.lastTs = 0;
      this.justPressed = new Set();
      this.rawKeys = new Set();
      this._introFlags = { fightShown: false };
      this._roundFlags = { victory: false, banner: false };
      this.Fighter = window.ShinobiFighter;
      this.characters = ['soran', 'hiyan'];
      this.selectMode = null;
      this.selectChars = ['soran', 'hiyan'];
      this.onlinePicks = { host: null, guest: null };
      this.fighters = [
        new this.Fighter(this, 0, 'soran'),
        new this.Fighter(this, 1, 'hiyan')
      ];
      this.ai = new window.ShinobiAI(this, this.fighters[1]);
      this.ui = new window.ShinobiUI(this);
      this.ui.drawPortraits();
      this.touch = new window.ShinobiTouch(this);
      // 联机状态
      this.net = new window.ShinobiOnline(this);
      this.onlineLobbyOpen = false;
      this.onlineFight = null;
      this.roundSeq = 0;
      this._injectedInputs = null;
      this.localWantsRematch = false;
      this.peerWantsRematch = false;
      this.onlineMatchKey = null;
      this._netInbox = new Map();
      this._bindInput();
      this._bindUI();
      this._initSelectUI();
      this.resize();
      this._frame = this._frame.bind(this);
      window.addEventListener('resize', () => this.resize());
      // 调试 / 扩展接口
      window.ShinobiClash = this;
      window.__SHINOBI__ = this;
      requestAnimationFrame(this._frame);
      // 好友打开邀请链接时自动进入联机大厅并加入房间
      try {
        const param = new URLSearchParams(location.search).get('room');
        const inviteCode = param ? param.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5) : '';
        if (inviteCode && inviteCode.length === 5 && this.net.supported) {
          setTimeout(() => this.openOnline(inviteCode), 420);
        }
      } catch (err) {}
    }

    /* ================================================================== */
    /*  输入                                                               */
    /* ================================================================== */

    _bindInput() {
      window.addEventListener('keydown', (e) => this._onKeyDown(e));
      window.addEventListener('keyup', (e) => this._onKeyUp(e));
      window.addEventListener('blur', () => {
        this.rawKeys.clear();
        this.justPressed.clear();
        this.ai.holdJump = false;
      });
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          this.rawKeys.clear();
          this.justPressed.clear();
          this.ai.holdJump = false;
        }
      });
      window.addEventListener('pointerdown', () => { SOUND.unlock(); }, { passive: true });
    }

    _onKeyDown(e) {
      // 房间号输入框获得焦点时，让键盘正常输入文字，不触发战斗键位
      const tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') {
        if (e.code === 'Enter') {
          e.preventDefault();
          if (this.onlineLobbyOpen && e.target.id === 'online-code-input') this._joinOnlineRoom();
        } else if (e.code === 'Escape') {
          e.preventDefault();
          this._closeOnlinePanel();
        }
        return;
      }
      if (GAME_CODES.has(e.code)) {
        e.preventDefault();
      }
      if (e.repeat) return;
      if (SOUND) SOUND.unlock();
      // 菜单中不记录方向键移动，避免切换界面后角色自行走动
      if (GAME_CODES.has(e.code)) {
        this.rawKeys.add(e.code);
        this.justPressed.add(e.code);
      }
      if (e.code === 'KeyM') {
        e.preventDefault();
        this.toggleMute();
        return;
      }
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (this.phase === 'matchEnd') {
          if (e.code === 'Escape') this.returnToMenu();
        } else if (this.paused) {
          this.togglePause();
        } else if (this.phase === 'fight' || this.phase === 'intro' || this.phase === 'roundEnd') {
          this.togglePause();
        }
        return;
      }
      if (e.code === 'Enter' || e.code === 'NumpadEnter') {
        const activeTag = document.activeElement && document.activeElement.tagName;
        if (activeTag === 'BUTTON') return; // 让浏览器原生触发按钮
        if (this.phase === 'menu' && this.onlineLobbyOpen) return;
        if (this.paused) {
          this.togglePause();
        } else if (this.phase === 'menu') {
          this.openSelect('pvp');
        } else if (this.phase === 'matchEnd') {
          if (this.mode === 'online') this.requestRematch();
          else this.startMatch(this.mode);
        }
      }
    }

    _onKeyUp(e) {
      if (GAME_CODES.has(e.code)) e.preventDefault();
      this.rawKeys.delete(e.code);
    }

    _humanInput(pid) {
      const m = KEYMAP[pid];
      const down = (list) => list.some((c) => this.rawKeys.has(c));
      const hit = (list) => list.some((c) => this.justPressed.has(c));
      return {
        left: down(m.left), right: down(m.right), jumpHeld: down(m.jump), guard: down(m.guard),
        jump: hit(m.jump), attack: hit(m.attack), skill1: hit(m.skill1), skill2: hit(m.skill2), ult: hit(m.ult),
        leftPressed: hit(m.left), rightPressed: hit(m.right), dashDir: 0
      };
    }

    /** 手机触屏按钮的虚拟键位入口：与实体键盘共用 rawKeys / justPressed。 */
    setVirtualKey(code, down) {
      if (down) {
        if (SOUND) SOUND.unlock();
        this.rawKeys.add(code);
        this.justPressed.add(code);
      } else {
        this.rawKeys.delete(code);
      }
    }

    _bindUI() {
      const click = (id, fn) => {
        const el = $(id);
        if (!el) return;
        el.addEventListener('click', (e) => {
          SOUND.unlock();
          fn(e);
        });
        el.addEventListener('pointerenter', () => {
          if (SOUND && SOUND.ctx && !SOUND.muted) SOUND.play('hover');
        });
      };
      click('btn-pvp', () => this.openSelect('pvp'));
      click('btn-ai', () => this.openSelect('ai'));
      click('btn-online', () => this.openOnline());
      click('btn-online-create', () => this._createOnlineRoom());
      click('btn-online-join', () => this._joinOnlineRoom());
      click('btn-online-close', () => this._closeOnlinePanel());
      click('btn-online-cancel', () => this._closeOnlinePanel());
      click('btn-online-copy', () => this._copyInvite());
      click('btn-pause', () => this.togglePause());
      click('btn-mute', () => this.toggleMute());
      click('menu-mute', () => this.toggleMute());
      click('btn-resume', () => this.togglePause());
      click('btn-restart', () => this.startMatch(this.mode));
      click('btn-pause-menu', () => this.returnToMenu());
      click('btn-again', () => {
        if (this.mode === 'online') this.requestRematch();
        else this.startMatch(this.mode);
      });
      click('btn-result-menu', () => this.returnToMenu());
      const codeInput = this.ui.el.onlineCode;
      if (codeInput) {
        codeInput.addEventListener('input', () => {
          const clean = codeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
          if (clean !== codeInput.value) codeInput.value = clean;
        });
      }
    }

    /* ================================================================== */
    /*  联机大厅与网络同步                                                 */
    /* ================================================================== */

    /* ------------------------------ 选人 ------------------------------ */

    _initSelectUI() {
      const rows = $('select-rows');
      if (!rows) return;
      const defs = window.SHINOBI_CHARACTERS;
      const html = [0, 1].map((side) => '<div class="select-row" data-side="' + side + '">' +
        '<div class="select-side"><strong>' + (side === 0 ? 'P1' : 'P2') + '</strong><small></small></div>' +
        Object.keys(defs).map((id) => {
          const d = defs[id];
          return '<button class="select-option" type="button" data-side="' + side + '" data-char="' + id + '">' +
            '<span class="so-glyph">' + d.glyph + '</span><span class="so-text"><span class="so-name">' + d.name + '</span>' +
            '<span class="so-sub">' + d.title + ' · ' + d.role + '</span></span></button>';
        }).join('') + '</div>').join('');
      rows.innerHTML = html;
      rows.addEventListener('click', (e) => {
        const btn = e.target.closest('.select-option');
        if (!btn || btn.disabled) return;
        this._pickCharacter(Number(btn.dataset.side), btn.dataset.char);
      });
      const back = $('btn-select-back');
      const go = $('btn-select-go');
      if (back) back.addEventListener('click', () => this.cancelSelect());
      if (go) go.addEventListener('click', () => this._confirmSelect());
    }

    openSelect(mode, opts) {
      if (!['pvp', 'ai', 'online'].includes(mode)) return;
      if (this.phase !== 'menu' && this.phase !== 'matchEnd') return;
      SOUND.unlock();
      SOUND.play('click');
      this.selectMode = mode;
      const screen = $('select-screen');
      if (mode === 'online') {
        this.mode = 'online';
        this.net.inMatch = true;
        this.onlineLobbyOpen = false;
        this.onlinePicks = { host: null, guest: null };
        this.peerWantsRematch = false;
        this.localWantsRematch = false;
        this._stripInviteParam();
        this.ui.el.onlinePanel.classList.add('hidden');
      } else {
        this.selectChars = this.characters.slice();
      }
      this.ui.el.menu.classList.add('hidden');
      this.ui.el.menu.classList.remove('is-active');
      this.ui.el.result.classList.add('hidden');
      this.ui.el.hud.classList.add('hidden');
      if (screen) screen.classList.remove('hidden');
      this._renderSelect();
    }

    _selectRoleName(side) {
      if (this.selectMode === 'online') return side === 0 ? 'P1 · 房主' : 'P2 · 客人';
      if (this.selectMode === 'ai' && side === 1) return 'P2 · 电脑';
      return side === 0 ? 'P1 · 玩家一' : 'P2 · 玩家二';
    }

    _renderSelect() {
      const mode = this.selectMode;
      if (!mode) return;
      const screen = $('select-screen');
      if (!screen) return;
      const localSide = mode === 'online' ? (this.net.role === 'guest' ? 1 : 0) : -1;
      const localRole = this.net.role || 'host';
      const localPicked = mode === 'online' ? this.onlinePicks[localRole] : null;
      const peerRole = localRole === 'host' ? 'guest' : 'host';
      const peerChar = mode === 'online' ? this.onlinePicks[peerRole] : null;
      const selected = mode === 'online' ? [this.onlinePicks.host, this.onlinePicks.guest] : this.selectChars;
      for (let side = 0; side < 2; side++) {
        const row = screen.querySelector('.select-row[data-side="' + side + '"]');
        if (!row) continue;
        const strong = row.querySelector('.select-side strong');
        const small = row.querySelector('.select-side small');
        if (strong) strong.textContent = this._selectRoleName(side);
        if (small) {
          if (mode === 'online') small.textContent = side === localSide ? (localPicked ? '已锁定 ' + window.SHINOBI_CHARACTERS[localPicked].name : '请选择你的忍者') : (peerChar ? '对手已选 ' + window.SHINOBI_CHARACTERS[peerChar].name : '等待对手选择…');
          else small.textContent = selected[side] ? '当前：' + window.SHINOBI_CHARACTERS[selected[side]].name : '尚未选择';
        }
        row.querySelectorAll('.select-option').forEach((btn) => {
          const isSelected = selected[side] === btn.dataset.char;
          btn.classList.toggle('selected', isSelected);
          let disabled = false;
          if (mode === 'online') disabled = side !== localSide || !!localPicked;
          btn.disabled = disabled;
          btn.classList.toggle('dimmed', mode === 'online' && !isSelected && (side !== localSide || !!localPicked));
        });
      }
      const hint = $('select-hint');
      if (hint) {
        if (mode === 'online') hint.textContent = localPicked ? (peerChar ? '双方已选择，正在进入对决…' : '已选择 ' + window.SHINOBI_CHARACTERS[localPicked].name + '，等待对手选择…') : (peerChar ? '对手已选择 ' + window.SHINOBI_CHARACTERS[peerChar].name + '，请选择你的忍者。' : '双方各自选择一名忍者，双方确认后自动开战。');
        else if (mode === 'ai') hint.textContent = '选择你与电脑的出战忍者，然后点击开始对决。';
        else hint.textContent = 'P1 与 P2 各选一名忍者，点击开始对决进入战场。';
      }
      const go = $('btn-select-go');
      const back = $('btn-select-back');
      if (go) go.classList.toggle('hidden', mode === 'online');
      if (back) {
        const b = back.querySelector('b'); const s = back.querySelector('small');
        if (b) b.textContent = mode === 'online' ? '离开房间' : '返回';
        if (s) s.textContent = mode === 'online' ? '回到主菜单' : '重新选择模式';
      }
    }

    _pickCharacter(side, charId) {
      if (!window.SHINOBI_CHARACTERS[charId]) return;
      SOUND.unlock(); SOUND.play('click');
      if (this.selectMode === 'online') {
        const localSide = this.net.role === 'guest' ? 1 : 0;
        if (side !== localSide || !this.net.role || this.onlinePicks[this.net.role]) return;
        this.onlinePicks[this.net.role] = charId;
        this.net.send({ type: 'pick', charId });
      } else {
        this.selectChars[side] = charId;
      }
      this._renderSelect();
    }

    _confirmSelect() {
      if (!this.selectMode || this.selectMode === 'online') return;
      const mode = this.selectMode;
      this.selectMode = null;
      const screen = $('select-screen');
      if (screen) screen.classList.add('hidden');
      SOUND.play('fight');
      this.startMatch(mode, this.selectChars.slice());
    }

    cancelSelect() {
      SOUND.play('back');
      if (this.selectMode === 'online' || this.net.role) {
        this.returnToMenu();
        return;
      }
      this.selectMode = null;
      const screen = $('select-screen');
      if (screen) screen.classList.add('hidden');
      this.ui.showMenu();
    }

    _applyCharacters(chars) {
      const keys = Object.keys(DEFS);
      const picks = [0, 1].map((i) => keys.includes(chars && chars[i]) ? chars[i] : this.characters[i]);
      this.characters = picks;
      this.fighters = [new this.Fighter(this, 0, picks[0]), new this.Fighter(this, 1, picks[1])];
      this.ai = new window.ShinobiAI(this, this.fighters[1]);
      if (this.ui && this.ui.applyFighterInfo) this.ui.applyFighterInfo(this.fighters);
    }

    /* ---------------------------- 选人结束 ---------------------------- */

    openOnline(autoCode) {
      if (this.phase !== 'menu') return;
      SOUND.unlock();
      this.onlineLobbyOpen = true;
      this.ui.showOnlinePanel();
      if (autoCode) this.ui.el.onlineCode.value = String(autoCode).toUpperCase().slice(0, 5);
      if (!this.net.supported) {
        this.ui.showOnlineUnsupported();
        return;
      }
      if (this.net.connected) {
        if (autoCode) {
          this._joinOnlineRoom();
        } else {
          this.ui.showOnlineEntry('联机服务已连接，可以创建或加入房间', 'ok');
          setTimeout(() => { try { if (this.onlineLobbyOpen && this.phase === 'menu') this.ui.el.btnOnlineCreate.focus({ preventScroll: true }); } catch (err) {} }, 50);
        }
        return;
      }
      this.ui.setOnlineBusy(true);
      this.ui.setOnlineMessage('正在连接联机服务器…', 'busy');
      this.net.connect().then(() => {
        if (!this.onlineLobbyOpen || this.phase !== 'menu') return;
        if (autoCode) {
          this._joinOnlineRoom();
        } else {
          this.ui.setOnlineBusy(false);
          this.ui.showOnlineEntry('联机服务已连接，可以创建或加入房间', 'ok');
          setTimeout(() => { try { if (this.onlineLobbyOpen && this.phase === 'menu') this.ui.el.btnOnlineCreate.focus({ preventScroll: true }); } catch (err) {} }, 50);
        }
      }).catch((err) => {
        if (!this.onlineLobbyOpen) return;
        this.ui.setOnlineBusy(false);
        this.ui.showOnlineEntry(err && err.message ? err.message : '无法连接联机服务器', 'error');
      });
    }

    _ensureOnlineConnection() {
      if (this.net.connected) return Promise.resolve();
      return this.net.connect();
    }

    _createOnlineRoom() {
      if (!this.onlineLobbyOpen) return;
      this.ui.setOnlineBusy(true);
      this.ui.setOnlineMessage('正在创建房间…', 'busy');
      this._ensureOnlineConnection().then(() => {
        if (!this.onlineLobbyOpen) return;
        if (!this.net.send({ type: 'create' })) throw new Error('连接已断开，请重试');
      }).catch((err) => {
        if (!this.onlineLobbyOpen) return;
        this.ui.setOnlineBusy(false);
        this.ui.showOnlineEntry(err.message || '创建房间失败，请确认联机服务器正在运行', 'error');
      });
    }

    _joinOnlineRoom() {
      if (!this.onlineLobbyOpen) return;
      const input = this.ui.el.onlineCode;
      const code = String(input.value || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
      input.value = code;
      if (code.length !== 5) {
        this.ui.showOnlineEntry('请输入好友发来的 5 位房间号', 'error');
        try { input.focus({ preventScroll: true }); } catch (err) {}
        return;
      }
      this.ui.setOnlineBusy(true);
      this.ui.setOnlineMessage('正在加入房间 ' + code + '…', 'busy');
      this._ensureOnlineConnection().then(() => {
        if (!this.onlineLobbyOpen) return;
        if (!this.net.send({ type: 'join', code })) throw new Error('连接已断开，请重试');
      }).catch((err) => {
        if (!this.onlineLobbyOpen) return;
        this.ui.setOnlineBusy(false);
        this.ui.showOnlineEntry(err.message || '加入房间失败，请确认联机服务器正在运行', 'error');
      });
    }

    _closeOnlinePanel() {
      if (this.phase !== 'menu') return;
      if (this.net.role || this.net.connected) this.net.leave();
      this.net.role = null;
      this.net.code = null;
      this.net.inMatch = false;
      this.onlineLobbyOpen = false;
      this._stripInviteParam();
      this.ui.hideOnlinePanel();
      SOUND.play('back');
      try { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); } catch (err) {}
    }

    _stripInviteParam() {
      try {
        if (location.search && history.replaceState) {
          const u = new URL(location.href);
          u.searchParams.delete('room');
          history.replaceState(null, '', u.pathname + u.search + u.hash);
        }
      } catch (err) {}
    }

    _copyInvite() {
      const input = this.ui.el.inviteLink;
      const text = input.value;
      if (!text) return;
      const done = (ok) => this.ui.showToast(ok ? '邀请链接已复制，发给好友吧' : '请手动复制邀请链接发给好友', 2300);
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text).then(() => done(true)).catch(() => {
          let ok = false;
          try { input.focus(); input.select(); ok = document.execCommand('copy'); } catch (err) {}
          done(ok);
        });
      } else {
        let ok = false;
        try { input.focus(); input.select(); ok = document.execCommand('copy'); } catch (err) {}
        done(ok);
      }
    }

    _buildInviteUrl(msg) {
      const code = msg.code || this.net.code || '';
      const path = location.pathname && location.pathname !== '/' ? location.pathname : '/';
      const host = location.hostname;
      const localHost = host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]';
      // 公网部署：邀请链接必须沿用玩家实际打开的公网 origin（HTTPS + 443），
      // 不能使用服务器内部的监听端口（例如 Railway/Render 注入的 PORT=10000 或本机 3000）。
      if (!localHost) return location.origin + path + '?room=' + encodeURIComponent(code);
      // 本机 localhost 测试：优先换成服务器检测到的局域网地址，方便直接发给同一 Wi-Fi 的手机。
      if (msg.lanHost) {
        const scheme = location.protocol === 'https:' ? 'https:' : 'http:';
        const port = msg.port || location.port || (scheme === 'https:' ? '443' : '80');
        const portPart = (scheme === 'http:' && String(port) === '80') || (scheme === 'https:' && String(port) === '443') ? '' : ':' + port;
        return scheme + '//' + msg.lanHost + portPart + path + '?room=' + encodeURIComponent(code);
      }
      return location.origin + path + '?room=' + encodeURIComponent(code);
    }

    onNetOpen() {
      // 连接成功后的界面状态在 openOnline / 创建 / 加入 的 Promise 中处理
    }

    onNetMessage(msg) {
      if (!msg || !msg.type) return;
      switch (msg.type) {
        case 'room': {
          this.net.role = msg.role;
          this.net.code = msg.code;
          this.net.inMatch = false;
          this._lastRoomInfo = msg;
          if (msg.role === 'host') {
            this.ui.showWaitingRoom(msg.code, this._buildInviteUrl(msg));
            this.ui.setOnlineMessage('把房间号或邀请链接发给好友吧', 'busy');
          } else {
            this.ui.setOnlineMessage('已找到房间 ' + msg.code + '，正在同步入场…', 'ok');
          }
          break;
        }
        case 'start': {
          this._onOnlineStart(msg);
          break;
        }
        case 'pickPhase': {
          this.onlineMatchKey = (msg.code || this.net.code) + ':' + msg.matchId;
          this.openSelect('online', { rematch: !!msg.rematch });
          break;
        }
        case 'opponentPick': {
          if (this.selectMode !== 'online' || !msg.role) return;
          this.onlinePicks[msg.role] = msg.charId;
          this._renderSelect();
          break;
        }
        case 'input': {
          this._onRemoteInput(msg);
          break;
        }
        case 'rematchRequest': {
          if (this.mode !== 'online' || (this.phase !== 'matchEnd' && this.phase !== 'roundEnd')) return;
          this.peerWantsRematch = true;
          if (this.phase === 'matchEnd') {
            if (!this.localWantsRematch) {
              this.ui.setRematchState(false, true);
              this.ui.showToast('对手已请求再战 · 点击「再战一场」接受', 2800);
            }
          }
          break;
        }
        case 'peerLeft': {
          this._onPeerLeft(msg);
          break;
        }
        case 'error': {
          if (this.phase === 'menu' && this.onlineLobbyOpen) {
            this.net.role = null;
            this.net.code = null;
            this.ui.setOnlineBusy(false);
            this.ui.showOnlineEntry(msg.message || '联机房间出现错误', 'error');
          } else if (this.mode === 'online' && this.net.inMatch) {
            this._abortOnlineMatch(msg.message || '联机连接已中断');
          }
          break;
        }
        default:
          break;
      }
    }

    _onPeerLeft(msg) {
      if (msg.beforeStart) {
        if (this.phase === 'menu' && this.onlineLobbyOpen && this.net.role === 'host') {
          this.ui.setOnlineMessage('好友已离开，房间仍然有效，等待下一位对手加入…', 'busy');
        }
        return;
      }
      if (this.phase === 'menu' && this.onlineLobbyOpen) {
        this.net.role = null;
        this.net.code = null;
        this.ui.setOnlineBusy(false);
        this.ui.showOnlineEntry(msg.roomClosed === false ? '对手已离开房间' : '房间已关闭，请重新创建或加入', 'error');
        return;
      }
      if (this.mode === 'online' && this.net.inMatch) {
        this.net.inMatch = false;
        this.returnToMenu();
        this.ui.showToast('对手已离开房间，对决结束', 3200);
      }
    }

    onNetClose(wasConnected, closedByUser) {
      if (closedByUser) return;
      if (this.mode === 'online' && this.net.inMatch) {
        this.net.inMatch = false;
        this.returnToMenu();
        this.ui.showToast('与联机服务器的连接已断开', 3200);
      } else if (this.onlineLobbyOpen && this.phase === 'menu') {
        this.net.role = null;
        this.net.code = null;
        this.ui.setOnlineBusy(false);
        this.ui.showOnlineEntry('与联机服务器的连接已断开，请确认服务器正在运行后重试', 'error');
      }
    }

    _abortOnlineMatch(message) {
      if (this.mode !== 'online') return;
      this.net.inMatch = false;
      this.selectMode = null;
      this.onlinePicks = { host: null, guest: null };
      this.returnToMenu();
      this.ui.showToast(message || '联机连接已中断', 3200);
    }

    requestRematch() {
      if (this.mode !== 'online' || this.phase !== 'matchEnd') return;
      if (this.localWantsRematch) return;
      this.net.send({ type: 'rematch' });
      this.localWantsRematch = true;
      this.ui.setRematchState(true, false);
      this.ui.showToast(this.peerWantsRematch ? '已接受再战 · 等待对手入场…' : '已请求再战 · 等待对手确认…', 2200);
    }

    _onOnlineStart(msg) {
      if (!this.net.role) return;
      const newKey = (msg.code || this.net.code) + ':' + msg.matchId;
      const chosen = msg.chars && [msg.chars.host, msg.chars.guest];
      const chars = chosen && chosen.every((c) => DEFS[c]) ? chosen : ['soran', 'hiyan'];
      this.onlineMatchKey = newKey;
      this.net.inMatch = true;
      this.onlineLobbyOpen = false;
      this.localWantsRematch = false;
      this.peerWantsRematch = false;
      this.selectMode = null;
      const screen = $('select-screen');
      if (screen) screen.classList.add('hidden');
      this._stripInviteParam();
      this.startMatch('online', chars);
      const localName = DEFS[chars[this.net.role === 'host' ? 0 : 1]].name;
      this.ui.showToast((msg.rematch ? '双方已确认再战 · 你操控' : '选人完成 · 你操控') + localName, 2400);
    }

    _onRemoteInput(msg) {
      if (this.mode !== 'online' || !this.onlineMatchKey) return;
      if (msg.matchKey !== this.onlineMatchKey) return;
      const roundId = msg.roundId | 0;
      const tick = msg.tick | 0;
      if (tick < 0 || tick > 1000000 || roundId <= 0) return;
      if (!this._netInbox) this._netInbox = new Map();
      let inbox = this._netInbox.get(roundId);
      if (!inbox) {
        inbox = new Map();
        this._netInbox.set(roundId, inbox);
      }
      if (inbox.size < 1500) inbox.set(tick, msg.mask | 0);
    }

    resize() {
      let vw = window.innerWidth || W;
      let vh = window.innerHeight || H;
      if (this.touch && this.touch.enabled && this.touch.rotatedForBattle) {
        const tmp = vw; vw = vh; vh = tmp;
      }
      const scale = Math.min(vw / W, vh / H);
      this.stageEl.style.setProperty('--stage-scale', String(scale));
      // 让画布后备分辨率跟随舞台缩放，1080p / 2K / 高 DPI 屏幕上保持锐利
      const dpr = Math.min(2.25, Math.max(1, (window.devicePixelRatio || 1) * scale));
      if (this.dpr !== dpr || this.canvas.width !== Math.round(W * dpr)) {
        this.dpr = dpr;
        this.canvas.width = Math.round(W * dpr);
        this.canvas.height = Math.round(H * dpr);
      }
    }

    /* ================================================================== */
    /*  流程控制                                                           */
    /* ================================================================== */

    startMatch(mode, chars) {
      SOUND.unlock();
      SOUND.play('click');
      this.mode = mode === 'ai' || mode === 'online' ? mode : 'pvp';
      if (Array.isArray(chars) && chars.length === 2) this._applyCharacters(chars);
      this.paused = false;
      if (this.touch) this.touch.configure(this.mode);
      this.selectMode = null;
      const selectScreen = $('select-screen');
      if (selectScreen) selectScreen.classList.add('hidden');
      this.phase = 'intro';
      this.phaseTime = 0;
      this.round = 1;
      this.roundSeq = 0;
      this.roundWins = [0, 0];
      this.roundResult = null;
      this.winnerId = null;
      this.hitstop = 0;
      this.shake = 0;
      this.cutin = null;
      this.onlineFight = null;
      this._injectedInputs = null;
      this.localWantsRematch = false;
      this.peerWantsRematch = false;
      if (this.mode === 'online') {
        this._netInbox = new Map();
      } else {
        this.onlineMatchKey = null;
        this._netInbox = new Map();
      }
      this.acc = 0;
      this.rawKeys.clear();
      this.justPressed.clear();
      this.projectiles = [];
      this.fx.clear();
      this.fx.marks = [];
      this.fighters[0].resetStats();
      this.fighters[1].resetStats();
      this.fighters[0].trail = [];
      this.fighters[1].trail = [];
      this.camera.x = 0;
      this.ui.enterMatch(this.mode);
      this.ui.setTip(this.mode === 'online'
        ? '联机对战 · 输入延迟 3 帧 · 双方实时同步'
        : window.innerWidth < 900 ? '双击方向闪步 · 看准时机防御' : '双击方向闪步 · 看准时机防御 · 奥义需集满查克拉');
      this._beginRound();
    }

    returnToMenu() {
      if (this.net && (this.net.role || this.net.inMatch || this.net.connected)) {
        this.net.leave();
      }
      this.net.inMatch = false;
      this.selectMode = null;
      this.onlinePicks = { host: null, guest: null };
      this.onlineLobbyOpen = false;
      this.onlineFight = null;
      this._injectedInputs = null;
      this.localWantsRematch = false;
      this.peerWantsRematch = false;
      this.onlineMatchKey = null;
      this._netInbox = new Map();
      this.mode = 'pvp';
      this.paused = false;
      this.phase = 'menu';
      this.phaseTime = 0;
      this.hitstop = 0;
      this.shake = 0;
      this.cutin = null;
      this.camera.x = 0;
      this.rawKeys.clear();
      this.justPressed.clear();
      this.projectiles = [];
      this.fx.clear();
      this.fx.marks = [];
      this.fighters[0].resetRound(410, 1);
      this.fighters[1].resetRound(1030, -1);
      this.fighters[0].resetStats();
      this.fighters[1].resetStats();
      this.ai.reset();
      if (this.touch) this.touch.releaseAll();
      this.ui.showMenu();
      try { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); } catch (err) {}
    }

    togglePause() {
      if (!['fight', 'intro', 'roundEnd'].includes(this.phase)) return;
      if (this.mode === 'online') {
        this.ui.showToast('联机对战双方实时同步，无法单人暂停；结算后可再战或离开房间', 2900);
        return;
      }
      if (this.paused) {
        this.paused = false;
        this.ui.showPause(false);
        this.rawKeys.clear();
        this.justPressed.clear();
        this.acc = 0;
        SOUND.play('back');
        try { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); } catch (err) {}
      } else {
        this.paused = true;
        if (this.touch) this.touch.releaseAll();
        this.rawKeys.clear();
        this.justPressed.clear();
        this.ai.holdJump = false;
        this.ui.showPause(true);
        SOUND.play('click');
      }
    }

    toggleMute() {
      SOUND.unlock();
      const muted = SOUND.toggleMute();
      this.ui.setMuted(muted);
      if (!muted) SOUND.play('click');
    }

    _beginRound() {
      this.roundSeq = (this.roundSeq || 0) + 1;
      this.onlineFight = null;
      this._injectedInputs = null;
      this.phase = 'intro';
      this.phaseTime = 0;
      this.hitstop = 0;
      this.shake = 0;
      this.cutin = null;
      this.roundTime = ROUND_TIME;
      this.roundResult = null;
      this.winnerId = null;
      this.roundEndSlow = false;
      this.projectiles = [];
      this.fx.clear();
      this.introFlags = { fightShown: false };
      this.roundFlags = { victory: false, banner: false };
      this.ai.reset();
      this.camera.x = 0;
      this.fighters[0].resetRound(410, 1);
      this.fighters[1].resetRound(1030, -1);
      this.ui.prepareRound(this.fighters);
      const cn = ['一', '二', '三'][Math.min(2, this.round - 1)];
      this.ui.announce({
        type: 'round',
        glyph: cn,
        main: this.round === 3 ? '决胜回合' : '第' + cn + '回合',
        sub: 'ROUND ' + this.round + (this.round === 3 ? ' · FINAL ROUND' : '')
      }, 1100);
      SOUND.play('roundStart');
    }

    _finishRound() {
      const res = this.roundResult;
      if (!res) return;
      const w = res.winnerId;
      if (w >= 0 && this.roundWins[w] >= WINS_NEEDED) {
        this._finishMatch(w);
        return;
      }
      if (w >= 0) this.round++;
      // 平局则重赛本回合，回合数不变
      this._beginRound();
    }

    _finishMatch(winnerId) {
      this.phase = 'matchEnd';
      this.phaseTime = 0;
      this.paused = false;
      this.cutin = null;
      this.hitstop = 0;
      this.winnerId = winnerId;
      if (this.touch) this.touch.releaseAll();
      if (this.mode === 'online') {
        this.net.inMatch = true;
        this.localWantsRematch = false;
      }
      this.rawKeys.clear();
      this.justPressed.clear();
      SOUND.play('victory');
      this.ui.showResult({
        winnerId,
        roundWins: this.roundWins.slice(),
        fighters: this.fighters,
        mode: this.mode
      });
      if (this.mode === 'online') {
        this.ui.setRematchState(false, this.peerWantsRematch);
        if (this.peerWantsRematch) this.ui.showToast('对手已请求再战 · 点击「再战一场」接受', 2800);
      }
    }

    _showRoundBanner() {
      const res = this.roundResult;
      if (!res) return;
      const w = res.winnerId;
      if (w === -1) {
        this.ui.announce({ type: 'winner', glyph: '和', main: '平局', sub: 'DRAW · 重赛本回合' }, 1400);
      } else {
        const def = this.fighters[w].def;
        this.ui.announce({
          type: 'winner', glyph: def.glyph, main: def.name + ' 胜', winner: def.id,
          sub: 'ROUND ' + this.round + ' · ' + (res.reason === 'ko' ? 'K.O.' : 'TIME UP · 体力占优')
        }, 1400);
      }
    }

    /* ================================================================== */
    /*  战斗事件回调                                                       */
    /* ================================================================== */

    onMoveEvent(ent, ev) {
      if (ev.type === 'projectile') {
        this.projectiles.push(new window.ShinobiProjectile(this, ent, ev));
      } else {
        this.fx.handleEvent(ent, ev);
      }
      if (ev.sfx) SOUND.play(ev.sfx);
    }

    onUltStart(attacker, m) {
      const def = attacker.def;
      this.cutin = {
        ownerId: attacker.id, charId: def.id, moveName: m.name, subtitle: m.cutinSub || def.role,
        duration: m.cutin || 0.55, t: 0, seed: Math.random() * 10
      };
      SOUND.play(def.id === 'hiyan' ? 'ultChargeFire' : 'ultCharge');
      this.fx.addRing({ x: attacker.x, y: FLOOR - 3, radius: 22, grow: 130, color: def.theme, life: 0.5, width: 5, ellipse: 0.28 });
      this.fx.addFlash(def.theme, 0.12, 0.22);
      this.shake = Math.max(this.shake, 0.35);
    }

    onChakraFull(f) {
      SOUND.play('ultReady');
      this.fx.addRing({ x: f.x, y: f.y - 108, radius: 38, grow: 82, color: f.def.theme, life: 0.48, width: 4 });
      this.fx.addRing({ x: f.x, y: FLOOR - 3, radius: 18, grow: 90, color: f.def.themeLight, life: 0.5, width: 3, ellipse: 0.3 });
      this.fx.addText(f.x, f.y - 224, '奥义就绪', {
        size: 24, color: f.def.themeLight, life: 1.05, vy: -48, vx: 0, heavy: false, stroke: '#07111e'
      });
    }

    onDenied(f, kind) {
      if (f._denyAt && this.time < f._denyAt) return;
      f._denyAt = this.time + 0.32;
      SOUND.play('deny');
      this.ui.flashDenied(f.id, kind);
    }

    onKnockdown(f) {
      // 击倒落地：少量尘土与冲击环
      this.fx.addRing({ x: f.x, y: FLOOR - 2, radius: 10, grow: 52, color: 'rgba(206,215,240,.42)', life: 0.26, width: 3, ellipse: 0.3 });
    }

    applyHit(attacker, target, data, meta) {
      meta = meta || {};
      if (this.phase !== 'fight' || target.hp <= 0 || target.invuln > 0 || target.state === 'ko' || target.state === 'knockdown') {
        return null;
      }
      const td = target.def;
      const ad = attacker.def;
      const dir = meta.dir ? Math.sign(meta.dir) || 1 : attacker.facing;
      const isUlt = !!meta.isUlt || meta.kind === 'windDragon' || meta.kind === 'phoenix' || meta.moveId === 'ult';
      let blocked = false;
      let guardBroken = false;
      let dmg;

      if (!data.unblockable && target.state === 'guard' && target.grounded) {
        blocked = true;
        const gdmg = data.dmg * (data.guardDamage != null ? data.guardDamage : 0.46);
        target.guardHP -= gdmg;
        if (target.guardHP <= 0) {
          target.guardHP = 0;
          blocked = false;
          guardBroken = true;
          target.guardRegenDelay = 1.55;
        }
      }

      const hadCombo = target.comboTimer > 0 && target.comboCount > 0;
      if (blocked) {
        dmg = Math.max(1, Math.round(data.dmg * (data.chip != null ? data.chip : 0.14)));
        target.guardFlash = 0.17;
        target.guardRegenDelay = 1.05;
        target.guardStun = Math.max(target.guardStun, 0.16);
        target.vx = dir * Math.max(135, (data.kbx || 200) * 0.42);
        target.comboCount = 0;
        target.comboTimer = 0;
        target.comboDamage = 0;
      } else if (guardBroken) {
        dmg = Math.round(data.dmg * 0.72);
      } else {
        let mult = 1;
        if (!data.noScale) {
          const nextCount = hadCombo ? target.comboCount + 1 : 1;
          mult = Math.max(0.55, 1 - (nextCount - 1) * 0.085);
        }
        dmg = Math.max(1, Math.round(data.dmg * mult));
      }

      const hpBefore = target.hp;
      target.hp = Math.max(0, target.hp - dmg);
      const actual = hpBefore - target.hp;
      const ko = target.hp <= 0;
      attacker.stats.damage += actual;

      if (!blocked) {
        const comboCount = hadCombo ? target.comboCount + 1 : 1;
        const comboDamage = (hadCombo ? target.comboDamage : 0) + dmg;
        target.comboCount = comboCount;
        target.comboDamage = comboDamage;
        target.comboTimer = 1.36;
        if (comboCount > attacker.stats.maxCombo) attacker.stats.maxCombo = comboCount;
        attacker.stats.hits++;
        if (isUlt) attacker.stats.ultHits++;
        // 打断目标动作
        target.state = 'hit';
        target.stateTime = 0;
        target.moveId = null;
        target.buffer = {};
        target.invisible = false;
        target.phasing = false;
        target.guardStun = 0;
        target.guardFlash = 0;
        target.airAttackUsed = false;
        target.jumpCut = true;
        target._vanished = false;
        target._appeared = false;
        const weight = td.stats.weight || 1;
        target.vx = (dir * (data.kbx != null ? data.kbx : 240)) / weight;
        const launch = data.kby != null && data.kby < 0;
        if (launch) {
          target.vy = data.kby / weight;
          target.grounded = false;
          target.y -= 2;
          target.airJumps = 0;
        } else if (guardBroken) {
          target.vy = Math.min(data.kby || 0, -160);
          target.grounded = false;
          target.y -= 2;
          target.airJumps = 0;
        } else if (data.kby != null && data.kby > 0 && !target.grounded) {
          target.vy = data.kby;
        }
        target.hitstunTimer = guardBroken ? 0.75 : (data.hitstun != null ? data.hitstun : 0.3);
        target.flash = 0.16;
        target.invuln = 0;
      } else {
        target.flash = Math.max(target.flash, 0.05);
      }

      // 查克拉积蓄
      const gainScale = isUlt ? 0.55 : 1;
      attacker.gainChakra(actual * ad.stats.chakraDeal * (blocked ? 0.2 : 1) * gainScale);
      target.gainChakra(dmg * td.stats.chakraTake * (blocked ? 0.35 : 1));

      // 命中位置与反馈
      let hitX;
      let hitY;
      if (meta.projectile) {
        hitX = clamp(meta.sourceX, target.x - 38, target.x + 38);
        hitY = clamp(meta.sourceY, target.y - 178, target.y - 62);
      } else {
        hitX = target.x - dir * 16;
        hitY = target.y - 122;
      }
      const power = data.unblockable ? 2 : (data.heavy || dmg >= 88 ? 1 : 0);
      if (blocked) {
        target.flash = 0.05;
        this.fx.texts = this.fx.texts.filter((tx) => !tx.isCombat);
        this.fx.blockSparks(hitX, hitY, dir);
        this.fx.addText(target.x, target.y - 190, '格挡', { size: 19, color: '#cbe9ff', heavy: false, life: 0.46, vy: -38, stroke: '#06101e', isCombat: true });
        SOUND.play('block');
        this.shake = Math.max(this.shake, 0.14);
        this.hitstop = Math.max(this.hitstop, 0.032);
      } else {
        // 同一时间只保留最新一击的战斗飘字，避免连击数字与破防提示互相遮挡
        this.fx.texts = this.fx.texts.filter((tx) => !tx.isCombat);
        if (guardBroken) {
          this.fx.addRing({ x: hitX, y: hitY, radius: 26, grow: 130, color: '#ffe0aa', life: 0.36, width: 10 });
          this.fx.addRing({ x: hitX, y: hitY, radius: 20, grow: 90, color: '#9fdfff', life: 0.3, width: 5 });
          for (let i = 0; i < 10; i++) {
            const a = rand(0, Math.PI * 2);
            const sp = rand(180, 520);
            this.fx.add({ kind: 'shard', x: target.x + rand(-18, 18), y: target.y - rand(94, 150), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 90, gravity: 1000, drag: 1.4, life: rand(0.35, 0.65), size: rand(5, 11), color: 'rgba(131,214,255,.75)', rot: rand(0, 6), vr: rand(-12, 12), alpha: 0.9 });
          }
          this.fx.addText(target.x, target.y - 218, '破防!', { size: 35, color: '#ffe0ad', heavy: true, life: 1.05, vy: -70, stroke: '#27121d', isCombat: true });
          SOUND.play('guardBreak');
          this.shake = Math.max(this.shake, 0.78);
          this.hitstop = Math.max(this.hitstop, 0.09);
        } else {
          SOUND.play(power >= 1 ? 'heavyHit' : 'hit');
          this.shake = Math.max(this.shake, clamp(0.24 + dmg * 0.0046 + (data.heavy ? 0.2 : 0), 0.25, 1.08));
          this.hitstop = Math.max(this.hitstop, data.hitstop != null ? data.hitstop : (power >= 1 ? 0.075 : 0.045));
          if (ad.id === 'hiyan') this.fx.flameHit(hitX, hitY, dir, power >= 1 ? 0.72 : 0.3);
          if (power >= 1) this.fx.addMark(target.x, FLOOR, ad.id === 'hiyan' ? '#ff8b42' : '#5ceee5', 80, 2.8);
        }
        this.fx.hitSparks(hitX, hitY, ad.id, power, dir);
        this.fx.addText(target.x, target.y - (guardBroken ? 163 : 180), String(dmg), {
          size: guardBroken ? 30 : power >= 2 ? 48 : power === 1 ? 39 : 29,
          color: guardBroken ? '#ffe0ad' : power >= 2 ? ad.themeLight : power === 1 ? '#ffe6ab' : '#ffffff',
          heavy: !guardBroken && power >= 1, life: power >= 2 ? 1.1 : power === 1 ? 0.95 : 0.76,
          vx: guardBroken ? 0 : rand(-22, 22), vy: guardBroken ? -70 : power >= 2 ? -108 : -82, stroke: '#06101e', isDamage: true, isCombat: true
        });
      }

      if (ko) {
        this._onKO(attacker, target, isUlt);
      }
      return { blocked, guardBroken, ko, dmg, hit: true };
    }

    _onKO(attacker, target, isUlt) {
      if (this.phase !== 'fight') return;
      this.phase = 'roundEnd';
      this.phaseTime = 0;
      this.roundResult = { winnerId: attacker.id, reason: 'ko' };
      this.roundWins[attacker.id]++;
      this.winnerId = attacker.id;
      this.roundEndSlow = true;
      this.roundFlags = { victory: false, banner: false };
      this.hitstop = 0;
      this.cutin = null;
      // 目标进入 KO，保留击飞速度完成倒地演出
      target.state = 'ko';
      target.stateTime = 0;
      target.moveId = null;
      target.hitstunTimer = 0;
      target.invisible = false;
      target.phasing = false;
      target.buffer = {};
      target.koLanded = target.grounded;
      // 清除仍在场上的忍术
      for (const p of this.projectiles) {
        p.dead = true;
        if (p.kind === 'fireball') this.fx.flameHit(p.x, p.y, p.dir, 0.4);
      }
      this.projectiles = [];
      SOUND.play('ko');
      this.ui.announce({ type: 'ko', glyph: '终', main: 'K.O.', sub: '胜负已分' }, 880);
      this.fx.addFlash('#fff7e8', 0.11, 0.18);
      this.fx.addRing({ x: target.x, y: target.y - 115, radius: 30, grow: 260, color: attacker.def.themeLight, life: 0.55, width: 12 });
      this.shake = Math.max(this.shake, 1.0);
    }

    onTimeout() {
      if (this.phase !== 'fight') return;
      const a = this.fighters[0];
      const b = this.fighters[1];
      let w = -1;
      if (a.hp > b.hp) w = 0;
      else if (b.hp > a.hp) w = 1;
      this.phase = 'roundEnd';
      this.phaseTime = 0;
      this.roundResult = { winnerId: w, reason: 'timeout' };
      this.roundEndSlow = false;
      this.roundFlags = { victory: false, banner: false };
      this.cutin = null;
      this.hitstop = 0;
      if (w >= 0) {
        this.winnerId = w;
        this.roundWins[w]++;
      } else {
        this.winnerId = null;
      }
      for (const f of this.fighters) {
        f.invisible = false;
        f.phasing = false;
        f.buffer = {};
      }
      for (const p of this.projectiles) {
        p.dead = true;
        if (p.kind === 'fireball') this.fx.flameHit(p.x, p.y, p.dir, 0.35);
      }
      this.projectiles = [];
      SOUND.play('roundStart');
      this.ui.announce({ type: 'ko', glyph: '止', main: '时间到', sub: 'TIME UP' }, 880);
    }

    _victoryBurst(w) {
      const f = this.fighters[w];
      const def = f.def;
      this.fx.addRing({ x: f.x, y: FLOOR - 3, radius: 20, grow: 150, color: def.theme, life: 0.56, width: 5, ellipse: 0.3 });
      if (def.id === 'soran') {
        for (let i = 0; i < 22; i++) {
          const a = rand(0, Math.PI * 2);
          const sp = rand(40, 150);
          this.fx.add({
            kind: i % 3 === 0 ? 'wind' : 'streak', x: f.x + rand(-36, 36), y: f.y - rand(20, 150),
            vx: Math.cos(a) * sp - 40, vy: -rand(30, 160), drag: 1.4, gravity: -20,
            life: rand(0.55, 1.1), size: rand(4, 10), color: pickSoranColor(), rot: rand(0, 6), vr: rand(-3, 3), len: rand(0.04, 0.09), alpha: 0.75
          });
        }
      } else {
        for (let i = 0; i < 26; i++) {
          this.fx.add({
            kind: i % 4 === 0 ? 'flame' : 'ember', x: f.x + rand(-46, 46), y: f.y - rand(10, 170),
            vx: rand(-70, 70), vy: -rand(50, 200), drag: 1.2, gravity: -100,
            life: rand(0.5, 1.1), size: i % 4 === 0 ? rand(10, 22) : rand(2.5, 5), color: pickHiyanColor(), alpha: 0.85
          });
        }
      }
    }

    /* ================================================================== */
    /*  固定步长更新                                                       */
    /* ================================================================== */

    /* ------------------------- 联机锁步同步 ------------------------- */

    _onlineBeginRound() {
      const roundId = this.roundSeq;
      if (!this._netInbox) this._netInbox = new Map();
      let inbox = this._netInbox.get(roundId);
      if (!inbox) {
        inbox = new Map();
        this._netInbox.set(roundId, inbox);
      }
      // 旧回合的迟到输入不再需要
      for (const key of Array.from(this._netInbox.keys())) {
        if (key !== roundId) this._netInbox.delete(key);
      }
      const of = {
        roundId,
        simTick: 0,
        nextCaptureTick: NET_INPUT_DELAY,
        sampleAcc: 0,
        local: new Map(),
        remote: inbox
      };
      this.onlineFight = of;
      this._injectedInputs = null;
      if (this.net.role !== 'host' && this.net.role !== 'guest') return;
      // 开局前几帧先发送空输入，让输入延迟补偿有缓冲；随后的真实输入从第 NET_INPUT_DELAY 帧起生效
      for (let t = 0; t < NET_INPUT_DELAY; t++) {
        of.local.set(t, 0);
        this.net.send({ type: 'input', matchKey: this.onlineMatchKey, roundId, tick: t, mask: 0 });
      }
      this._onlineCaptureInput(of);
    }

    _onlineCaptureInput(of) {
      if (!of || !this.net.connected) return;
      if (this.net.role !== 'host' && this.net.role !== 'guest') return;
      const pid = this.net.role === 'host' ? 0 : 1;
      const inp = this._humanInput(pid);
      this.justPressed.clear();
      const mask = packInputMask(inp);
      const tick = of.nextCaptureTick++;
      of.local.set(tick, mask);
      this.net.send({ type: 'input', matchKey: this.onlineMatchKey, roundId: of.roundId, tick, mask });
    }

    _onlineFightFrame(dt) {
      if (this.phase !== 'fight' || this.mode !== 'online') return;
      if (!this.onlineFight || this.onlineFight.roundId !== this.roundSeq) this._onlineBeginRound();
      const of = this.onlineFight;
      if (!of) return;
      if (this.net.role !== 'host' && this.net.role !== 'guest') return;
      // 按 60Hz 采样本地输入并打上未来逻辑帧号；若网络卡顿导致排队过长则暂停采样，避免输入时间被压缩
      of.sampleAcc += dt;
      let samples = 0;
      while (of.sampleAcc >= STEP && samples < NET_MAX_STEPS_PER_FRAME) {
        if (of.nextCaptureTick - of.simTick > NET_INPUT_DELAY + 2) {
          of.sampleAcc = 0;
          break;
        }
        of.sampleAcc -= STEP;
        this._onlineCaptureInput(of);
        samples++;
      }
      // 锁步推进：每个逻辑帧都必须同时拥有本地与远端输入
      let steps = 0;
      while (steps < NET_MAX_STEPS_PER_FRAME && this.phase === 'fight') {
        const T = of.simTick;
        const lm = of.local.get(T);
        const rm = of.remote.get(T);
        if (lm === undefined || rm === undefined) break;
        const localInp = unpackInputMask(lm);
        const remoteInp = unpackInputMask(rm);
        const p1Inp = this.net.role === 'host' ? localInp : remoteInp;
        const p2Inp = this.net.role === 'host' ? remoteInp : localInp;
        this._injectedInputs = [p1Inp, p2Inp];
        this._step(STEP);
        of.simTick++;
        steps++;
        if (T > NET_INPUT_DELAY + 10) {
          const old = T - NET_INPUT_DELAY - 4;
          of.local.delete(old);
          of.remote.delete(old);
        }
      }
    }

    _frame(ts) {
      if (!this.lastTs) this.lastTs = ts;
      let dt = (ts - this.lastTs) / 1000;
      this.lastTs = ts;
      if (!(dt >= 0)) dt = 0;
      if (dt > 0.05) dt = 0.05;
      if (!this.paused) {
        if (this.mode === 'online' && this.phase === 'fight') {
          // 联机战斗使用锁步输入驱动：只有本地与远端对应 tick 的输入都就绪才推进一格
          this.acc = 0;
          this._onlineFightFrame(dt);
        } else {
          this.acc += dt;
          let guard = 0;
          while (this.acc >= STEP && guard < 5) {
            this._step(STEP);
            this.acc -= STEP;
            guard++;
            if (this.mode === 'online' && this.phase === 'fight') {
              // 开场倒计时刚结束：剩余时间交给联机锁步循环，不能继续本地单机步进
              this.acc = 0;
              break;
            }
          }
          if (guard >= 5) this.acc = 0;
          if (this.mode === 'online' && this.phase === 'fight') this._onlineFightFrame(dt);
        }
      } else {
        this.acc = 0;
      }
      this.ui.updateHUD(dt);
      if (this.touch) this.touch.update();
      this.render();
      requestAnimationFrame(this._frame);
    }

    _step(dt) {
      if (this.paused) return;
      this.time += dt;
      const wind = this.phase === 'fight' && this.fighters.some((f) => f.state === 'ult') ? 1.0 : this.phase === 'menu' ? 0.12 : 0.06;
      this.stage.update(dt, wind);
      // 相机与镜头震动
      if (this.phase === 'menu') {
        this.camera.x = 0;
      } else {
        const mid = (this.fighters[0].x + this.fighters[1].x) * 0.5;
        const target = clamp((mid - 720) * 0.11, -24, 24);
        this.camera.x += (target - this.camera.x) * Math.min(1, dt * 4.4);
      }
      this.shake = Math.max(0, this.shake - dt * 3.7);
      if (this.cutin) {
        this.cutin.t += dt;
        if (this.cutin.t >= this.cutin.duration) this.cutin = null;
      }

      switch (this.phase) {
        case 'menu': {
          this.justPressed.clear();
          return;
        }
        case 'intro': {
          this.justPressed.clear();
          this.phaseTime += dt;
          this.fx.update(dt);
          if (!this.introFlags.fightShown && this.phaseTime >= INTRO_CALL) {
            this.introFlags.fightShown = true;
            this.ui.announce({ type: 'fight', glyph: '战', main: '开战', sub: 'FIGHT!' }, 640);
            SOUND.play('fight');
          }
          if (this.phaseTime >= INTRO_END) {
            this.phase = 'fight';
            this.phaseTime = 0;
            this.ui.hideAnnounce();
            this.acc = 0;
            if (this.mode === 'online') this._onlineBeginRound();
          }
          return;
        }
        case 'fight': {
          this.roundTime = Math.max(0, this.roundTime - dt);
          if (this.hitstop > 0) {
            this.hitstop -= dt;
            if (this.roundTime <= 0) this.onTimeout();
            return;
          }
          let p1Inp;
          let p2Inp;
          if (this.mode === 'online') {
            // 联机：使用 _onlineFightFrame 注入的、同一逻辑 tick 的双方输入
            if (!this._injectedInputs) return;
            p1Inp = this._injectedInputs[0];
            p2Inp = this._injectedInputs[1];
            this._injectedInputs = null;
          } else {
            p1Inp = this._humanInput(0);
            p2Inp = this.mode === 'ai' ? this.ai.getInput(dt) : this._humanInput(1);
            this.justPressed.clear();
          }
          const f0 = this.fighters[0];
          const f1 = this.fighters[1];
          f0.update(dt, f1, p1Inp, true);
          f1.update(dt, f0, p2Inp, this.phase === 'fight');
          if (this.phase !== 'fight') return;
          this._separateFighters();
          for (let i = this.projectiles.length - 1; i >= 0; i--) {
            if (this.phase !== 'fight') break;
            const p = this.projectiles[i];
            p.update(dt, this.fighters[1 - p.owner.id]);
          }
          this.projectiles = this.projectiles.filter((p) => !p.dead);
          this.fx.update(dt);
          if (this.phase === 'fight' && this.roundTime <= 0) this.onTimeout();
          return;
        }
        case 'roundEnd': {
          this.justPressed.clear();
          this.phaseTime += dt;
          const worldDt = this.roundEndSlow && this.phaseTime < 0.62 ? dt * 0.24 : dt;
          for (let i = 0; i < 2; i++) {
            const f = this.fighters[i];
            f.update(worldDt, this.fighters[1 - i], EMPTY, false);
          }
          this.fx.update(worldDt);
          if (this.winnerId != null && !this.roundFlags.victory && this.phaseTime >= 0.66 && this.fighters[this.winnerId].grounded) {
            this.roundFlags.victory = true;
            const w = this.fighters[this.winnerId];
            w.setState('victory');
            w.vx = 0;
            w.vy = 0;
            w.y = FLOOR;
            w.grounded = true;
            w.invisible = false;
            w.phasing = false;
            w.moveId = null;
            this._victoryBurst(this.winnerId);
          }
          if (!this.roundFlags.banner && this.phaseTime >= 0.94) {
            this.roundFlags.banner = true;
            this._showRoundBanner();
          }
          if (this.phaseTime >= ROUND_END_TIME) this._finishRound();
          return;
        }
        case 'matchEnd': {
          this.justPressed.clear();
          this.phaseTime += dt;
          this.fx.update(dt * 0.7);
          return;
        }
        default:
          return;
      }
    }

    _separateFighters() {
      const a = this.fighters[0];
      const b = this.fighters[1];
      const ok = (f) => f.grounded && f.hp > 0 && !f.phasing && !f.invisible && !['dash', 'ko', 'knockdown'].includes(f.state);
      if (!ok(a) || !ok(b)) return;
      const dx = b.x - a.x;
      const minDist = 62;
      if (Math.abs(dx) >= minDist) return;
      const dir = dx === 0 ? (a.facing || 1) : Math.sign(dx);
      const overlap = minDist - Math.abs(dx);
      const min = window.ShinobiFighter.BOUNDS.min;
      const max = window.ShinobiFighter.BOUNDS.max;
      a.x = clamp(a.x - dir * overlap * 0.5, min, max);
      b.x = clamp(b.x + dir * overlap * 0.5, min, max);
      // 若一方被墙角阻挡，把剩余距离施加给另一方
      const remain = minDist - Math.abs(b.x - a.x);
      if (remain > 0.01) {
        if (a.x <= min + 0.05) b.x = clamp(b.x + dir * remain, min, max);
        else if (b.x >= max - 0.05) a.x = clamp(a.x - dir * remain, min, max);
        else if (b.x <= min + 0.05) a.x = clamp(a.x - dir * remain, min, max);
        else if (a.x >= max - 0.05) b.x = clamp(b.x + dir * remain, min, max);
      }
    }

    /* ================================================================== */
    /*  画面渲染                                                           */
    /* ================================================================== */

    render() {
      const ctx = this.ctx;
      const t = this.time;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const camX = this.phase === 'menu' ? 0 : this.camera.x;
      const shake = this.shake;
      const shx = shake > 0.003 ? (Math.sin(t * 113.7) * 12 + Math.sin(t * 79.1 + 1.3) * 6) * shake : 0;
      const shy = shake > 0.003 ? (Math.cos(t * 97.3) * 8 + Math.sin(t * 63.8 + 0.4) * 5) * shake : 0;

      ctx.save();
      ctx.translate(shx - camX, shy);
      this.stage.drawBack(ctx, t, camX);
      if (this.phase === 'menu') {
        this._drawMenuAttract(ctx, t);
        this.stage.drawFront(ctx, t, camX);
        ctx.restore();
        this.stage.drawOverlay(ctx, t);
        return;
      }
      this.fx.drawGround(ctx, t);
      for (const f of this.fighters) this._drawShadow(ctx, f);
      for (const f of this.fighters) this._drawGhosts(ctx, f, t);
      for (const f of this.fighters) {
        if (!f.invisible) this._drawAura(ctx, f, t);
      }
      for (const f of this.fighters) {
        if (f.invisible) continue;
        // 受击反馈由火花、冲击环、伤害数字与轻微镜头震动承担；
        // 角色本体不再做叠加重绘，避免多层填色叠加导致过曝。
        window.SHINOBI_ART.draw(ctx, f, t);
      }
      for (const f of this.fighters) this._drawGuardShield(ctx, f, t);
      for (const p of this.projectiles) p.draw(ctx, t);
      this.fx.draw(ctx, t);
      this.stage.drawFront(ctx, t, camX);
      ctx.restore();

      this.stage.drawOverlay(ctx, t);
      if (this.cutin) this._drawCutin(ctx, this.cutin);
      this.fx.drawScreenFlash(ctx);
    }

    _drawMenuAttract(ctx, t) {
      const a = { charId: 'soran', state: 'idle', stateTime: t, facing: 1, x: 108, y: FLOOR, vy: 0, grounded: true, runPhase: 0 };
      const b = { charId: 'hiyan', state: 'idle', stateTime: t + 0.7, facing: -1, x: 1332, y: FLOOR, vy: 0, grounded: true, runPhase: 0 };
      for (const e of [a, b]) {
        ctx.save();
        const g = ctx.createRadialGradient(e.x, FLOOR + 3, 2, e.x, FLOOR + 3, 72);
        g.addColorStop(0, 'rgba(0,0,0,.52)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(e.x, FLOOR + 4, 72, 15, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        window.SHINOBI_ART.draw(ctx, e, t, { scale: 1.12 });
      }
    }

    _drawShadow(ctx, f) {
      if (f.invisible) return;
      const height = clamp((FLOOR - f.y) / 250, 0, 1);
      const rx = 46 * (1 - height * 0.42);
      const ry = 12 * (1 - height * 0.36);
      const alpha = 0.52 * (1 - height * 0.52);
      const g = ctx.createRadialGradient(f.x, FLOOR + 4, 1, f.x, FLOOR + 4, rx);
      g.addColorStop(0, `rgba(2,5,15,${alpha})`);
      g.addColorStop(0.62, `rgba(2,5,15,${alpha * 0.7})`);
      g.addColorStop(1, 'rgba(2,5,15,0)');
      ctx.save();
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(f.x, FLOOR + 4, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    _drawGhosts(ctx, f, t) {
      if (!f.trail.length) return;
      for (const tr of f.trail) {
        if (tr.life <= 0) continue;
        const a = clamp(tr.life / tr.maxLife, 0, 1);
        window.SHINOBI_ART.draw(ctx, tr, t, { alpha: a * a * 0.25 });
      }
    }

    _drawAura(ctx, f, t) {
      const def = f.def;
      const rgb = def.themeRgb;
      // 奥义蓄势：脚下法阵与升腾光粒
      if (f.state === 'ult' && f.stateTime < 0.56) {
        const p = clamp(f.stateTime / 0.52, 0, 1);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        // 背后辉光
        const glow = ctx.createRadialGradient(f.x, f.y - 112, 10, f.x, f.y - 112, 150 + p * 46);
        glow.addColorStop(0, `rgba(${rgb},${0.24 * p})`);
        glow.addColorStop(0.55, `rgba(${rgb},${0.1 * p})`);
        glow.addColorStop(1, `rgba(${rgb},0)`);
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(f.x, f.y - 112, 200, 0, Math.PI * 2);
        ctx.fill();
        // 脚下旋转光环
        ctx.save();
        ctx.translate(f.x, FLOOR - 1);
        ctx.scale(1, 0.29);
        for (let i = 0; i < 3; i++) {
          const rr = 46 + i * 22 + p * 54;
          const dir = i % 2 ? 1 : -1;
          ctx.strokeStyle = `rgba(${rgb},${(0.62 - i * 0.14) * (0.45 + p * 0.55)})`;
          ctx.lineWidth = 5 - i;
          ctx.shadowColor = def.theme;
          ctx.shadowBlur = 18;
          ctx.beginPath();
          ctx.arc(0, 0, rr, t * 2.8 * dir + i, t * 2.8 * dir + i + 1.15 + i * 0.2);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(0, 0, rr, t * 2.8 * dir + i + Math.PI, t * 2.8 * dir + i + Math.PI + 0.86);
          ctx.stroke();
        }
        ctx.restore();
        // 向上升腾的元素光丝
        ctx.shadowColor = def.theme;
        ctx.shadowBlur = 14;
        for (let i = 0; i < 11; i++) {
          const seed = i * 1.917 + 0.4;
          const ph = (t * (0.65 + (i % 3) * 0.16) + i * 0.137) % 1;
          const px = f.x + Math.sin(seed * 5.1 + t * 2.1) * (28 + (i % 4) * 15);
          const py = f.y - 10 - ph * 210;
          const len = 14 + (i % 4) * 8;
          ctx.strokeStyle = `rgba(${rgb},${Math.sin(ph * Math.PI) * 0.8})`;
          ctx.lineWidth = 2.2 + (i % 3) * 0.9;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.quadraticCurveTo(px + Math.sin(seed + t * 3) * 8, py + len * 0.5, px + Math.sin(seed + t * 2.4) * 3, py + len);
          ctx.stroke();
        }
        ctx.restore();
      }
      // 岚龙升：绕身的旋风
      if (f.charId === 'soran' && f.state === 'skill2' && f.stateTime < 0.5) {
        const p = clamp(f.stateTime / 0.46, 0, 1);
        const alpha = Math.sin(Math.min(1, p * 1.35) * Math.PI) * 0.8;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = `rgba(117,250,242,${alpha})`;
        ctx.shadowColor = '#5ff3ea';
        ctx.shadowBlur = 18;
        for (let i = 0; i < 4; i++) {
          const rr = 34 + i * 18 + p * 22;
          const centerY = f.y - 86 - i * 16 + p * 44;
          ctx.lineWidth = 4.3 - i * 0.55;
          ctx.beginPath();
          ctx.ellipse(f.x, centerY, rr, rr * 0.33, -0.22 + Math.sin(t * 9 + i) * 0.06, t * 10 + i * 1.4, t * 10 + i * 1.4 + 2.1);
          ctx.stroke();
        }
        ctx.restore();
      }
      // 豪火球蓄气：掌心附近跃动的火光
      if (f.charId === 'hiyan' && f.state === 'skill1' && f.stateTime < 0.22) {
        const p = clamp(f.stateTime / 0.2, 0, 1);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const px = f.x + f.facing * 43;
        const py = f.y - 137;
        const r = 12 + p * 24;
        const g = ctx.createRadialGradient(px, py, 1, px, py, r * 2);
        g.addColorStop(0, `rgba(255,247,209,${0.75 * p})`);
        g.addColorStop(0.35, `rgba(255,166,74,${0.55 * p})`);
        g.addColorStop(1, 'rgba(255,86,42,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(px, py, r * 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    _drawGuardShield(ctx, f, t) {
      if (f.state !== 'guard' || f.invisible) return;
      const def = f.def;
      const rgb = def.themeRgb;
      const flash = clamp(f.guardFlash / 0.17, 0, 1);
      const hpRatio = clamp(f.guardHP / def.stats.guardMax, 0, 1);
      const pulse = 0.82 + Math.sin(t * 6.2 + f.id) * 0.08;
      ctx.save();
      ctx.translate(f.x + f.facing * 5, f.y - 108);
      ctx.scale(f.facing, 1);
      ctx.globalCompositeOperation = 'lighter';
      // 护罩底光
      const glow = ctx.createRadialGradient(22, 0, 10, 22, 0, 84);
      glow.addColorStop(0, `rgba(${rgb},${0.1 + flash * 0.24})`);
      glow.addColorStop(0.7, `rgba(${rgb},${0.04 + flash * 0.1})`);
      glow.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(22, 0, 84, 0, Math.PI * 2);
      ctx.fill();
      // 主弧形护盾
      ctx.shadowColor = def.theme;
      ctx.shadowBlur = 14 + flash * 16;
      ctx.strokeStyle = `rgba(${rgb},${(0.36 + hpRatio * 0.24 + flash * 0.3) * pulse})`;
      ctx.lineWidth = 4 + flash * 3;
      ctx.beginPath();
      ctx.arc(0, 0, 63, -1.08, 1.08);
      ctx.stroke();
      // 内侧细弧
      ctx.shadowBlur = 8;
      ctx.strokeStyle = `rgba(${rgb},${0.26 + flash * 0.4})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 51, -0.9, 0.9);
      ctx.stroke();
      // 盾面符纹（六边菱形片）
      const segments = 5;
      for (let i = 0; i < segments; i++) {
        const a = -0.82 + i * 0.41;
        const a2 = a + 0.16;
        const x1 = Math.cos(a) * 56;
        const y1 = Math.sin(a) * 56;
        const x2 = Math.cos(a2) * 56;
        const y2 = Math.sin(a2) * 56;
        ctx.strokeStyle = `rgba(${rgb},${(0.25 + hpRatio * 0.35 + flash * 0.3) * pulse})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(Math.cos(a + 0.08) * 66, Math.sin(a + 0.08) * 66);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        if (i % 2 === 0) {
          ctx.fillStyle = `rgba(${rgb},${0.3 + flash * 0.55})`;
          ctx.beginPath();
          ctx.arc(Math.cos(a + 0.08) * 57, Math.sin(a + 0.08) * 57, 2 + flash * 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // 受击时的六边形波纹
      if (flash > 0.01) {
        ctx.strokeStyle = `rgba(225,247,255,${flash * 0.85})`;
        ctx.lineWidth = 2.5;
        const rr = 68 + (1 - flash) * 22;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = i * (Math.PI / 3) + 0.2;
          const px = Math.cos(a) * rr;
          const py = Math.sin(a) * rr * 1.45;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawCutin(ctx, c) {
      const def = DEFS[c.charId];
      const rgb = def.themeRgb;
      const t = c.t;
      const d = c.duration;
      const isSoran = c.charId === 'soran';
      const aIn = clamp(t / 0.09, 0, 1);
      const aOut = clamp((d - t) / 0.09, 0, 1);
      const alpha = smooth(Math.min(aIn, aOut));
      if (alpha <= 0.002) return;
      const enter = smooth(clamp(t / 0.22, 0, 1));
      const f = this.fighters[c.ownerId];
      ctx.save();
      ctx.globalAlpha = alpha;

      // 压暗全屏
      ctx.fillStyle = 'rgba(2, 6, 15, .7)';
      ctx.fillRect(0, 0, W, H);

      // 斜切主舞台
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, 205);
      ctx.lineTo(W, 130);
      ctx.lineTo(W, 650);
      ctx.lineTo(0, 640);
      ctx.closePath();
      const band = ctx.createLinearGradient(0, 0, W, 0);
      if (isSoran) {
        band.addColorStop(0, 'rgba(8, 63, 78, .94)');
        band.addColorStop(0.32, 'rgba(8, 36, 56, .94)');
        band.addColorStop(0.62, 'rgba(7, 15, 31, .95)');
        band.addColorStop(1, 'rgba(5, 9, 21, .96)');
      } else {
        band.addColorStop(0, 'rgba(8, 8, 20, .96)');
        band.addColorStop(0.4, 'rgba(24, 11, 24, .95)');
        band.addColorStop(0.7, 'rgba(61, 19, 32, .94)');
        band.addColorStop(1, 'rgba(82, 27, 34, .93)');
      }
      ctx.fillStyle = band;
      ctx.fill();
      ctx.clip();

      // 角色一侧的色光
      const sideX = isSoran ? 300 : 1120;
      const glow = ctx.createRadialGradient(sideX, 350, 20, sideX, 360, 560);
      glow.addColorStop(0, `rgba(${rgb},.34)`);
      glow.addColorStop(0.45, `rgba(${rgb},.12)`);
      glow.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = glow;
      ctx.fillRect(0, 100, W, 580);

      // 放射状速度线
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      const fx0 = sideX;
      const fy0 = 350;
      for (let i = 0; i < 22; i++) {
        const ang = (i / 22) * Math.PI * 2 + Math.sin(i * 3.7) * 0.12;
        const cycle = (t * 3.4 + i * 0.317 + c.seed) % 1;
        const r0 = 150 + cycle * 440;
        const r1 = r0 + 50 + (i % 4) * 36;
        const x0 = fx0 + Math.cos(ang) * r0;
        const y0 = fy0 + Math.sin(ang) * r0 * 0.64;
        const x1 = fx0 + Math.cos(ang) * r1;
        const y1 = fy0 + Math.sin(ang) * r1 * 0.64;
        ctx.strokeStyle = `rgba(${rgb},${(0.06 + (i % 5) * 0.028) * (1 - cycle)})`;
        ctx.lineWidth = 1.2 + (i % 4) * 0.75;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      }
      ctx.restore();

      // 书法大字水印
      ctx.save();
      ctx.font = '900 430px "KaiTi", "STKaiti", "Source Han Serif SC Heavy", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = `rgba(${rgb},.045)`;
      ctx.fillText(isSoran ? '斩' : '焚', isSoran ? 310 : 1120, 380);
      ctx.restore();

      // 斜向墨迹 / 速度切线
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) {
        const yy = 262 + i * 112 + ((t * 300 + i * 53) % 24);
        const gx = ctx.createLinearGradient(0, 0, W, 0);
        gx.addColorStop(0, 'rgba(255,255,255,0)');
        gx.addColorStop(0.25 + i * 0.08, `rgba(${rgb},${0.06 + i * 0.01})`);
        gx.addColorStop(0.7, `rgba(255,255,255,${0.025 + (i % 2) * 0.035})`);
        gx.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = gx;
        ctx.beginPath();
        ctx.moveTo(-40, yy);
        ctx.lineTo(W + 40, yy - 62);
        ctx.lineTo(W + 40, yy - 60 + (i % 2 ? 2 : 4));
        ctx.lineTo(-40, yy + (i % 2 ? 2 : 4));
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // 角色演出：斜切入场 + 残影
      const charX = isSoran ? 302 - (1 - enter) * 70 : 1128 + (1 - enter) * 70;
      const charY = 572;
      const scale = isSoran ? 1.96 : 1.93;
      const facing = isSoran ? 1 : -1;
      const ghost = {
        charId: f.charId, state: f.state, stateTime: f.stateTime, facing, vy: f.vy, grounded: f.grounded,
        runPhase: f.runPhase, moveId: f.moveId
      };
      // 角色背光
      ctx.save();
      const back = ctx.createRadialGradient(charX, charY - 190, 20, charX, charY - 190, 300);
      back.addColorStop(0, `rgba(${rgb},.2)`);
      back.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = back;
      ctx.beginPath();
      ctx.arc(charX, charY - 190, 300, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let k = 1; k >= 1; k--) {
        ctx.save();
        ctx.globalAlpha = alpha * (k === 1 ? 0.085 : 0.055);
        const off = isSoran ? -k * 17 - (1 - enter) * 40 : k * 17 + (1 - enter) * 40;
        window.SHINOBI_ART.draw(ctx, Object.assign({}, ghost, { x: charX + off, y: charY + k * 2, stateTime: Math.max(0, f.stateTime - k * 0.025) }), this.time, { scale });
        ctx.restore();
      }
      ctx.restore();
      ctx.save();
      ctx.globalAlpha = alpha;
      window.SHINOBI_ART.draw(ctx, Object.assign({}, ghost, { x: charX, y: charY }), this.time, { scale });
      ctx.restore();
      ctx.restore(); // end clipped band

      // 斜切金线边
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const lineGrad = ctx.createLinearGradient(0, 0, W, 0);
      lineGrad.addColorStop(0, 'rgba(255,255,255,0)');
      lineGrad.addColorStop(isSoran ? 0.16 : 0.5, `rgba(${rgb},.6)`);
      lineGrad.addColorStop(0.92, 'rgba(255,232,190,.36)');
      lineGrad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.strokeStyle = lineGrad;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 205);
      ctx.lineTo(W, 130);
      ctx.moveTo(0, 640);
      ctx.lineTo(W, 650);
      ctx.stroke();
      ctx.restore();

      // 文字区域
      const textX = isSoran ? 622 : 92;
      const slide = (1 - enter) * (isSoran ? 96 : -96);
      ctx.save();
      ctx.translate(textX + slide, 0);

      // 红色「奥义」印章
      ctx.save();
      ctx.translate(2, 280);
      ctx.rotate(-0.035);
      ctx.shadowColor = 'rgba(0,0,0,.5)';
      ctx.shadowBlur = 12;
      ctx.fillStyle = 'rgba(125, 28, 34, .94)';
      ctx.beginPath();
      ctx.roundRect(0, 0, 176, 40, 4);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255, 214, 160, .62)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(3.5, 3.5, 169, 33, 2.5);
      ctx.stroke();
      ctx.fillStyle = '#fff1d7';
      ctx.font = '700 21px "Noto Sans SC", "Microsoft YaHei", sans-serif';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      drawSpaced(ctx, '奥义', 18, 21, 12);
      ctx.fillStyle = 'rgba(255, 233, 200, .72)';
      ctx.font = '700 9px Bahnschrift, "Arial Black", sans-serif';
      drawSpaced(ctx, 'ULTIMATE ART', 85, 21, 1.25);
      ctx.restore();

      // 主标题
      ctx.save();
      ctx.translate(-5, 444);
      ctx.transform(1, 0, -0.085, 1, 0, 0);
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'left';
      ctx.font = '900 124px "KaiTi", "STKaiti", "Kaiti SC", "Source Han Serif SC Heavy", serif';
      ctx.lineJoin = 'round';
      ctx.shadowColor = `rgba(${rgb},.55)`;
      ctx.shadowBlur = 32;
      ctx.strokeStyle = 'rgba(4, 10, 20, .92)';
      ctx.lineWidth = 12;
      drawSpaced(ctx, c.moveName, 0, 0, 8, 'left', 'stroke');
      ctx.shadowBlur = 16;
      const tg = ctx.createLinearGradient(0, -108, 0, 18);
      tg.addColorStop(0, '#ffffff');
      tg.addColorStop(0.38, isSoran ? '#d6fffb' : '#fff2c9');
      tg.addColorStop(0.74, isSoran ? '#7cf7ef' : '#ffd184');
      tg.addColorStop(1, isSoran ? '#2bc9cd' : '#ff8f51');
      ctx.fillStyle = tg;
      drawSpaced(ctx, c.moveName, 0, 0, 8, 'left', 'fill');
      ctx.restore();

      // 副标题
      ctx.save();
      ctx.translate(4, 500);
      ctx.fillStyle = `rgba(${rgb},.96)`;
      ctx.font = '700 21px "Noto Sans SC", "Microsoft YaHei", sans-serif';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0,0,0,.6)';
      ctx.shadowBlur = 6;
      drawSpaced(ctx, c.subtitle, 0, 0, 6);
      ctx.restore();
      ctx.save();
      ctx.translate(5, 537);
      ctx.fillStyle = 'rgba(225, 234, 248, .55)';
      ctx.font = '700 12px Bahnschrift, "Arial Black", sans-serif';
      ctx.textBaseline = 'middle';
      drawSpaced(ctx, def.en + '  /  SHINOBI CLASH', 0, 0, 2.6);
      ctx.restore();

      // 落款式亮线
      ctx.save();
      const rp = clamp(t / 0.5, 0, 1);
      ctx.globalCompositeOperation = 'lighter';
      const rg = ctx.createLinearGradient(0, 0, 480, 0);
      rg.addColorStop(0, `rgba(${rgb},.9)`);
      rg.addColorStop(0.5, `rgba(${rgb},.4)`);
      rg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.strokeStyle = rg;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 570);
      ctx.lineTo(440 * smooth(rp), 570);
      ctx.stroke();
      ctx.fillStyle = `rgba(${rgb},.9)`;
      ctx.beginPath();
      ctx.moveTo(446 * smooth(rp) + 10, 570);
      ctx.lineTo(446 * smooth(rp), 564);
      ctx.lineTo(446 * smooth(rp), 576);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.restore();

      // 左侧 / 右侧角色名小标
      ctx.save();
      ctx.globalAlpha = alpha * 0.92;
      ctx.textBaseline = 'middle';
      if (isSoran) {
        ctx.translate(52, 658);
        ctx.fillStyle = 'rgba(219, 244, 250, .66)';
        ctx.font = '700 13px "Noto Sans SC", "Microsoft YaHei", sans-serif';
        drawSpaced(ctx, '苍岚 · 岚影剑士', 0, 0, 3);
        ctx.fillStyle = 'rgba(111, 247, 239, .85)';
        ctx.fillRect(0, -27, 38, 2);
      } else {
        ctx.translate(1388, 658);
        ctx.textAlign = 'right';
        ctx.fillStyle = 'rgba(255, 230, 205, .68)';
        ctx.font = '700 13px "Noto Sans SC", "Microsoft YaHei", sans-serif';
        drawSpaced(ctx, '绯焰 · 绯炎拳忍', 0, 0, 3, 'right');
        ctx.fillStyle = 'rgba(255, 176, 113, .85)';
        ctx.fillRect(1340, -27, 38, 2);
      }
      ctx.restore();

      ctx.restore();
    }
  }

  /* ------------------------- 联机输入位掩码 ------------------------- */
  function packInputMask(inp) {
    let m = 0;
    if (inp.left) m |= 1 << 0;
    if (inp.right) m |= 1 << 1;
    if (inp.jumpHeld) m |= 1 << 2;
    if (inp.guard) m |= 1 << 3;
    if (inp.jump) m |= 1 << 4;
    if (inp.attack) m |= 1 << 5;
    if (inp.skill1) m |= 1 << 6;
    if (inp.skill2) m |= 1 << 7;
    if (inp.ult) m |= 1 << 8;
    if (inp.leftPressed) m |= 1 << 9;
    if (inp.rightPressed) m |= 1 << 10;
    return m >>> 0;
  }

  function unpackInputMask(mask) {
    const has = (bit) => (mask & (1 << bit)) !== 0;
    return {
      left: has(0), right: has(1), jumpHeld: has(2), guard: has(3),
      jump: has(4), attack: has(5), skill1: has(6), skill2: has(7), ult: has(8),
      leftPressed: has(9), rightPressed: has(10), dashDir: 0
    };
  }

  function drawSpaced(ctx, text, x, y, spacing, align, mode) {
    const chars = Array.from(text);
    const paint = (ch, cx) => {
      if (mode === 'stroke') ctx.strokeText(ch, cx, y);
      else ctx.fillText(ch, cx, y);
    };
    if (align === 'right') {
      let w = 0;
      for (const ch of chars) w += ctx.measureText(ch).width + spacing;
      w -= spacing;
      let cx = x - w;
      for (const ch of chars) {
        paint(ch, cx);
        cx += ctx.measureText(ch).width + spacing;
      }
    } else {
      let cx = x;
      for (const ch of chars) {
        paint(ch, cx);
        cx += ctx.measureText(ch).width + spacing;
      }
    }
  }

  function pickSoranColor() {
    const arr = ['#7efaf1', '#d9fffc', '#42e3dc', '#a4fff7'];
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function pickHiyanColor() {
    const arr = ['#ffc45e', '#ffe6a6', '#ff9a48', '#ff7840'];
    return arr[Math.floor(Math.random() * arr.length)];
  }

  window.addEventListener('DOMContentLoaded', () => {
    if (!window.ShinobiClash) {
      window.__game = new Game();
    }
  });

  // 脚本在 body 末尾加载，DOM 已就绪
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      if (!window.ShinobiClash) window.__game = new Game();
    }, { once: true });
  } else if (!window.ShinobiClash) {
    window.__game = new Game();
  }
})();
