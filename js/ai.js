/* 忍界对决 · 单人试炼电脑对手
 * 绯焰的电脑意识：接近、试探、四连普攻、火球牵制、瞬身焰袭与奥义。
 * 反应带有节拍与随机性，让单人模式也能打出攻防转换。
 */
(function () {
  'use strict';

  const rand = (a, b) => a + Math.random() * (b - a);

  class ShinobiAI {
    constructor(game, fighter) {
      this.game = game;
      this.f = fighter;
      this.reset();
    }

    reset() {
      this.think = 0.45;
      this.attackTimer = 0;
      this.guardHold = 0;
      this.holdJump = false;
      this.usedAirJump = false;
      this.airAttackDone = false;
      this.moveDir = 0;
      this.pendingJump = false;
      this.pendingDash = 0;
      this.pendingGuard = false;
      this.doubleJumpPlan = false;
      this.incomingId = null;
      this._queued = null;
    }

    getInput(dt) {
      const f = this.f;
      const game = this.game;
      const opp = game.fighters[1 - f.id];
      const inp = {
        left: false, right: false, jumpHeld: false, guard: false,
        jump: false, attack: false, skill1: false, skill2: false, ult: false,
        leftPressed: false, rightPressed: false, dashDir: 0
      };
      if (!opp || f.hp <= 0 || opp.hp <= 0 || game.phase !== 'fight') return inp;
      const dx = opp.x - f.x;
      const dist = Math.abs(dx);
      const toward = dx >= 0 ? 1 : -1;
      this.attackTimer -= dt;
      this.think -= dt;
      if (this.guardHold > 0) this.guardHold -= dt;

      // 寻找朝自己飞来的飞行道具
      let incoming = null;
      let nearest = 9999;
      for (const p of game.projectiles) {
        if (p.dead || p.owner.id === f.id) continue;
        const rel = (p.x - f.x) * p.dir;
        if (rel > -30 && rel < 700 && rel < nearest) {
          nearest = rel;
          incoming = p;
        }
      }

      // 跳跃键持续按住以获得完整高度
      if (f.grounded && f.state !== 'jump' && f.state !== 'fall') {
        if (this.holdJump && ['idle', 'run', 'guard', 'hit', 'knockdown'].includes(f.state)) this.holdJump = false;
      }

      // 出招中 / 受击中
      if (['attack', 'skill1', 'skill2', 'ult', 'dash', 'hit', 'knockdown', 'ko', 'victory'].includes(f.state)) {
        if (f.state === 'attack' && f.moveId !== 'airAttack') {
          // 四连击：在取消窗口前不断补上攻击输入
          if (dist < 148 && this.attackTimer <= 0) {
            inp.attack = true;
            this.attackTimer = rand(0.075, 0.14);
          }
        }
        return inp;
      }

      // 空中
      if (!f.grounded) {
        if (f.vy < 0) {
          inp.jumpHeld = this.holdJump;
        } else {
          this.holdJump = false;
        }
        const steer = this.moveDir === 0 ? toward : this.moveDir;
        if (steer < 0) inp.left = true;
        else if (steer > 0) inp.right = true;
        if (this.doubleJumpPlan && !this.usedAirJump && f.airJumps > 0 && f.vy > -160) {
          inp.jump = true;
          inp.jumpHeld = true;
          this.holdJump = true;
          this.usedAirJump = true;
          this.doubleJumpPlan = false;
        }
        if (!f.airAttackUsed && dist < 148 && f.vy > -130) {
          inp.attack = true;
        }
        return inp;
      }

      // 防御保持
      if (this.guardHold > 0) {
        inp.guard = true;
        return inp;
      }
      if (f.state === 'guard') {
        // 刚放下防御，本帧等待恢复站立
        this.pendingGuard = false;
        return inp;
      }

      // 反应：对手出招或投射物来袭时举防御
      const oppThreat = ['attack', 'skill1', 'skill2', 'ult'].includes(opp.state);
      if (incoming && incoming.kind === 'fireball' && nearest < 470 && this.think > 0.03) {
        if (Math.random() < 0.86) {
          this.guardHold = 0.34;
          inp.guard = true;
          return inp;
        }
      }
      if (incoming && incoming.kind !== 'fireball' && nearest < 540) {
        // 面对奥义：尝试用闪步无敌帧穿过，失败也符合新手的成长过程
        if (f.dashCooldown <= 0 && Math.random() < 0.35 && this.incomingId !== incoming) {
          this.incomingId = incoming;
          inp.dashDir = -toward;
          this.think = 0.2;
          this.moveDir = -toward;
          return inp;
        }
        if (!this.doubleJumpPlan && Math.random() < 0.3) {
          this.doubleJumpPlan = true;
        }
      }

      // 决策节拍
      if (this.think <= 0) {
        this._decide(dist, toward, opp, oppThreat, incoming, nearest);
        this.think = rand(0.105, 0.22);
      }

      // 执行计划
      if (this._queued) {
        Object.assign(inp, this._queued);
        this._queued = null;
        return inp;
      }
      if (this.pendingGuard) {
        this.pendingGuard = false;
        inp.guard = true;
        this.moveDir = 0;
        return inp;
      }
      if (this.pendingDash) {
        inp.dashDir = this.pendingDash;
        this.pendingDash = 0;
      }
      if (this.pendingJump) {
        inp.jump = true;
        inp.jumpHeld = true;
        this.holdJump = true;
        this.usedAirJump = false;
        this.pendingJump = false;
      }
      if (f.state === 'idle' || f.state === 'run') {
        if (this.moveDir < 0) inp.left = true;
        else if (this.moveDir > 0) inp.right = true;
      }
      return inp;
    }

    _decide(dist, toward, opp, oppThreat, incoming, nearest) {
      const f = this.f;
      const r = Math.random();
      const lowHp = f.hp < f.def.stats.maxHp * 0.36;
      const oppAir = !opp.grounded;
      this.pendingGuard = false;
      this.pendingDash = 0;
      this.pendingJump = false;

      // 防守判断
      if (oppThreat && dist < 185 && r < (lowHp ? 0.44 : 0.28)) {
        if (f.dashCooldown <= 0 && Math.random() < 0.2) {
          this.pendingDash = -toward;
          this.moveDir = -toward;
          return;
        }
        this.guardHold = rand(0.24, 0.46);
        this.moveDir = 0;
        return;
      }
      // 偶尔后撤观察
      if (r < 0.07) {
        this.moveDir = -toward;
        this.think = rand(0.14, 0.28);
        return;
      }
      // 对手倒地时靠近压制
      if (opp.state === 'knockdown' || opp.state === 'ko') {
        this.moveDir = dist > 105 ? toward : 0;
        return;
      }
      // 奥义：近距离或中距离出其不意
      if (f.chakra >= 100 && dist < 560 && opp.invuln <= 0 && Math.random() < 0.46) {
        this._press('ult');
        this.moveDir = 0;
        return;
      }
      // 远距离火球牵制
      if (f.cooldowns.skill1 <= 0 && dist > 125 && dist < 760 && opp.invuln <= 0 && Math.random() < 0.3) {
        this._press('skill1');
        this.moveDir = 0;
        this.think = rand(0.24, 0.34);
        return;
      }
      // 瞬身焰袭：中距离突进
      if (f.cooldowns.skill2 <= 0 && dist > 95 && dist < 420 && opp.invuln <= 0 && Math.random() < 0.27) {
        this._press('skill2');
        this.moveDir = 0;
        return;
      }
      // 近身四连拳
      if (dist < 112) {
        this.moveDir = dist < 52 ? -toward : 0;
        if (this.attackTimer <= 0) {
          this._press('attack');
          this.attackTimer = rand(0.078, 0.125);
        }
        if (Math.random() < 0.13) this.moveDir = -toward;
        return;
      }
      // 中距离：追、跳入、闪步
      this.moveDir = toward;
      if (dist < 310 && f.dashCooldown <= 0 && Math.random() < 0.19 && !incoming) {
        this.pendingDash = toward;
        return;
      }
      if (dist > 155 && dist < 300 && opp.grounded && Math.random() < 0.16) {
        this.pendingJump = true;
        this.doubleJumpPlan = Math.random() < 0.24;
        this.usedAirJump = false;
        this.moveDir = toward;
        this.think = rand(0.2, 0.32);
        return;
      }
      if (oppAir && dist < 210 && Math.random() < 0.3) {
        this.pendingJump = true;
        this.doubleJumpPlan = true;
        this.usedAirJump = false;
        this.moveDir = toward;
      }
    }

    _press(action) {
      // 以一次性标记传给下一次 getInput
      const prev = this._queued || (this._queued = {});
      prev[action] = true;
    }
  }

  window.ShinobiAI = ShinobiAI;
})();
