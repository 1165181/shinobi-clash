/* 忍界对决 · 界面控制器
 * 管理主菜单、血条 / 查克拉 / 冷却 / 连击 HUD、回合播报与结算。
 */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ABILITY_IDS = ['attack', 'skill1', 'skill2', 'ult'];

  class GameUI {
    constructor(game) {
      this.g = game;
      this.el = {
        hud: $('hud'), menu: $('menu'), pause: $('pause'), result: $('result'), announce: $('announce'),
        timerWrap: $('timer-wrap'), timer: $('timer-num'), roundLabel: $('round-label'), modeLabel: $('mode-label'),
        pipsP1: $('pips-p1'), pipsP2: $('pips-p2'),
        btnPause: $('btn-pause'), btnMute: $('btn-mute'), menuMute: $('menu-mute'),
        tip: $('hud-tip'), toast: $('toast'),
        onlinePanel: $('online-panel'), onlineWarning: $('online-warning'), onlineEntry: $('online-entry'),
        onlineWaiting: $('online-waiting'), onlineMessage: $('online-message'), onlineCode: $('online-code-input'),
        inviteLink: $('invite-link'), roomCode: $('room-code'),
        btnOnlineCreate: $('btn-online-create'), btnOnlineJoin: $('btn-online-join'),
        btnOnlineCopy: $('btn-online-copy'), btnOnlineCancel: $('btn-online-cancel'), btnOnlineClose: $('btn-online-close'),
        btnAgain: $('btn-again'), resultFooter: $('result-footer')
      };
      this.players = [0, 1].map((i) => {
        const bar = $('abilities-p' + (i + 1));
        const abilityNodes = {};
        bar.querySelectorAll('.ability').forEach((n) => {
          abilityNodes[n.dataset.ability] = {
            node: n,
            mask: n.querySelector('.cooldown-mask'),
            text: n.querySelector('.cooldown-text'),
            glyph: n.querySelector('.ability-glyph'),
            last: { mask: '', text: '', state: '' }
          };
        });
        return {
          index: i,
          hp: $('p' + (i + 1) + '-hp'),
          ghost: $('p' + (i + 1) + '-ghost'),
          orbs: Array.from($('p' + (i + 1) + '-orbs').querySelectorAll('.orb')).map((o) => o.querySelector('b')),
          energyRow: $('p' + (i + 1) + '-hp').closest('.vitals').querySelector('.energy-row'),
          energyHint: $('p' + (i + 1) + '-energy-hint'),
          hpFrame: $('p' + (i + 1) + '-hp').parentElement,
          abilityNodes,
          ghostHp: 1000,
          lastHp: 1000,
          ghostDelay: 0,
          lastHpScale: -1,
          lastGhostScale: -1,
          lastOrb: [-1, -1, -1, -1],
          lastHint: '',
          lastChakraFull: null,
          lastLow: null
        };
      });
      this.combo = [
        { el: $('combo-left'), num: $('combo-left').querySelector('.combo-num'), dmg: $('combo-left').querySelector('.combo-dmg'), shown: false, count: 0 },
        { el: $('combo-right'), num: $('combo-right').querySelector('.combo-num'), dmg: $('combo-right').querySelector('.combo-dmg'), shown: false, count: 0 }
      ];
      this.announceTimer = null;
      this.deniedTimers = [ {}, {} ];
      this.cache = { timer: null, round: null, pips: ['', ''], mode: null };
      this._timerTokens = 0;
      this.portraitsDrawn = false;
      this.lastCutin = false;
      this.toastTimer = null;
      this.onlineBusy = false;
      this.defaultResultFooter = this.el.resultFooter ? this.el.resultFooter.innerHTML : '';
      this.defaultAgainSmall = this.el.btnAgain ? this.el.btnAgain.querySelector('small').textContent : '';
    }

    /* ----------------------------- 画面切换 ----------------------------- */

    drawPortraits() {
      if (!window.SHINOBI_ART) return;
      const a = $('portrait-soran');
      const b = $('portrait-hiyan');
      if (a && b) {
        window.SHINOBI_ART.drawPortrait(a, 'soran', 1);
        window.SHINOBI_ART.drawPortrait(b, 'hiyan', 1);
      }
      this.portraitsDrawn = true;
    }

    showMenu() {
      this.hideAnnounce();
      this.el.hud.classList.add('hidden');
      this.el.hud.setAttribute('aria-hidden', 'true');
      this.el.pause.classList.add('hidden');
      this.el.result.classList.add('hidden');
      this.el.onlinePanel.classList.add('hidden');
      const selectScreen = document.getElementById('select-screen');
      if (selectScreen) selectScreen.classList.add('hidden');
      this.el.menu.classList.remove('hidden');
      this.el.menu.classList.add('is-active');
      if (!this.portraitsDrawn) this.drawPortraits();
    }

    enterMatch(mode) {
      this.el.menu.classList.add('hidden');
      this.el.menu.classList.remove('is-active');
      this.el.pause.classList.add('hidden');
      this.el.result.classList.add('hidden');
      this.el.onlinePanel.classList.add('hidden');
      this.el.hud.classList.remove('hidden');
      this.el.hud.setAttribute('aria-hidden', 'false');
      this.el.hud.classList.remove('cutin-mode');
      this.lastCutin = false;
      this.hideAnnounce();
      const modeText = mode === 'ai' ? '单人试炼 · 对战电脑' : mode === 'online' ? '联机对战 · 跨设备同步' : '本地双人 · 同屏对决';
      if (this.cache.mode !== modeText) {
        this.el.modeLabel.textContent = modeText;
        this.cache.mode = modeText;
      }
      if (mode === 'online') {
        this.el.btnPause.innerHTML = '联机同步中 <kbd>ON</kbd>';
        this.el.btnPause.title = '联机对决不能单人暂停';
      } else {
        this.el.btnPause.innerHTML = '暂停 <kbd>Esc</kbd>';
        this.el.btnPause.title = '';
      }
      this.el.btnAgain.querySelector('small').textContent = mode === 'online' ? '需双方确认后开始' : this.defaultAgainSmall;
      this.el.btnAgain.disabled = false;
      this.el.resultFooter.innerHTML = mode === 'online'
        ? '<kbd>Enter</kbd> 请求再战 <i></i> <kbd>Esc</kbd> 离开房间'
        : this.defaultResultFooter;
      this.cache.timer = null;
      this.cache.round = null;
      this.cache.pips = ['', ''];
    }

    showPause(show) {
      this.el.pause.classList.toggle('hidden', !show);
      if (show) {
        setTimeout(() => { try { $('btn-resume').focus({ preventScroll: true }); } catch (e) {} }, 30);
      }
    }

    /* ----------------------------- 回合准备 ----------------------------- */

    /** 选人后刷新 HUD 的姓名、称号、徽记与四个技能字形（左右键位保持各自设备映射不变）。 */
    applyFighterInfo(fighters) {
      for (let i = 0; i < 2; i++) {
        const f = fighters[i];
        const def = f.def;
        const root = document.querySelector('#hud .hud-player.p' + (i + 1));
        if (!root) continue;
        const set = (sel, text) => { const n = root.querySelector(sel); if (n) n.textContent = text; };
        set('.hname', def.name);
        set('.htitle', def.title);
        set('.hrole', def.role);
        set('.crest-glyph', def.glyph);
        root.dataset.character = f.charId;
        for (const id of ABILITY_IDS) {
          const ab = def.abilities.find((a) => a.id === id);
          const node = this.players[i].abilityNodes[id].node;
          if (!ab || !node) continue;
          const glyph = node.querySelector('.ability-glyph');
          const name = node.querySelector('.ability-name');
          if (glyph) glyph.textContent = ab.glyph;
          if (name) name.textContent = id === 'attack' ? '普攻' : ab.name.replace(/^.*·/, '').slice(0, 4);
        }
      }
    }

    prepareRound(fighters) {
      for (let i = 0; i < 2; i++) {
        const p = this.players[i];
        const f = fighters[i];
        const hp = f.hp;
        p.ghostHp = hp;
        p.lastHp = hp;
        p.ghostDelay = 0;
        p.lastHpScale = -1;
        p.lastGhostScale = -1;
        p.lastOrb = [-1, -1, -1, -1];
        p.lastHint = '';
        p.lastChakraFull = null;
        p.lastLow = null;
        for (const id of ABILITY_IDS) {
          const ab = p.abilityNodes[id];
          ab.last = { mask: '', text: '', state: '' };
        }
      }
      for (const c of this.combo) {
        c.shown = false;
        c.count = 0;
        c.el.classList.remove('show', 'pop');
      }
      this.el.timerWrap.classList.remove('urgent');
      this.hideAnnounce();
      this.updateHUD(0.016);
    }

    /* ----------------------------- HUD 更新 ----------------------------- */

    updateHUD(dt) {
      const g = this.g;
      const fighters = g.fighters;
      if (!fighters || !this.el.hud || this.el.hud.classList.contains('hidden')) return;
      const cutinOn = !!g.cutin;
      if (cutinOn !== this.lastCutin) {
        this.el.hud.classList.toggle('cutin-mode', cutinOn);
        this.lastCutin = cutinOn;
      }
      const defs = window.SHINOBI_CHARACTERS;
      for (let i = 0; i < 2; i++) {
        const f = fighters[i];
        const ds = f.def.stats;
        const p = this.players[i];
        const hp = Math.max(0, f.hp);
        // 血条与延迟损伤条
        if (hp < p.lastHp) {
          p.ghostDelay = 0.36;
        }
        p.lastHp = hp;
        if (p.ghostHp < hp) p.ghostHp = hp;
        if (p.ghostDelay > 0) p.ghostDelay -= dt;
        if (p.ghostHp > hp && p.ghostDelay <= 0) {
          const speed = Math.max(190, (p.ghostHp - hp) * 3.3);
          p.ghostHp = Math.max(hp, p.ghostHp - speed * dt);
        }
        const hs = hp / ds.maxHp;
        const gs = p.ghostHp / ds.maxHp;
        if (Math.abs(hs - p.lastHpScale) > 0.0004) {
          p.hp.style.transform = 'scaleX(' + hs.toFixed(4) + ')';
          p.lastHpScale = hs;
        }
        if (Math.abs(gs - p.lastGhostScale) > 0.0004) {
          p.ghost.style.transform = 'scaleX(' + gs.toFixed(4) + ')';
          p.lastGhostScale = gs;
        }
        const low = hs <= 0.25;
        if (low !== p.lastLow) {
          p.hpFrame.classList.toggle('low-danger', low);
          p.lastLow = low;
        }
        // 查克拉
        const ch = clamp(f.chakra, 0, 100);
        for (let k = 0; k < 4; k++) {
          const fill = clamp((ch - k * 25) / 25, 0, 1) * 100;
          const rounded = Math.round(fill);
          if (rounded !== p.lastOrb[k]) {
            p.orbs[k].style.height = rounded + '%';
            p.lastOrb[k] = rounded;
          }
        }
        const full = ch >= 100;
        if (full !== p.lastChakraFull) {
          p.energyRow.classList.toggle('full', full);
          p.lastChakraFull = full;
        }
        let hint;
        if (full) hint = i === 0 ? '奥义就绪 · 按 U' : '奥义就绪 · 按 N5';
        else if (ch >= 75) hint = '查克拉涌动…';
        else hint = '奥义蓄力';
        if (hint !== p.lastHint) {
          p.energyHint.textContent = hint;
          p.lastHint = hint;
        }
        // 技能冷却
        for (const id of ABILITY_IDS) {
          const ab = p.abilityNodes[id];
          let maskPct = 0;
          let txt = '';
          let stateKey = '';
          if (id === 'ult') {
            maskPct = full ? 0 : (1 - ch / 100) * 100;
            if (!full) stateKey = 'locked';
            else stateKey = 'ready';
          } else if (id !== 'attack') {
            const cd = f.cooldowns[id] || 0;
            if (cd > 0.001) {
              const m = f.def.moves[id];
              const maxCd = m && m.cooldown ? m.cooldown : 1;
              maskPct = clamp(cd / maxCd, 0, 1) * 100;
              txt = cd >= 9.95 ? String(Math.round(cd)) : cd.toFixed(1);
              stateKey = 'cooling';
            }
          }
          const maskStr = maskPct <= 0.05 ? '0:' : maskPct.toFixed(1);
          if (maskStr !== ab.last.mask) {
            ab.mask.style.height = maskPct <= 0.05 ? '0%' : maskPct.toFixed(1) + '%';
            ab.last.mask = maskStr;
          }
          if (txt !== ab.last.text) {
            ab.text.textContent = txt;
            ab.last.text = txt;
          }
          if (stateKey !== ab.last.state) {
            ab.node.classList.toggle('cooling', stateKey === 'cooling');
            ab.node.classList.toggle('locked', stateKey === 'locked');
            ab.node.classList.toggle('ready', stateKey === 'ready');
            ab.last.state = stateKey;
          }
        }
      }
      // 计时器与回合
      const secs = Math.max(0, Math.ceil(g.roundTime));
      const tstr = String(secs);
      if (tstr !== this.cache.timer) {
        this.el.timer.textContent = tstr;
        this.cache.timer = tstr;
      }
      const urgent = secs <= 10 && (g.phase === 'fight' || g.phase === 'roundEnd');
      if (urgent !== (this.el.timerWrap.classList.contains('urgent'))) {
        this.el.timerWrap.classList.toggle('urgent', urgent);
      }
      const roundTxt = 'ROUND ' + g.round + (g.round === 3 ? ' · FINAL' : '');
      if (roundTxt !== this.cache.round) {
        this.el.roundLabel.textContent = roundTxt;
        this.cache.round = roundTxt;
      }
      for (let i = 0; i < 2; i++) {
        const key = [g.roundWins[0], g.roundWins[1]].join(',');
        if (key !== this.cache.pips[i]) {
          const pips = i === 0 ? this.el.pipsP1 : this.el.pipsP2;
          Array.from(pips.children).forEach((n, idx) => n.classList.toggle('on', idx < g.roundWins[i]));
          this.cache.pips[i] = key;
        }
      }
      this._updateCombos(fighters);
    }

    _updateCombos(fighters) {
      // 左侧显示 P1 对 P2 打出的连击；右侧显示 P2 对 P1 打出的连击
      for (let side = 0; side < 2; side++) {
        const c = this.combo[side];
        const target = fighters[1 - side];
        const active = target.comboTimer > 0 && target.comboCount >= 2 && (this.g.phase === 'fight' || this.g.phase === 'roundEnd');
        if (active) {
          if (!c.shown || c.count !== target.comboCount) {
            c.num.textContent = String(target.comboCount);
            c.dmg.textContent = Math.round(target.comboDamage) + ' 伤害';
            c.el.classList.remove('pop');
            void c.el.offsetWidth;
            c.el.classList.add('pop');
            c.count = target.comboCount;
          }
          if (!c.shown) c.el.classList.add('show');
          c.shown = true;
        } else {
          if (c.shown) {
            c.el.classList.remove('show');
            c.shown = false;
            c.count = 0;
          }
        }
      }
    }

    /* ----------------------------- 播报 ----------------------------- */

    announce(data, duration) {
      if (this.announceTimer) clearTimeout(this.announceTimer);
      const el = this.el.announce;
      const type = data.type || 'round';
      const winnerClass = data.winner ? ' theme-' + data.winner : '';
      el.className = 'announce type-' + type + winnerClass + ' show';
      el.innerHTML =
        '<div class="announce-band">' +
        '<div class="announce-glyph">' + (data.glyph || '') + '</div>' +
        '<div class="announce-text">' +
        '<div class="announce-main">' + data.main + '</div>' +
        '<div class="announce-sub">' + (data.sub || '') + '</div>' +
        '</div></div>';
      if (duration && duration > 0) {
        this.announceTimer = setTimeout(() => {
          if (el) el.classList.remove('show');
        }, duration);
      }
    }

    hideAnnounce() {
      if (this.announceTimer) {
        clearTimeout(this.announceTimer);
        this.announceTimer = null;
      }
      if (this.el.announce) this.el.announce.classList.remove('show');
    }

    flashDenied(playerId, kind) {
      const p = this.players[playerId];
      if (!p) return;
      const ab = p.abilityNodes[kind];
      if (!ab) return;
      const node = ab.node;
      node.classList.remove('denied');
      void node.offsetWidth;
      node.classList.add('denied');
      if (this.deniedTimers[playerId][kind]) clearTimeout(this.deniedTimers[playerId][kind]);
      this.deniedTimers[playerId][kind] = setTimeout(() => node.classList.remove('denied'), 320);
    }

    /* ----------------------------- 结算 ----------------------------- */

    showResult(data) {
      this.hideAnnounce();
      const w = data.winnerId;
      const winner = data.fighters[w];
      const def = winner.def;
      const res = this.el.result;
      res.classList.remove('winner-soran', 'winner-hiyan');
      res.classList.add('winner-' + def.id);
      $('result-glyph').textContent = def.glyph;
      $('result-winner-name').textContent = def.name;
      $('result-winner-title').textContent = def.title;
      $('result-quote').textContent = '“' + def.quote + '”';
      $('result-kicker').textContent = 'MATCH COMPLETE · VICTORY';
      $('result-score-p1').textContent = String(data.roundWins[0]);
      $('result-score-p2').textContent = String(data.roundWins[1]);
      const online = data.mode === 'online';
      $('result-label-p1').textContent = (online ? '房主 · ' : 'P1 · ') + data.fighters[0].def.name;
      $('result-label-p2').textContent = data.mode === 'ai' ? '电脑 · ' + data.fighters[1].def.name : (online ? '客人 · ' : 'P2 · ') + data.fighters[1].def.name;
      $('result-head-p1').textContent = online ? '房主' : 'P1';
      $('result-head-p2').textContent = data.mode === 'ai' ? '电脑' : (online ? '客人' : 'P2');
      if (online) {
        $('result-kicker').textContent = 'ONLINE DUEL · VICTORY';
        this.el.btnAgain.querySelector('small').textContent = '需双方确认后开始';
        this.el.resultFooter.innerHTML = '<kbd>Enter</kbd> 请求再战 <i></i> <kbd>Esc</kbd> 离开房间';
      }
      this.el.btnAgain.disabled = false;
      const stats = data.fighters.map((f) => f.stats);
      const setStat = (id, a, b) => {
        const ea = $(id + '-p1');
        const eb = $(id + '-p2');
        ea.textContent = a;
        eb.textContent = b;
        ea.classList.toggle('col-win', w === 0);
        eb.classList.toggle('col-win', w === 1);
      };
      const dmg0 = Math.round(stats[0].damage);
      const dmg1 = Math.round(stats[1].damage);
      setStat('stat-damage', dmg0, dmg1);
      setStat('stat-combo', stats[0].maxCombo, stats[1].maxCombo);
      setStat('stat-ult', stats[0].ultsUsed, stats[1].ultsUsed);
      setStat('stat-ulthit', stats[0].ultHits, stats[1].ultHits);
      ['result-head-p1', 'result-head-p2'].forEach((id) => {
        const e = $(id);
        e.classList.toggle('col-win', id === 'result-head-p1' ? w === 0 : w === 1);
      });
      res.classList.remove('hidden');
      // 重新触发入场动画
      const panel = res.querySelector('.result-panel');
      if (panel) {
        panel.style.animation = 'none';
        void panel.offsetWidth;
        panel.style.animation = '';
      }
      setTimeout(() => {
        try { $('btn-again').focus({ preventScroll: true }); } catch (e) {}
      }, 60);
    }

    setRematchState(localWants, peerWants) {
      if (!this.el.btnAgain) return;
      const small = this.el.btnAgain.querySelector('small');
      if (localWants) {
        small.textContent = '已请求再战 · 等待对手确认…';
        this.el.btnAgain.disabled = true;
      } else if (peerWants) {
        small.textContent = '对手已请求再战 · 点击接受';
        this.el.btnAgain.disabled = false;
      } else {
        small.textContent = '需双方确认后开始';
        this.el.btnAgain.disabled = false;
      }
    }

    /* ----------------------------- 联机大厅 ----------------------------- */

    showOnlinePanel() {
      this.el.menu.classList.remove('is-active');
      this.el.onlinePanel.classList.remove('hidden');
      this.resetOnlinePanel();
    }

    hideOnlinePanel() {
      this.el.onlinePanel.classList.add('hidden');
      this.el.menu.classList.add('is-active');
    }

    resetOnlinePanel() {
      this.el.onlineEntry.classList.remove('hidden');
      this.el.onlineWaiting.classList.add('hidden');
      this.el.onlineWarning.classList.add('hidden');
      this.setOnlineMessage('正在连接联机服务器…', 'busy');
      this.setOnlineBusy(false);
      if (this.el.btnOnlineCreate) this.el.btnOnlineCreate.disabled = false;
      if (this.el.btnOnlineJoin) this.el.btnOnlineJoin.disabled = false;
    }

    showOnlineUnsupported() {
      this.el.onlineEntry.classList.add('hidden');
      this.el.onlineWaiting.classList.add('hidden');
      this.el.onlineWarning.classList.remove('hidden');
      this.setOnlineMessage('当前页面以本地文件方式打开，无法建立联机连接', 'error');
    }

    showOnlineEntry(message, type) {
      this.el.onlineWarning.classList.add('hidden');
      this.el.onlineWaiting.classList.add('hidden');
      this.el.onlineEntry.classList.remove('hidden');
      this.setOnlineMessage(message || '联机服务已连接，可以创建或加入房间', type || 'ok');
    }

    showWaitingRoom(code, inviteUrl) {
      this.el.onlineWarning.classList.add('hidden');
      this.el.onlineEntry.classList.add('hidden');
      this.el.onlineWaiting.classList.remove('hidden');
      this.el.roomCode.textContent = code;
      this.el.inviteLink.value = inviteUrl || '';
      this.setOnlineBusy(false);
      this.setOnlineMessage('把房间号或邀请链接发给好友吧', 'busy');
    }

    setOnlineMessage(text, type) {
      const el = this.el.onlineMessage;
      if (!el) return;
      el.textContent = text || '';
      el.classList.remove('ok', 'busy', 'error');
      if (type) el.classList.add(type);
    }

    setOnlineBusy(busy) {
      this.onlineBusy = !!busy;
      this.el.onlinePanel.classList.toggle('is-busy', !!busy);
      if (this.el.btnOnlineCreate) this.el.btnOnlineCreate.disabled = !!busy;
      if (this.el.btnOnlineJoin) this.el.btnOnlineJoin.disabled = !!busy;
      if (this.el.btnOnlineCopy) this.el.btnOnlineCopy.disabled = !!busy;
    }

    showToast(text, duration) {
      const el = this.el.toast;
      if (!el) return;
      if (this.toastTimer) clearTimeout(this.toastTimer);
      el.textContent = text;
      el.classList.add('show');
      this.toastTimer = setTimeout(() => {
        el.classList.remove('show');
        this.toastTimer = null;
      }, duration || 3000);
    }

    /* ----------------------------- 杂项 ----------------------------- */

    setMuted(muted) {
      this.el.menuMute.textContent = muted ? '♪ 音乐 关' : '♪ 音乐 开';
      this.el.menuMute.classList.toggle('is-muted', muted);
      this.el.menuMute.setAttribute('aria-pressed', String(muted));
      this.el.btnMute.innerHTML = (muted ? '音乐 关' : '音乐 开') + ' <kbd>M</kbd>';
      this.el.btnMute.setAttribute('aria-pressed', String(muted));
    }

    setTip(text) {
      if (this.el.tip) this.el.tip.textContent = text;
    }
  }

  window.ShinobiUI = GameUI;
})();
