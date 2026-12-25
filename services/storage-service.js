/**
 * 本地持久化与事务替换服务
 * - 使用 wx.getStorageSync / wx.setStorageSync，无后端依赖
 * - 首次启动默认空态（无任何演示数据）
 * - 写入失败时保留原有内存与存储数据（Write-Before-Commit）
 * - 清空或导入成功后递增 dataEpoch 并通知静坐等后台会话立即失效
 */

const { formatYMD } = require('../utils/date');
const { createEmptyState, validateBackupPayload } = require('../utils/validator');
const EventBus = require('../utils/event-bus');

const STORAGE_KEY = 'zen_realm_state_v2';

function createWxAdapter() {
  return {
    get(key) {
      const raw = wx.getStorageSync(key);
      // 微信对未设置的键返回空字符串。已有键却读到空值时，不能按首次使用处理。
      if ((raw === '' || raw === undefined) && wx.getStorageInfoSync().keys.includes(key)) {
        return null;
      }
      return raw;
    },
    set(key, val) {
      wx.setStorageSync(key, val);
    }
  };
}

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

class StorageService {
  constructor(adapter = createWxAdapter()) {
    this._adapter = adapter;
    this._state = null;
    this._loadError = '';
    this._dataEpoch = 1;
  }

  setAdapter(adapter) {
    this._adapter = adapter;
    this._state = null;
    this._loadError = '';
  }

  getDataEpoch() {
    return this._dataEpoch;
  }

  getLoadError() {
    return this._loadError;
  }

  load(now = new Date()) {
    let next;
    try {
      const raw = this._adapter.get(STORAGE_KEY);
      if (raw === '' || raw === undefined) {
        next = createEmptyState(now);
      } else {
        const result = validateBackupPayload(typeof raw === 'string' ? raw : JSON.stringify(raw));
        if (result.ok) {
          next = result.state;
        } else {
          this._loadError = result.code === 'incompatible'
            ? '本地数据版本不兼容'
            : '本地数据不完整或已损坏';
        }
      }
    } catch (err) {
      this._loadError = '读取本地记录失败';
    }

    if (!next) {
      // 仅供页面展示。重读或确认导入成功前，不能将占位数据写回或导出。
      if (!this._state) this._state = createEmptyState(now);
      return this._state;
    }
    const recovered = Boolean(this._loadError);
    this._loadError = '';
    this._state = next;
    const reset = this.ensureDailyReset(now);
    if (recovered && !reset) {
      EventBus.emit('state:changed', { reason: 'reload', state: this._state });
    }
    return this._state;
  }

  getState(now = new Date()) {
    if (!this._state) {
      this.load(now);
    } else {
      this.ensureDailyReset(now);
    }
    return this._state;
  }

  /**
   * 跨零点自动重置今日木鱼显示与当日木鱼计数（保留累计与历史打卡）
   */
  ensureDailyReset(now = new Date()) {
    if (!this._state || this._loadError) return false;
    const today = formatYMD(now);
    if (this._state.muyu.todayDate !== today) {
      const next = deepClone(this._state);
      next.muyu.todayDate = today;
      next.muyu.todayDisplayCount = 0;
      next.muyu.todayActualCount = 0;
      try {
        this._adapter.set(STORAGE_KEY, JSON.stringify(next));
        this._state = next;
        EventBus.emit('state:changed', { reason: 'daily_reset', state: this._state });
        return true;
      } catch (err) {
        EventBus.emit('storage:failed', '今日木鱼计数重置失败，请稍后重试');
        return false;
      }
    }
    return false;
  }

  _writeFailure(err) {
    EventBus.emit('storage:failed', err);
    return { ok: false, err, state: this._state };
  }

  // 写前克隆，写入失败时不污染内存状态
  mutate(mutator, now = new Date(), failureMessage = '本地保存失败，请重试') {
    const current = this.getState(now);
    if (this._loadError) return this._writeFailure('记录只读，请到「备份与设置」重试读取');
    const draft = deepClone(current);
    const meta = mutator(draft, now);
    if (meta === false) {
      return { ok: true, changed: false, state: this._state };
    }
    try {
      this._adapter.set(STORAGE_KEY, JSON.stringify(draft));
      this._state = draft;
      EventBus.emit('state:changed', { reason: 'mutate', state: this._state });
      return { ok: true, changed: true, state: this._state, meta };
    } catch (err) {
      return this._writeFailure(failureMessage);
    }
  }

  /**
   * 整份数据事务替换（导入备份 / 清空记录）：
   * 1. 先尝试写入本地存储
   * 2. 写入失败直接返回，原内存状态、静坐会话、dataEpoch 均不变
   * 3. 写入成功后递增 dataEpoch、替换内存、广播 state:replaced 使旧静坐会话失效
   */
  replaceStateTransactionally(nextState, { reason = 'replace', now = new Date() } = {}) {
    if (this._loadError && reason !== 'import') {
      return { ok: false, err: this._loadError };
    }
    const candidate = deepClone(nextState);
    // 导入后立刻校验是否跨日
    const today = formatYMD(now);
    if (candidate.muyu.todayDate !== today) {
      candidate.muyu.todayDate = today;
      candidate.muyu.todayDisplayCount = 0;
      candidate.muyu.todayActualCount = 0;
    }
    try {
      this._adapter.set(STORAGE_KEY, JSON.stringify(candidate));
    } catch (err) {
      console.error('[StorageService] replace write failed:', err);
      return { ok: false, err: '存储写入失败，已保留原数据' };
    }
    this._loadError = '';
    this._dataEpoch += 1;
    this._state = candidate;
    EventBus.emit('state:replaced', { reason, epoch: this._dataEpoch, state: this._state });
    EventBus.emit('state:changed', { reason, state: this._state });
    return { ok: true, epoch: this._dataEpoch, state: this._state };
  }

  /**
   * 清空个人记录与统计，保留昵称、头像与偏好设置（PRD 3.5）
   */
  clearPersonalRecords(now = new Date()) {
    const cur = this.getState(now);
    const empty = createEmptyState(now);
    const next = {
      ...empty,
      profile: deepClone(cur.profile),
      prefs: deepClone(cur.prefs)
    };
    return this.replaceStateTransactionally(next, { reason: 'clear', now });
  }

  importValidatedState(validatedState, now = new Date()) {
    return this.replaceStateTransactionally(validatedState, { reason: 'import', now });
  }

  exportBackupString(now = new Date()) {
    const state = this.getState(now);
    if (this._loadError) return null;
    const payload = {
      ...deepClone(state),
      exportedAt: (now instanceof Date ? now : new Date(now)).toISOString()
    };
    return JSON.stringify(payload, null, 2);
  }
}

const storageService = new StorageService();

module.exports = storageService;
module.exports.StorageService = StorageService;
module.exports.STORAGE_KEY = STORAGE_KEY;
