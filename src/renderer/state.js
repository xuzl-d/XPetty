'use strict';

/** 养成状态机：数值衰减、离线结算、动作结果、情绪与亲密度等级。 */
(function (global) {
  const MAX = 100;
  const LEVELS = [
    { at: 0, name: '初遇' },
    { at: 60, name: '熟悉' },
    { at: 180, name: '亲近' },
    { at: 400, name: '默契' },
    { at: 800, name: '羁绊' }
  ];

  // 每分钟的自然消耗。桌宠是陪伴型的，节奏刻意放慢，不会几分钟就「饿死」。
  const DECAY = { mood: 0.22, hunger: 0.42, energy: 0.18 };
  const OFFLINE_CAP_MINUTES = 360; // 离线结算最多按 6 小时算，避免回来是一只蔫掉的宠物
  const OFFLINE_FLOOR = 18;

  const COOLDOWN = { pat: 900, feed: 1200, play: 1600, rest: 1200 };

  function clamp(v) { return Math.max(0, Math.min(MAX, v)); }

  class PetState {
    constructor(initial, onChange) {
      this.data = Object.assign({
        name: '哥伦比娅', mood: 78, hunger: 72, energy: 82, affection: 12,
        interactions: 0, bornAt: Date.now(), lastSeen: Date.now()
      }, initial || {});
      this.onChange = onChange || function () {};
      this.sleepUntil = 0;
      this.lastAction = Object.create(null);
      this.levelUps = 0;
    }

    serialize() {
      return Object.assign({}, this.data, { lastSeen: Date.now() });
    }

    /** 离线期间的衰减结算，返回离开的毫秒数。 */
    settle(now) {
      const current = now || Date.now();
      const away = Math.max(0, current - (this.data.lastSeen || current));
      const minutes = Math.min(OFFLINE_CAP_MINUTES, away / 60000);
      if (minutes > 0.5) {
        for (const key of Object.keys(DECAY)) {
          const next = this.data[key] - DECAY[key] * minutes;
          this.data[key] = Math.max(OFFLINE_FLOOR, clamp(next));
        }
      }
      this.data.lastSeen = current;
      this.onChange(this);
      return away;
    }

    /** 在线时的持续衰减。 */
    tick(now) {
      const current = now || Date.now();
      const elapsed = Math.max(0, current - (this.data.lastSeen || current));
      this.data.lastSeen = current;
      if (this.sleepUntil > current) return; // 休息中暂停心情消耗
      const minutes = elapsed / 60000;
      this.data.mood = clamp(this.data.mood - DECAY.mood * minutes * 0.6);
      this.data.hunger = clamp(this.data.hunger - DECAY.hunger * minutes);
      this.data.energy = clamp(this.data.energy - DECAY.energy * minutes);
      this.onChange(this);
    }

    level() {
      let index = 0;
      for (let i = 0; i < LEVELS.length; i++) if (this.data.affection >= LEVELS[i].at) index = i;
      const current = LEVELS[index];
      const next = LEVELS[index + 1] || null;
      return {
        index,
        name: current.name,
        next,
        progress: next ? (this.data.affection - current.at) / (next.at - current.at) : 1
      };
    }

    expression() {
      const d = this.data;
      if (this.sleepUntil > Date.now()) return 'sleepy';
      if (d.energy < 22) return 'sleepy';
      if (d.hunger < 22) return 'hungry';
      if (d.mood < 24) return 'sad';
      if (d.mood > 76 && d.hunger > 45 && d.energy > 40) return 'happy';
      return 'normal';
    }

    isSleeping() { return this.sleepUntil > Date.now(); }

    /** 统一动作入口。返回 {ok, key, levelUp, delta} */
    act(action, now) {
      const current = now || Date.now();
      const d = this.data;
      if (this.isSleeping()) return { ok: false, key: 'blocked' };
      const cd = COOLDOWN[action] || 0;
      if (current - (this.lastAction[action] || 0) < cd) return { ok: false, key: 'cooldown' };

      const beforeAffection = d.affection;
      const delta = { mood: 0, hunger: 0, energy: 0, affection: 0 };
      let key = action;

      switch (action) {
        case 'pat':
          delta.mood = 5; delta.affection = 2;
          break;
        case 'feed':
          if (d.hunger > 92) return { ok: false, key: 'feedFull' };
          delta.hunger = 26; delta.mood = 5; delta.energy = 3; delta.affection = 3;
          break;
        case 'play':
          if (d.energy < 18) return { ok: false, key: 'playTired' };
          delta.mood = 18; delta.energy = -14; delta.hunger = -8; delta.affection = 5;
          break;
        case 'rest':
          this.sleepUntil = current + 6000;
          delta.affection = 2;
          break;
        default:
          return { ok: false, key: 'blocked' };
      }

      for (const k of Object.keys(delta)) d[k] = k === 'affection' ? d[k] + delta[k] : clamp(d[k] + delta[k]);
      d.interactions += 1;
      this.lastAction[action] = current;

      const levelUp = this.level().index > this.indexAt(beforeAffection);
      this.onChange(this);
      return { ok: true, key, levelUp, delta };
    }

    indexAt(affection) {
      let index = 0;
      for (let i = 0; i < LEVELS.length; i++) if (affection >= LEVELS[i].at) index = i;
      return index;
    }

    /** 休息结束后补回精力。 */
    finishRest() {
      if (!this.isSleeping() && this.sleepUntil === 0) return false;
      if (this.isSleeping()) return false;
      this.sleepUntil = 0;
      this.data.energy = clamp(this.data.energy + 30);
      this.data.mood = clamp(this.data.mood + 4);
      this.onChange(this);
      return true;
    }

    summary() {
      const d = this.data;
      return `${d.name} · 心情 ${Math.round(d.mood)} / 饱食 ${Math.round(d.hunger)} / 精力 ${Math.round(d.energy)}`;
    }
  }

  global.XPetty = global.XPetty || {};
  global.XPetty.PetState = PetState;
  global.XPetty.LEVELS = LEVELS;
})(window);
