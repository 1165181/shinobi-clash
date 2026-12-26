/* 忍界对决 · 格斗角色控制器
 * 负责移动、二段跳、闪步、防御、连段缓冲、技能时间轴、受击与倒地。
 */
(function () {
  'use strict';

  const DEFS = window.SHINOBI_CHARACTERS;
  const GROUND_Y = 704;
  const GRAVITY = 2500;
  const MAX_FALL = 1280;
  const BOUNDS = { min: 86, max: 1354 };

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const EMPTY_INPUT = Object.freeze({
    left: false, right: false, jumpHeld: false, guard: false,
    jump: false, attack: false, skill1: false, skill2: false, ult: false,
    leftPressed: false, rightPressed: false, dashDir: 0
  });

  class Fighter {
    constructor(game, id, charId) {
      this.game = game;
      this.id = id;
      this.charId = charId;
      this.def = DEFS[charId];
      this.stats = this._freshStats();
      this.resetRound(id === 0 ? 410 : 1030, id === 0 ? 1 : -1);
    }

    _freshStats() {
      return { damage: 0, maxCombo: 0, ultsUsed: 0, ultHits: 0, hits: 0, skillsUsed: 0 };
    }

    resetStats() {
      this.stats = this._freshStats();
    }

    resetRound(x, facing) {
      const s = this.def.stats;
      this.x = x;
      this.y = GROUND_Y;
      this.vx = 0;
      this.vy = 0;
      this.facing = facing;
      this.grounded = true;
      this.state = 'idle';
      this.stateTime = 0;
      this.moveId = null;
      this.hp = s.maxHp;
      this.chakra = 0;
      this.guardHP = s.guardMax;
      this.cooldowns = { skill1: 0, skill2: 0 };
      this.invuln = 0;
      this.buffer = {};
      this.lastTapDir = 0;
      this.tapAge = 99;
      this.airJumps = s.airJumps;
      this.jumpCut = false;
      this.dashCooldown = 0;
      this.dashDir = 1;
      this.runPhase = 0;
      this.airAttackUsed = false;
      this.comboCount = 0;
      this.comboTimer = 0;
      this.comboDamage = 0;
      this.hitstunTimer = 0;
      this.flash = 0;
      this.invisible = false;
      this.phasing = false;
      this.trail = [];
      this.trailTimer = 0;
      this.eventsDone = new Set();
      this.hitSet = new Set();
      this.lungeStopped = false;
      this.guardStun = 0;
      this.guardFlash = 0;
      this.guardRegenDelay = 0;
      this._vanished = false;
      this._appeared = false;
      this.fullNotified = false;
      this.koLanded = false;
      this.ultAura = 0;
    }

    get statsDef() {
      return this.def.stats;
    }

    setState(state, moveId) {
      this.state = state;
      this.stateTime = 0;
      this.moveId = moveId || null;
      if (state !== 'hit') this.hitstunTimer = 0;
    }

    gainChakra(amount) {
      if (amount <= 0 || this.hp <= 0) return;
      const before = this.chakra;
      this.chakra = clamp(this.chakra + amount, 0, 100);
      if (before < 100 && this.chakra >= 100) {
        this.fullNotified = true;
        this.game.onChakraFull(this);
      }
    }

    bufferAction(name, life) {
      this.buffer[name] = Math.max(this.buffer[name] || 0, life);
    }

    consumeBuffer(name) {
      if (this.buffer[name] > 0) {
        delete this.buffer[name];
        return true;
      }
      return false;
    }

    /* ---------------------------- 动作启动 ---------------------------- */

    startMove(id) {
      const m = this.def.moves[id];
      if (!m) return false;
      const S = this.def.stats;
      const opp = this.game.fighters[1 - this.id];
      this.state = m.category;
      this.moveId = id;
      this.stateTime = 0;
      this.hitSet.clear();
      this.eventsDone.clear();
      this.lungeStopped = false;
      this.invisible = false;
      this.phasing = false;
      this._vanished = false;
      this._appeared = false;
      this.trailTimer = 0;
      this.flash = 0;
      // 出招时自动面向对手（瞬身等位移技能也先朝向对手）
      if (opp && opp.hp > 0) {
        const dx = opp.x - this.x;
        if (Math.abs(dx) > 4) this.facing = dx > 0 ? 1 : -1;
      }
      if (m.category === 'attack') {
        if (this.grounded) this.vx = 0;
      } else if (m.category === 'skill1' || m.category === 'skill2') {
        this.cooldowns[m.category] = m.cooldown;
        this.stats.skillsUsed++;
        this.vx = 0;
      } else if (m.category === 'ult') {
        this.chakra = 0;
        this.fullNotified = false;
        this.stats.ultsUsed++;
        this.vx = 0;
        this.invuln = Math.max(this.invuln, 0.22);
        this.game.onUltStart(this, m);
      }
      if (m.launch) {
        this.grounded = false;
        this.y -= 2;
        this.vx = this.facing * m.launch.vx;
        this.vy = m.launch.vy;
        this.airJumps = 0;
        this.jumpCut = true;
        this.airAttackUsed = false;
        this.game.sound.play('jump');
        this.game.fx.spawnDust(this.x, GROUND_Y, this.facing, 5);
      }
      if (m.teleport) {
        this.invuln = Math.max(this.invuln, m.teleport.appearAt + 0.1);
      }
      return true;
    }

    _moveDuration() {
      if (this.state === 'attack' || this.state === 'skill1' || this.state === 'skill2' || this.state === 'ult') {
        const m = this.def.moves[this.moveId];
        return m ? m.dur : 0;
      }
      return 0;
    }

    _jump(dir, isAir) {
      const S = this.def.stats;
      if (isAir) {
        this.airJumps--;
        this.vy = -S.jump * 0.88;
        this.y -= 2;
        this.vx = dir !== 0 ? dir * S.airSpeed * 0.93 : this.vx * 0.86;
        this.jumpCut = false;
        this.state = 'jump';
        this.stateTime = 0;
        this.moveId = null;
        this.game.sound.play('airJump');
        this.game.fx.addRing({ x: this.x, y: this.y - 14, radius: 12, grow: 58, color: this.def.theme, life: 0.28, width: 4 });
        for (let i = 0; i < 6; i++) {
          this.game.fx.add({
            kind: 'wind', x: this.x + (i - 2.5) * 8, y: this.y - 8,
            vx: (i - 2.5) * 48, vy: 90 + Math.random() * 90, drag: 2.4,
            life: 0.25 + Math.random() * 0.15, size: 5 + Math.random() * 4, color: this.def.themeLight, rot: Math.random() * 6, vr: 2, alpha: 0.6
          });
        }
      } else {
        this.vy = -S.jump;
        this.y -= 2;
        this.grounded = false;
        if (dir !== 0) this.vx = dir * S.speed * 0.84;
        else this.vx *= 0.9;
        this.airJumps = S.airJumps;
        this.jumpCut = false;
        this.airAttackUsed = false;
        this.state = 'jump';
        this.stateTime = 0;
        this.moveId = null;
        this.game.sound.play('jump');
        this.game.fx.spawnDust(this.x, GROUND_Y, dir, 4);
      }
    }

    _canDash() {
      return this.grounded && this.dashCooldown <= 0 && ['idle', 'run', 'guard'].includes(this.state);
    }

    _startDash(dir) {
      if (!this._canDash()) return false;
      const S = this.def.stats;
      this.state = 'dash';
      this.stateTime = 0;
      this.moveId = null;
      this.dashDir = dir;
      this.dashCooldown = S.dashCooldown;
      this.vx = dir * S.dashSpeed;
      this.vy = 0;
      this.grounded = true;
      this.invuln = Math.max(this.invuln, 0.14);
      this.trailTimer = 0;
      this.trail.length = 0;
      this.game.sound.play('dash');
      this.game.fx.spawnDust(this.x, GROUND_Y, dir, 7);
    }

    _handleActions(inp) {
      // 优先级：奥义 > 技能二 > 技能一 > 普攻
      if (this.buffer.ult > 0 && this.chakra >= 100) {
        this.consumeBuffer('ult');
        this.startMove('ult');
        return true;
      }
      if (this.buffer.skill2 > 0 && this.cooldowns.skill2 <= 0) {
        this.consumeBuffer('skill2');
        this.startMove('skill2');
        return true;
      }
      if (this.buffer.skill1 > 0 && this.cooldowns.skill1 <= 0) {
        this.consumeBuffer('skill1');
        this.startMove('skill1');
        return true;
      }
      if (this.buffer.attack > 0) {
        this.consumeBuffer('attack');
        this.startMove('basic1');
        return true;
      }
      return false;
    }

    enterGuard() {
      if (this.state === 'idle' || this.state === 'run') {
        this.state = 'guard';
        this.stateTime = 0;
        this.moveId = null;
        this.vx = 0;
      }
    }

    /* ---------------------------- 主更新 ---------------------------- */

    update(dt, opp, inp, active) {
      inp = inp || EMPTY_INPUT;
      this._tickTimers(dt, active);
      if (!active || this.game.phase !== 'fight') {
        this._updatePassive(dt);
        return;
      }
      this.stateTime += dt;
      this.tapAge += dt;
      if (this.hp <= 0) {
        this._updateKo(dt);
        return;
      }
      this._queueInputs(inp);
      const S = this.def.stats;
      const dir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);

      switch (this.state) {
        case 'idle':
        case 'run': {
          // 双击方向闪步
          if (inp.dashDir) {
            if (this._startDash(inp.dashDir)) break;
          }
          if (inp.leftPressed || inp.rightPressed) {
            const tapDir = inp.rightPressed ? 1 : -1;
            if (this.lastTapDir === tapDir && this.tapAge <= 0.27) {
              if (this._startDash(tapDir)) {
                this.lastTapDir = 0;
                break;
              }
            }
            this.lastTapDir = tapDir;
            this.tapAge = 0;
          }
          if (this._handleActions(inp)) break;
          if (inp.guard) {
            this.enterGuard();
            break;
          }
          if (inp.jump) {
            this._jump(dir, false);
            break;
          }
          if (opp && opp.hp > 0) {
            const dx = opp.x - this.x;
            if (Math.abs(dx) > 2) this.facing = dx > 0 ? 1 : -1;
          }
          if (dir !== 0) {
            if (this.state !== 'run') {
              this.state = 'run';
              this.stateTime = 0;
            }
            this.vx += (dir * S.speed - this.vx) * Math.min(1, dt * 16);
            this.x += this.vx * dt;
            this.runPhase += Math.abs(this.vx) * dt * 0.048;
          } else {
            if (this.state !== 'idle') {
              this.state = 'idle';
              this.stateTime = 0;
            }
            this.vx = 0;
          }
          this.x = clamp(this.x, BOUNDS.min, BOUNDS.max);
          this.y = GROUND_Y;
          break;
        }
        case 'jump':
        case 'fall': {
          // 空中可发动一次空中攻击
          if (this.buffer.attack > 0 && !this.airAttackUsed) {
            this.consumeBuffer('attack');
            this.airAttackUsed = true;
            this.startMove('airAttack');
            break;
          }
          if (inp.jump && this.airJumps > 0) {
            this._jump(dir, true);
            break;
          }
          if (dir !== 0) this.vx += (dir * S.airSpeed - this.vx) * Math.min(1, dt * 4.2);
          if (!inp.jumpHeld && this.vy < -350 && !this.jumpCut) {
            this.vy *= 0.54;
            this.jumpCut = true;
          }
          this.vy = Math.min(MAX_FALL, this.vy + GRAVITY * dt);
          this.x += this.vx * dt;
          this.y += this.vy * dt;
          if (opp && opp.hp > 0) {
            const dx = opp.x - this.x;
            if (Math.abs(dx) > 2) this.facing = dx > 0 ? 1 : -1;
          }
          if (this.y >= GROUND_Y && this.vy >= 0) {
            this._land();
          } else if (this.vy > 40 && this.state === 'jump') {
            this.state = 'fall';
            this.stateTime = 0;
          }
          this.x = clamp(this.x, BOUNDS.min, BOUNDS.max);
          break;
        }
        case 'guard': {
          if (this._handleActions(inp)) break;
          if (!inp.guard && this.guardStun <= 0) {
            this.state = 'idle';
            this.stateTime = 0;
            break;
          }
          if (opp && opp.hp > 0) {
            const dx = opp.x - this.x;
            if (Math.abs(dx) > 2) this.facing = dx > 0 ? 1 : -1;
          }
          this.vx *= Math.exp(-10 * dt);
          this.x = clamp(this.x + this.vx * dt, BOUNDS.min, BOUNDS.max);
          this.y = GROUND_Y;
          break;
        }
        case 'dash': {
          const dur = S.dashDuration;
          this.vx = this.dashDir * S.dashSpeed * (1 - 0.35 * clamp(this.stateTime / dur, 0, 1));
          this.x = clamp(this.x + this.vx * dt, BOUNDS.min, BOUNDS.max);
          this._pushTrail();
          this.trailTimer -= dt;
          if (this.trailTimer <= 0) {
            this._snapshotTrail(0.17);
            this.trailTimer = 0.036;
          }
          if (this.stateTime >= dur) {
            this.state = 'idle';
            this.stateTime = 0;
            this.vx = this.dashDir * 90;
          }
          break;
        }
        case 'attack':
        case 'skill1':
        case 'skill2':
        case 'ult': {
          this._updateMove(dt, opp, inp);
          break;
        }
        case 'hit': {
          this._updateHit(dt);
          break;
        }
        case 'knockdown': {
          this._updateKnockdown(dt);
          break;
        }
        case 'ko': {
          this._updateKo(dt);
          break;
        }
        default: {
          this.setState('idle');
        }
      }
      this.x = clamp(this.x, BOUNDS.min, BOUNDS.max);
    }

    _tickTimers(dt, active) {
      this.invuln = Math.max(0, this.invuln - dt);
      this.flash = Math.max(0, this.flash - dt);
      this.dashCooldown = Math.max(0, this.dashCooldown - dt);
      this.guardStun = Math.max(0, this.guardStun - dt);
      this.guardFlash = Math.max(0, this.guardFlash - dt);
      this.guardRegenDelay = Math.max(0, this.guardRegenDelay - dt);
      this.cooldowns.skill1 = Math.max(0, this.cooldowns.skill1 - dt);
      this.cooldowns.skill2 = Math.max(0, this.cooldowns.skill2 - dt);
      if (this.comboTimer > 0) {
        this.comboTimer -= dt;
        if (this.comboTimer <= 0) {
          this.comboTimer = 0;
          this.comboCount = 0;
          this.comboDamage = 0;
        }
      }
      if (this.state !== 'guard' && this.guardRegenDelay <= 0 && this.guardHP < this.def.stats.guardMax) {
        this.guardHP = Math.min(this.def.stats.guardMax, this.guardHP + this.def.stats.guardRegen * dt);
      }
      for (const k of Object.keys(this.buffer)) {
        if (!active) {
          delete this.buffer[k];
        } else {
          this.buffer[k] -= dt;
          if (this.buffer[k] <= 0) delete this.buffer[k];
        }
      }
      if (active && this.game.phase === 'fight' && this.hp > 0) {
        if (this.chakra < 100) this.gainChakra(this.def.stats.passiveChakra * dt);
      }
      for (const tr of this.trail) tr.life -= dt;
      if (this.trail.length) this.trail = this.trail.filter((tr) => tr.life > 0);
    }

    _queueInputs(inp) {
      const grounded = this.grounded;
      const groundedNeutral = grounded && ['idle', 'run', 'guard', 'attack', 'skill1', 'skill2', 'ult', 'dash'].includes(this.state);
      if (inp.attack) {
        this.bufferAction('attack', 0.32);
      }
      if (groundedNeutral) {
        if (inp.skill1) {
          if (this.cooldowns.skill1 <= 0) this.bufferAction('skill1', 0.22);
          else this.game.onDenied(this, 'skill1');
        }
        if (inp.skill2) {
          if (this.cooldowns.skill2 <= 0) this.bufferAction('skill2', 0.22);
          else this.game.onDenied(this, 'skill2');
        }
        if (inp.ult) {
          if (this.chakra >= 100) this.bufferAction('ult', 0.24);
          else this.game.onDenied(this, 'ult');
        }
      } else if (inp.ult && !grounded) {
        // 空中无法释放奥义，也不消耗能量
      }
    }

    _land() {
      const speed = this.vy;
      this.y = GROUND_Y;
      this.vy = 0;
      this.grounded = true;
      this.airJumps = this.def.stats.airJumps;
      this.jumpCut = false;
      this.airAttackUsed = false;
      this.state = 'idle';
      this.stateTime = 0;
      this.moveId = null;
      this.vx *= 0.48;
      this.game.fx.landingDust(this.x, GROUND_Y);
      if (speed > 480) this.game.sound.play('land');
    }

    _snapshotTrail(life) {
      this.trail.push({
        x: this.x, y: this.y, facing: this.facing, charId: this.charId,
        state: this.state, stateTime: this.stateTime, vy: this.vy, grounded: this.grounded,
        runPhase: this.runPhase, life: life || 0.24, maxLife: life || 0.24
      });
      while (this.trail.length > 5) this.trail.shift();
    }

    _pushTrail() {
      // 由 updateMove / dash 内部直接调用快照
    }

    /* ---------------------------- 招式时间轴 ---------------------------- */

    _updateMove(dt, opp, inp) {
      const m = this.def.moves[this.moveId];
      if (!m) {
        this.setState('idle');
        return;
      }
      const t = this.stateTime;
      const S = this.def.stats;

      // 瞬身位移
      if (m.teleport) {
        if (!this._vanished && t >= m.teleport.vanishAt) {
          this._vanished = true;
          this.invisible = true;
          this.phasing = true;
          this.buffer = {};
        }
        if (!this._appeared && t >= m.teleport.appearAt) {
          this._appeared = true;
          this.invisible = false;
          this.phasing = false;
          const oldFacing = this.facing;
          const dest = opp ? opp.x + oldFacing * m.teleport.offset : this.x + oldFacing * m.teleport.offset;
          this.x = clamp(dest, BOUNDS.min, BOUNDS.max);
          if (opp) {
            const dx = opp.x - this.x;
            this.facing = dx > 0.5 ? 1 : dx < -0.5 ? -1 : -oldFacing;
          }
          this.vx = 0;
          this.trailTimer = 0;
          this._snapshotTrail(0.2);
        }
      }

      // 突进位移
      if (m.lunge) {
        const lunging = this.grounded && t >= m.lunge.start && t <= m.lunge.end && !this.lungeStopped;
        if (lunging) {
          this.vx = this.facing * m.lunge.speed;
          this.trailTimer -= dt;
          if (this.trailTimer <= 0 && this.state !== 'attack') {
            this._snapshotTrail(this.state === 'ult' ? 0.2 : 0.18);
            this.trailTimer = 0.04;
          }
        } else if (this.grounded) {
          this.vx *= Math.exp(-(this.state === 'attack' ? 13 : 8) * dt);
          if (Math.abs(this.vx) < 5) this.vx = 0;
        }
      }

      // 重力与位移
      if (!this.grounded) {
        this.vy = Math.min(MAX_FALL, this.vy + GRAVITY * dt);
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        if (this.y >= GROUND_Y && this.vy >= 0) {
          this.y = GROUND_Y;
          this.grounded = true;
          this.airJumps = S.airJumps;
          this.jumpCut = false;
          this.airAttackUsed = false;
          if (m.endsOnLanding) {
            this.vy = 0;
            this.vx *= 0.36;
            this.state = 'idle';
            this.stateTime = 0;
            this.moveId = null;
            this.game.fx.landingDust(this.x, GROUND_Y);
            this.game.sound.play('land');
            return;
          }
          this.vy = 0;
          this.game.fx.landingDust(this.x, GROUND_Y);
        }
      } else {
        this.x += this.vx * dt;
      }

      // 触发招式事件（刀光、粒子、飞行道具）
      if (m.events) {
        for (let i = 0; i < m.events.length; i++) {
          if (!this.eventsDone.has(i) && t >= m.events[i].t) {
            this.eventsDone.add(i);
            this.game.onMoveEvent(this, m.events[i]);
          }
        }
      }

      // 命中判定
      if (m.hits && opp && opp.hp > 0) {
        for (let i = 0; i < m.hits.length; i++) {
          if (this.hitSet.has(i)) continue;
          const h = m.hits[i];
          if (t < h.t || t > h.t + (h.dur || 0.08)) continue;
          if (opp.invuln > 0 || opp.invisible || opp.state === 'ko' || opp.state === 'knockdown') continue;
          if (!this._hitboxOverlaps(opp, h)) continue;
          const res = this.game.applyHit(this, opp, {
            dmg: h.dmg, kbx: h.kbx, kby: h.kby, hitstun: h.hitstun,
            hitstop: h.hitstop, heavy: !!h.heavy, unblockable: !!h.unblockable, noScale: !!h.noScale,
            guardDamage: h.guardDamage
          }, {
            sourceX: this.x + this.facing * 60,
            sourceY: this.y - 124,
            dir: this.facing,
            moveId: this.moveId,
            moveName: m.name,
            melee: true
          });
          if (res) {
            this.hitSet.add(i);
            if (m.stopOnHit) {
              this.lungeStopped = true;
              this.vx = 0;
            }
            if (res.ko) return;
          }
        }
      }
      if (this.game.phase !== 'fight') return;

      // 连段取消窗口
      if (m.chain && m.category === 'attack' && t >= m.cancelFrom) {
        if (this.consumeBuffer('attack')) {
          this.startMove(m.chain);
          return;
        }
      }

      // 升龙类技能在空中可提前恢复行动，衔接空战
      if (m.cancelAirAt && t >= m.cancelAirAt && !this.grounded) {
        this.state = 'jump';
        this.stateTime = 0;
        this.moveId = null;
        this.airJumps = S.airJumps;
        this.airAttackUsed = false;
        this.jumpCut = true;
        return;
      }

      if (t >= m.dur) {
        this.state = 'idle';
        this.stateTime = 0;
        this.moveId = null;
        this.invisible = false;
        this.phasing = false;
        this.vx *= 0.32;
      }
      this.x = clamp(this.x, BOUNDS.min, BOUNDS.max);
    }

    _hitboxOverlaps(opp, h) {
      let x1;
      let x2;
      if (this.facing === 1) {
        x1 = this.x + h.x;
        x2 = x1 + h.w;
      } else {
        x2 = this.x - h.x;
        x1 = x2 - h.w;
      }
      const y1 = this.y + h.y;
      const y2 = y1 + h.h;
      const ox1 = opp.x - 25;
      const ox2 = opp.x + 25;
      const oy1 = opp.y - 186;
      const oy2 = opp.y;
      return x2 > ox1 && x1 < ox2 && y2 > oy1 && y1 < oy2;
    }

    /* ---------------------------- 受击与击倒 ---------------------------- */

    _updateHit(dt) {
      this.hitstunTimer -= dt;
      if (!this.grounded) {
        this.vy = Math.min(MAX_FALL, this.vy + GRAVITY * dt);
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        if (this.y >= GROUND_Y && this.vy >= 0) {
          this.y = GROUND_Y;
          this.vy = 0;
          this.grounded = true;
          this.airJumps = this.def.stats.airJumps;
          this.jumpCut = false;
          this.airAttackUsed = false;
          this.vx *= 0.3;
          this.game.fx.landingDust(this.x, GROUND_Y);
          this.game.sound.play('land');
          if (this.hp <= 0) {
            this.state = 'ko';
            this.stateTime = 0;
            this.game.fx.addRing({ x: this.x, y: this.y - 10, radius: 12, grow: 70, color: '#c6d4ec', life: 0.32, width: 4 });
            return;
          }
          this.setState('knockdown');
          this.invuln = 0.12;
          this.game.onKnockdown(this);
        }
      } else {
        this.vx *= Math.exp(-8.5 * dt);
        this.x += this.vx * dt;
        if (this.hitstunTimer <= 0) {
          this.vx = 0;
          this.setState('idle');
          this.invuln = 0.1;
        }
      }
      this.x = clamp(this.x, BOUNDS.min, BOUNDS.max);
    }

    _updateKnockdown(dt) {
      this.vx *= Math.exp(-7 * dt);
      this.x = clamp(this.x + this.vx * dt, BOUNDS.min, BOUNDS.max);
      if (this.stateTime >= 0.56) {
        this.setState('idle');
        this.vx = 0;
        this.invuln = 0.38;
      }
    }

    _updateKo(dt) {
      if (!this.grounded) {
        this.vy = Math.min(MAX_FALL, this.vy + GRAVITY * dt);
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        if (this.y >= GROUND_Y) {
          this.y = GROUND_Y;
          this.vy = 0;
          this.vx *= 0.24;
          this.grounded = true;
          this.koLanded = true;
          this.game.fx.landingDust(this.x, GROUND_Y);
          this.game.fx.addRing({ x: this.x, y: GROUND_Y - 6, radius: 14, grow: 82, color: 'rgba(204,217,239,.65)', life: 0.36, width: 4 });
          this.game.shake = Math.max(this.game.shake, 0.45);
          this.game.sound.play('land');
        }
      } else {
        this.vx *= Math.exp(-6 * dt);
        this.x = clamp(this.x + this.vx * dt, BOUNDS.min, BOUNDS.max);
      }
    }

    _updatePassive(dt) {
      this.stateTime += dt;
      if (this.state === 'ko') {
        this._updateKo(dt);
        return;
      }
      if (this.state === 'victory') return;
      if (this.state === 'knockdown') {
        this._updateKnockdown(dt);
        return;
      }
      if (this.state === 'hit') {
        this._updateHit(dt);
        return;
      }
      if (!this.grounded) {
        this.vy = Math.min(MAX_FALL, this.vy + GRAVITY * dt);
        this.x = clamp(this.x + this.vx * dt, BOUNDS.min, BOUNDS.max);
        this.y += this.vy * dt;
        if (this.y >= GROUND_Y) {
          this.y = GROUND_Y;
          this.vy = 0;
          this.grounded = true;
          this.vx *= 0.35;
          this.airJumps = this.def.stats.airJumps;
          this.airAttackUsed = false;
          this.state = 'idle';
          this.stateTime = 0;
          this.moveId = null;
          this.game.fx.landingDust(this.x, GROUND_Y);
        }
      } else {
        this.vx *= Math.exp(-10 * dt);
        this.x = clamp(this.x + this.vx * dt, BOUNDS.min, BOUNDS.max);
        if (['attack', 'skill1', 'skill2', 'ult', 'dash', 'guard'].includes(this.state)) {
          const dur = this.state === 'dash' ? this.def.stats.dashDuration : this.state === 'guard' ? 999 : this._moveDuration();
          if (this.stateTime >= dur) {
            this.state = 'idle';
            this.stateTime = 0;
            this.moveId = null;
            this.invisible = false;
            this.phasing = false;
            this.vx *= 0.3;
          }
        }
      }
    }
  }

  Fighter.GROUND_Y = GROUND_Y;
  Fighter.BOUNDS = BOUNDS;
  Fighter.EMPTY_INPUT = EMPTY_INPUT;
  window.ShinobiFighter = Fighter;
})();
