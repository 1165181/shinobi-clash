/* 忍界对决 · 原创角色与招式数据
 * 两名测试角色：苍岚（风遁剑士） / 绯焰（火遁体术）
 * 所有数值、动作时间轴均为本作原创设计。
 */
(function () {
  'use strict';

  const CHARACTERS = {
    soran: {
      id: 'soran',
      name: '苍岚',
      en: 'SORAN',
      title: '岚影剑士',
      role: '风遁 · 剑术',
      quote: '风过无痕，刃落有声。',
      theme: '#42eadc',
      themeRgb: '66, 234, 220',
      themeLight: '#c2fffa',
      themeDark: '#0e6975',
      glyph: '岚',
      stats: {
        maxHp: 1000,
        speed: 322,
        airSpeed: 292,
        jump: 928,
        airJumps: 1,
        weight: 1.0,
        chakraDeal: 0.17,
        chakraTake: 0.10,
        passiveChakra: 1.6,
        guardMax: 100,
        guardRegen: 27,
        dashSpeed: 760,
        dashDuration: 0.17,
        dashCooldown: 0.72
      },
      abilities: [
        { id: 'attack', name: '普攻', sub: '掠风三式', glyph: '斩', key: 'J' },
        { id: 'skill1', name: '燕返', sub: '疾风斩', glyph: '燕', key: 'K' },
        { id: 'skill2', name: '岚升', sub: '岚龙升', glyph: '升', key: 'L' },
        { id: 'ult', name: '奥义', sub: '苍龙断空', glyph: '奥', key: 'U' }
      ],
      moveOrder: ['basic1', 'basic2', 'basic3'],
      moves: {
        basic1: {
          name: '掠风',
          category: 'attack',
          dur: 0.34,
          cancelFrom: 0.17,
          chain: 'basic2',
          lunge: { start: 0.02, end: 0.115, speed: 170 },
          hits: [
            { t: 0.09, dur: 0.1, x: 22, y: -170, w: 150, h: 114, dmg: 46, kbx: 85, kby: 0, hitstun: 0.3, hitstop: 0.042 }
          ],
          events: [
            { t: 0.065, type: 'slash', sfx: 'slash1', x: 8, y: -128, radius: 118, start: -1.32, end: 0.72, width: 22, color: '#67f7ef', life: 0.19 },
            { t: 0.07, type: 'streak', x: 34, y: -132, color: '#9dfffa', life: 0.2, count: 4 }
          ]
        },
        basic2: {
          name: '回风',
          category: 'attack',
          dur: 0.35,
          cancelFrom: 0.19,
          chain: 'basic3',
          lunge: { start: 0.03, end: 0.12, speed: 180 },
          hits: [
            { t: 0.105, dur: 0.105, x: 22, y: -186, w: 154, h: 142, dmg: 54, kbx: 90, kby: 0, hitstun: 0.33, hitstop: 0.046 }
          ],
          events: [
            { t: 0.075, type: 'slash', sfx: 'slash2', x: 8, y: -104, radius: 128, start: 0.84, end: -1.3, width: 24, color: '#7dfaf2', life: 0.2 },
            { t: 0.08, type: 'streak', x: 42, y: -112, color: '#b4fffb', life: 0.2, count: 4 }
          ]
        },
        basic3: {
          name: '断流',
          category: 'attack',
          dur: 0.62,
          lunge: { start: 0.045, end: 0.205, speed: 530 },
          hits: [
            { t: 0.155, dur: 0.13, x: 24, y: -180, w: 180, h: 132, dmg: 92, kbx: 440, kby: -335, hitstun: 0.48, hitstop: 0.1, heavy: true }
          ],
          events: [
            { t: 0.105, type: 'slash', sfx: 'slashHeavy', x: 4, y: -124, radius: 158, start: -1.62, end: 0.96, width: 36, color: '#d5fffc', life: 0.29, heavy: true },
            { t: 0.125, type: 'slash', x: 12, y: -120, radius: 122, start: -0.95, end: 0.7, width: 15, color: '#38e0dc', life: 0.22 },
            { t: 0.155, type: 'burst', x: 112, y: -124, color: '#79f7ef', kind: 'wind', count: 14, speed: 380, life: 0.38 },
            { t: 0.155, type: 'ring', x: 100, y: -124, radius: 28, color: '#8afff4', life: 0.26 }
          ]
        },
        airAttack: {
          name: '翔风斩',
          category: 'attack',
          dur: 0.56,
          endsOnLanding: true,
          hits: [
            { t: 0.095, dur: 0.19, x: 12, y: -170, w: 146, h: 164, dmg: 64, kbx: 205, kby: -125, hitstun: 0.38, hitstop: 0.065, heavy: true }
          ],
          events: [
            { t: 0.055, type: 'slash', sfx: 'slash2', x: 10, y: -122, radius: 128, start: -1.56, end: 0.8, width: 26, color: '#8bfff8', life: 0.23 },
            { t: 0.06, type: 'streak', x: 16, y: -112, color: '#c4fffb', life: 0.22, count: 5 }
          ]
        },
        skill1: {
          name: '燕返·疾风斩',
          category: 'skill1',
          dur: 0.64,
          cooldown: 4.2,
          lunge: { start: 0.055, end: 0.24, speed: 980 },
          stopOnHit: true,
          hits: [
            { t: 0.105, dur: 0.085, x: 14, y: -180, w: 168, h: 144, dmg: 46, kbx: 65, kby: 0, hitstun: 0.34, hitstop: 0.032 },
            { t: 0.215, dur: 0.1, x: 16, y: -186, w: 184, h: 158, dmg: 76, kbx: 370, kby: -190, hitstun: 0.48, hitstop: 0.092, heavy: true }
          ],
          events: [
            { t: 0.035, type: 'burst', x: 0, y: -108, color: '#57efe7', kind: 'wind', count: 10, speed: 260, life: 0.34 },
            { t: 0.085, type: 'slash', sfx: 'slashDash', x: 0, y: -128, radius: 142, start: -1.52, end: 0.9, width: 25, color: '#69f7f0', life: 0.22, stretch: 1.35 },
            { t: 0.19, type: 'slash', sfx: 'slash2', x: 0, y: -124, radius: 150, start: 0.96, end: -1.46, width: 29, color: '#cdfffc', life: 0.25 },
            { t: 0.21, type: 'slash', x: 0, y: -114, radius: 184, start: -0.52, end: 0.9, width: 15, color: '#31d5d8', life: 0.28 },
            { t: 0.222, type: 'ring', x: 40, y: -112, radius: 92, color: '#65f4eb', life: 0.32 },
            { t: 0.225, type: 'burst', x: 90, y: -122, color: '#8bfff7', kind: 'wind', count: 14, speed: 420, life: 0.42 }
          ]
        },
        skill2: {
          name: '岚龙升',
          category: 'skill2',
          dur: 0.78,
          cooldown: 7.5,
          cancelAirAt: 0.43,
          endsOnLanding: true,
          launch: { vx: 220, vy: -820 },
          hits: [
            { t: 0.09, dur: 0.235, x: -34, y: -204, w: 138, h: 232, dmg: 122, kbx: 165, kby: -655, hitstun: 0.58, hitstop: 0.105, heavy: true }
          ],
          events: [
            { t: 0.015, type: 'burst', x: 0, y: -5, color: '#92fff6', kind: 'dust', count: 9, speed: 195, life: 0.42 },
            { t: 0.06, type: 'slash', sfx: 'slashRise', x: 0, y: -116, radius: 120, start: 0.95, end: -1.55, width: 28, color: '#73f9f0', life: 0.25 },
            { t: 0.075, type: 'ring', x: 0, y: -116, radius: 56, color: '#8afff5', life: 0.34 },
            { t: 0.1, type: 'slash', x: 0, y: -124, radius: 154, start: 0.65, end: -1.7, width: 17, color: '#d1fffc', life: 0.3 }
          ]
        },
        ult: {
          name: '苍龙断空',
          category: 'ult',
          dur: 1.5,
          cutin: 0.56,
          cutinSub: '风遁 · 究极剑技',
          lunge: { start: 0.52, end: 0.73, speed: 620 },
          hits: [],
          events: [
            { t: 0.5, type: 'slash', sfx: 'ultSlash', x: 0, y: -126, radius: 170, start: -1.65, end: 1.02, width: 42, color: '#dbfffc', life: 0.38, heavy: true },
            { t: 0.515, type: 'slash', x: 0, y: -120, radius: 120, start: -1.0, end: 0.72, width: 18, color: '#40e4e0', life: 0.3 },
            { t: 0.55, type: 'projectile', sfx: 'dragon', kind: 'windDragon', spawnX: 116, spawnY: -128, speed: 1500, life: 0.95, w: 360, h: 260, dmg: 290, kbx: 620, kby: -520, hitstun: 0.62, hitstop: 0.14, heavy: true, unblockable: true, noScale: true },
            { t: 0.56, type: 'burst', x: 92, y: -126, color: '#7df9f1', kind: 'wind', count: 28, speed: 560, life: 0.58 },
            { t: 0.56, type: 'flash', color: '#d0fffa', alpha: 0.15, life: 0.16 }
          ]
        }
      }
    },

    hiyan: {
      id: 'hiyan',
      name: '绯焰',
      en: 'HIYAN',
      title: '绯炎拳忍',
      role: '火遁 · 体术',
      quote: '一瞬燎原，寸步不让。',
      theme: '#ff8748',
      themeRgb: '255, 135, 72',
      themeLight: '#ffe2b0',
      themeDark: '#8e2a27',
      glyph: '焰',
      stats: {
        maxHp: 1000,
        speed: 344,
        airSpeed: 318,
        jump: 962,
        airJumps: 1,
        weight: 0.96,
        chakraDeal: 0.17,
        chakraTake: 0.10,
        passiveChakra: 1.6,
        guardMax: 100,
        guardRegen: 27,
        dashSpeed: 805,
        dashDuration: 0.16,
        dashCooldown: 0.7
      },
      abilities: [
        { id: 'attack', name: '普攻', sub: '焰拳四连', glyph: '拳', key: 'N1' },
        { id: 'skill1', name: '豪火球', sub: '火遁·豪火球', glyph: '焚', key: 'N2' },
        { id: 'skill2', name: '焰袭', sub: '瞬身·焰袭', glyph: '瞬', key: 'N3' },
        { id: 'ult', name: '奥义', sub: '焚天凤凰', glyph: '奥', key: 'N5' }
      ],
      moveOrder: ['basic1', 'basic2', 'basic3', 'basic4'],
      moves: {
        basic1: {
          name: '星火',
          category: 'attack',
          dur: 0.27,
          cancelFrom: 0.135,
          chain: 'basic2',
          lunge: { start: 0.015, end: 0.085, speed: 160 },
          hits: [
            { t: 0.075, dur: 0.075, x: 20, y: -168, w: 96, h: 84, dmg: 40, kbx: 55, kby: 0, hitstun: 0.28, hitstop: 0.035 }
          ],
          events: [
            { t: 0.035, type: 'fistTrail', sfx: 'punchSoft', x: 42, y: -128, radius: 46, color: '#ffad4d', life: 0.16 },
            { t: 0.075, type: 'burst', x: 64, y: -124, color: '#ffc15a', kind: 'embers', count: 5, speed: 110, life: 0.25 }
          ]
        },
        basic2: {
          name: '灼拳',
          category: 'attack',
          dur: 0.29,
          cancelFrom: 0.145,
          chain: 'basic3',
          lunge: { start: 0.02, end: 0.1, speed: 195 },
          hits: [
            { t: 0.08, dur: 0.085, x: 22, y: -170, w: 104, h: 88, dmg: 46, kbx: 68, kby: 0, hitstun: 0.31, hitstop: 0.04 }
          ],
          events: [
            { t: 0.038, type: 'fistTrail', sfx: 'punch', x: 45, y: -128, radius: 54, color: '#ff9d43', life: 0.17 },
            { t: 0.08, type: 'burst', x: 68, y: -124, color: '#ffb052', kind: 'embers', count: 7, speed: 140, life: 0.28 },
            { t: 0.08, type: 'ring', x: 66, y: -124, radius: 18, color: '#ffb55a', life: 0.18 }
          ]
        },
        basic3: {
          name: '旋火踢',
          category: 'attack',
          dur: 0.4,
          cancelFrom: 0.215,
          chain: 'basic4',
          lunge: { start: 0.025, end: 0.13, speed: 170 },
          hits: [
            { t: 0.105, dur: 0.105, x: 26, y: -174, w: 130, h: 118, dmg: 60, kbx: 150, kby: 0, hitstun: 0.38, hitstop: 0.052 }
          ],
          events: [
            { t: 0.07, type: 'slash', sfx: 'kick', x: 18, y: -128, radius: 116, start: 0.5, end: -1.25, width: 27, color: '#ff9848', life: 0.22 },
            { t: 0.078, type: 'slash', x: 22, y: -124, radius: 94, start: -1.1, end: -1.85, width: 14, color: '#ffd27c', life: 0.2 },
            { t: 0.1, type: 'burst', x: 82, y: -128, color: '#ffab52', kind: 'embers', count: 9, speed: 210, life: 0.34 }
          ]
        },
        basic4: {
          name: '爆裂掌',
          category: 'attack',
          dur: 0.64,
          lunge: { start: 0.055, end: 0.2, speed: 380 },
          hits: [
            { t: 0.165, dur: 0.13, x: 32, y: -184, w: 162, h: 154, dmg: 88, kbx: 480, kby: -305, hitstun: 0.5, hitstop: 0.102, heavy: true }
          ],
          events: [
            { t: 0.125, type: 'fistTrail', sfx: 'punchHeavy', x: 46, y: -126, radius: 68, color: '#ffc15a', life: 0.23, heavy: true },
            { t: 0.145, type: 'fireBlast', sfx: 'explosion', x: 112, y: -126, color: '#ff9f45', radius: 76, life: 0.32, heavy: true },
            { t: 0.155, type: 'ring', x: 100, y: -126, radius: 30, color: '#ffd173', life: 0.27 },
            { t: 0.16, type: 'flash', color: '#ffb65a', alpha: 0.13, life: 0.11 },
            { t: 0.16, type: 'burst', x: 106, y: -122, color: '#ffb24f', kind: 'embers', count: 16, speed: 360, life: 0.42 }
          ]
        },
        airAttack: {
          name: '坠焰踢',
          category: 'attack',
          dur: 0.58,
          endsOnLanding: true,
          hits: [
            { t: 0.085, dur: 0.22, x: 14, y: -154, w: 132, h: 178, dmg: 62, kbx: 205, kby: 380, hitstun: 0.44, hitstop: 0.062, heavy: true }
          ],
          events: [
            { t: 0.055, type: 'slash', sfx: 'kick', x: 26, y: -104, radius: 120, start: -0.08, end: 1.48, width: 28, color: '#ffa344', life: 0.24 },
            { t: 0.06, type: 'slash', x: 18, y: -100, radius: 92, start: 0.4, end: 1.68, width: 13, color: '#ffe0a0', life: 0.22 },
            { t: 0.07, type: 'burst', x: 48, y: -52, color: '#ffb05a', kind: 'embers', count: 7, speed: 170, life: 0.3 }
          ]
        },
        skill1: {
          name: '火遁·豪火球',
          category: 'skill1',
          dur: 0.68,
          cooldown: 4.2,
          hits: [],
          events: [
            { t: 0.08, type: 'burst', x: 38, y: -148, color: '#ffc15a', kind: 'embers', count: 8, speed: 110, life: 0.32, gravity: -100 },
            { t: 0.205, type: 'projectile', sfx: 'fireball', kind: 'fireball', spawnX: 68, spawnY: -134, speed: 780, life: 1.35, r: 32, dmg: 112, kbx: 330, kby: -105, hitstun: 0.46, hitstop: 0.088, heavy: true },
            { t: 0.2, type: 'ring', x: 64, y: -132, radius: 26, color: '#ffc566', life: 0.24 },
            { t: 0.205, type: 'flash', color: '#ffbd6b', alpha: 0.1, life: 0.12 }
          ]
        },
        skill2: {
          name: '瞬身·焰袭',
          category: 'skill2',
          dur: 0.76,
          cooldown: 7.5,
          teleport: { vanishAt: 0.11, appearAt: 0.2, offset: 92 },
          hits: [
            { t: 0.26, dur: 0.12, x: 14, y: -188, w: 154, h: 144, dmg: 124, kbx: 430, kby: -300, hitstun: 0.5, hitstop: 0.102, heavy: true }
          ],
          events: [
            { t: 0.06, type: 'burst', sfx: 'emberVanish', x: 0, y: -110, color: '#ff8a48', kind: 'emberMist', count: 20, speed: 160, life: 0.42, gravity: -120 },
            { t: 0.105, type: 'flash', color: '#ff9d5c', alpha: 0.1, life: 0.14 },
            { t: 0.2, type: 'burst', sfx: 'emberAppear', x: 0, y: -108, color: '#ffb15a', kind: 'emberRise', count: 16, speed: 225, life: 0.34, gravity: -190 },
            { t: 0.215, type: 'slash', sfx: 'kick', x: 0, y: -126, radius: 134, start: -0.95, end: 1.16, width: 32, color: '#ffad4d', life: 0.27 },
            { t: 0.225, type: 'slash', x: 0, y: -120, radius: 105, start: -0.28, end: 1.32, width: 18, color: '#ffe2a3', life: 0.21 }
          ]
        },
        ult: {
          name: '焚天凤凰',
          category: 'ult',
          dur: 1.58,
          cutin: 0.56,
          cutinSub: '火遁 · 究极体术',
          hits: [],
          events: [
            { t: 0.52, type: 'fireBlast', sfx: 'ultIgnite', x: 56, y: -124, color: '#ffbd5c', radius: 72, life: 0.34, heavy: true },
            { t: 0.555, type: 'projectile', sfx: 'phoenix', kind: 'phoenix', spawnX: 96, spawnY: -130, speed: 1560, life: 1.0, w: 340, h: 270, dmg: 280, kbx: 570, kby: -470, hitstun: 0.6, hitstop: 0.14, heavy: true, unblockable: true, noScale: true },
            { t: 0.56, type: 'burst', x: 74, y: -122, color: '#ffb650', kind: 'fireBlastAura', count: 28, speed: 450, life: 0.54 },
            { t: 0.56, type: 'ring', x: 74, y: -122, radius: 58, color: '#ffad4a', life: 0.4 },
            { t: 0.56, type: 'flash', color: '#ffd18a', alpha: 0.16, life: 0.17 }
          ]
        }
      }
    }
  };

  window.SHINOBI_CHARACTERS = CHARACTERS;
})();
