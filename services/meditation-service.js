/**
 * 静坐计时状态机与跨日分段结算服务
 * 严格满足 PRD 3.5 及第四节验收场景：
 * 1. 基于真实经过时间（segments）校时，暂停区间绝不计入时长，切后台回前台精准校准
 * 2. 跨零点会话按实际静坐时间所属日期分配分钟数，自动打卡记在结束日
 * 3. 提前结束 < 60 秒直接结束，>= 60 秒询问是否计入；计入时不触发自动打卡
 * 4. 同一次会话仅结算一次；清空记录或导入备份后通过 dataEpoch 立即使旧会话失效
 */

const storage = require('./storage-service');
const practice = require('./practice-service');
const audioManager = require('./audio-manager');
const EventBus = require('../utils/event-bus');
const { formatYMD, splitIntervalByLocalDay } = require('../utils/date');

/**
 * 将多个运行时间段按设备本地自然日拆分为整数分钟映射
 * 采用最大余数法保证 ∑每日分钟 === floor(总秒数 / 60)，跨日 23:58 静坐 5 分钟精确得 前日 2 分 + 次日 3 分
 */
function allocateSegmentsToDayMinutes(segments, totalTargetMinutes = null) {
  const secByDay = Object.create(null);
  let totalMs = 0;

  segments.forEach((seg) => {
    if (!seg || !Number.isFinite(seg.startMs) || !Number.isFinite(seg.endMs) || seg.endMs <= seg.startMs) {
      return;
    }
    const slices = splitIntervalByLocalDay(seg.startMs, seg.endMs);
    slices.forEach(({ ymd, ms }) => {
      secByDay[ymd] = (secByDay[ymd] || 0) + ms / 1000;
      totalMs += ms;
    });
  });

  const targetTotalMin =
    totalTargetMinutes !== null ? totalTargetMinutes : Math.floor(totalMs / 60000);
  if (targetTotalMin <= 0) return {};

  const entries = Object.keys(secByDay)
    .sort()
    .map((ymd) => {
      const exactMin = secByDay[ymd] / 60;
      const base = Math.floor(exactMin);
      return { ymd, base, rem: exactMin - base };
    });

  let allocated = entries.reduce((sum, e) => sum + e.base, 0);
  let remain = targetTotalMin - allocated;

  if (remain > 0) {
    const byRem = [...entries].sort((a, b) => b.rem - a.rem);
    for (let i = 0; i < byRem.length && remain > 0; i++) {
      byRem[i].base += 1;
      remain -= 1;
    }
  } else if (remain < 0) {
    const byRemAsc = [...entries].sort((a, b) => a.rem - b.rem);
    for (let i = 0; i < byRemAsc.length && remain < 0; i++) {
      if (byRemAsc[i].base > 0) {
        byRemAsc[i].base -= 1;
        remain += 1;
      }
    }
  }

  const out = {};
  entries.forEach((e) => {
    if (e.base > 0) out[e.ymd] = e.base;
  });
  return out;
}

class MeditationService {
  constructor() {
    this.status = 'idle'; // 'idle' | 'running' | 'paused' | 'pending'
    this.durationMin = 20;
    this.chimeEnabled = true;
    this.breathEnabled = true;

    this._segments = []; // [{ startMs, endMs | null }]
    this._sessionEpoch = 0;
    this._ticker = null;
    this._pendingSettlement = null;

    // 监听清空/导入事件：立即作废正在进行的静坐会话，防止旧会话再写入
    EventBus.on('state:replaced', () => {
      this.abortActiveSession();
    });
  }

  _setKeepScreenOn(enable) {
    if (typeof wx !== 'undefined' && typeof wx.setKeepScreenOn === 'function') {
      wx.setKeepScreenOn({ keepScreenOn: Boolean(enable) });
    }
  }

  _clearTicker() {
    if (this._ticker) {
      clearInterval(this._ticker);
      this._ticker = null;
    }
  }

  _startTicker() {
    this._clearTicker();
    this._ticker = setInterval(() => {
      this.sync(Date.now());
    }, 500);
  }

  _calcElapsedMs(nowMs) {
    let total = 0;
    for (let i = 0; i < this._segments.length; i++) {
      const seg = this._segments[i];
      const end = seg.endMs !== null ? seg.endMs : nowMs;
      if (end > seg.startMs) total += end - seg.startMs;
    }
    return total;
  }

  getSnapshot(nowMs = Date.now()) {
    const targetMs = this.durationMin * 60 * 1000;
    const elapsedMs = this.status === 'idle' ? 0 : Math.min(targetMs, this._calcElapsedMs(nowMs));
    const remainSec = Math.max(0, Math.ceil((targetMs - elapsedMs) / 1000));
    const elapsedSec = Math.floor(elapsedMs / 1000);
    const progress = targetMs > 0 ? Math.min(1, elapsedMs / targetMs) : 0;

    return {
      status: this.status,
      pendingMinutes: this._pendingSettlement ? this._pendingSettlement.mins : 0,
      durationMin: this.durationMin,
      remainSec,
      elapsedSec,
      progress,
      chimeEnabled: this.chimeEnabled,
      breathEnabled: this.breathEnabled
    };
  }

  setDuration(minutes) {
    if (this.status !== 'idle') return { ok: false, err: '静坐进行中无法修改时长' };
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 120) {
      return { ok: false, err: '请输入 1～120 的整数分钟' };
    }
    this.durationMin = minutes;
    this._emit();
    return { ok: true };
  }

  setChimeEnabled(val) {
    this.chimeEnabled = Boolean(val);
    this._emit();
  }

  setBreathEnabled(val) {
    this.breathEnabled = Boolean(val);
    this._emit();
  }

  syncKeepAwakePref() {
    const keepAwake = Boolean(storage.getState().prefs.keepAwake);
    this._setKeepScreenOn(this.status === 'running' && keepAwake);
  }

  start(nowMs = Date.now()) {
    if (this.status !== 'idle') return;
    const st = storage.getState(new Date(nowMs));
    if (storage.getLoadError()) {
      EventBus.emit('storage:failed', '记录只读，请到「备份与设置」重试读取');
      return;
    }
    this._sessionEpoch = storage.getDataEpoch();
    this._segments = [{ startMs: nowMs, endMs: null }];
    this.status = 'running';

    if (this.chimeEnabled) {
      audioManager.playChime();
    }
    if (st.prefs.keepAwake) {
      this._setKeepScreenOn(true);
    }
    this._startTicker();
    this._emit(nowMs);
  }

  pause(nowMs = Date.now()) {
    if (this.status !== 'running') return;
    // 到点和最后一次 tick 之间的暂停也应按自然结束结算。
    if (this._calcElapsedMs(nowMs) >= this.durationMin * 60000) {
      this.sync(nowMs);
      return;
    }
    const active = this._segments[this._segments.length - 1];
    if (active && active.endMs === null) {
      active.endMs = Math.max(active.startMs, nowMs);
    }
    this.status = 'paused';
    this._clearTicker();
    this._setKeepScreenOn(false);
    this._emit(nowMs);
  }

  resume(nowMs = Date.now()) {
    if (this.status !== 'paused') return;
    this._segments.push({ startMs: nowMs, endMs: null });
    this.status = 'running';
    if (storage.getState(new Date(nowMs)).prefs.keepAwake) {
      this._setKeepScreenOn(true);
    }
    this._startTicker();
    this._emit(nowMs);
  }

  /**
   * 校时入口：定时 tick 和 App/Page onShow 均调用此方法，保证后台回归精准结算且只结算一次
   */
  sync(nowMs = Date.now()) {
    if (this.status !== 'running') return this.getSnapshot(nowMs);

    // 若外部发生了清空或导入，当前会话已作废
    if (this._sessionEpoch !== storage.getDataEpoch()) {
      this.abortActiveSession();
      return this.getSnapshot(nowMs);
    }

    const targetMs = this.durationMin * 60 * 1000;
    const elapsedMs = this._calcElapsedMs(nowMs);

    if (elapsedMs >= targetMs) {
      // 精确定位到理论完成时刻，避免切后台很久之后归入错误时间段
      const overshootMs = elapsedMs - targetMs;
      const finishAtMs = nowMs - overshootMs;
      const active = this._segments[this._segments.length - 1];
      if (active && active.endMs === null) {
        active.endMs = Math.max(active.startMs, finishAtMs);
      }
      this._settleNaturalCompletion(finishAtMs, nowMs);
      return this.getSnapshot(nowMs);
    }

    this._emit(nowMs);
    return this.getSnapshot(nowMs);
  }

  _settleNaturalCompletion(finishAtMs, nowMs) {
    this._clearTicker();
    this._setKeepScreenOn(false);
    const result = {
      type: 'natural',
      mins: this.durationMin,
      dayMinutes: allocateSegmentsToDayMinutes(this._segments, this.durationMin),
      checkinYmd: formatYMD(new Date(finishAtMs))
    };
    this._saveSettlement(result, nowMs);
    if (this.chimeEnabled) audioManager.playChime();
  }

  // 结算日期固定为实际结束日。写入时使用当前时间，避免隔日重试重置当天木鱼。
  _saveSettlement(result, nowMs) {
    this.status = 'pending';
    this._pendingSettlement = null;
    const saved = practice.recordMeditationSplit(
      result.dayMinutes, result.checkinYmd, new Date(nowMs)
    );
    if (!saved.ok) {
      this._pendingSettlement = result;
      this._emit(nowMs);
      return { recorded: false, err: saved.err };
    }

    this.status = 'idle';
    this._segments = [];
    if (result.type === 'natural') EventBus.emit('meditation:completed', result);
    this._emit(nowMs);
    return { recorded: true, ...result };
  }

  retrySettlement(nowMs = Date.now()) {
    if (!this._pendingSettlement || this._sessionEpoch !== storage.getDataEpoch()) {
      return { recorded: false };
    }
    return this._saveSettlement(this._pendingSettlement, nowMs);
  }

  /**
   * 提前结束检查（通常在暂停态点击「提前结束」调用）
   * - < 60 秒：直接结束回待机，不弹窗
   * - >= 60 秒：返回待确认信息，等待用户选择是否计入
   */
  requestEarlyFinish(nowMs = Date.now()) {
    if (this.status === 'running') {
      this.pause(nowMs);
    }
    if (this.status !== 'paused') {
      return { action: 'none', elapsedSec: 0, mins: 0 };
    }
    const elapsedSec = Math.floor(this._calcElapsedMs(nowMs) / 1000);
    if (elapsedSec < 60) {
      this.abortActiveSession();
      return { action: 'discarded', elapsedSec, mins: 0 };
    }
    return {
      action: 'confirm',
      elapsedSec,
      mins: Math.floor(elapsedSec / 60)
    };
  }

  /**
   * 确认提前结束结果：计入实际时长，但不触发自动打卡（PRD 3.5）
   */
  commitEarlyFinish(shouldRecord, nowMs = Date.now()) {
    if (this.status !== 'paused') return { recorded: false, mins: 0 };
    const mins = Math.floor(this._calcElapsedMs(nowMs) / 60000);
    if (!shouldRecord || mins < 1 || this._sessionEpoch !== storage.getDataEpoch()) {
      this.abortActiveSession();
      return { recorded: false, mins: 0 };
    }
    return this._saveSettlement({
      type: 'early',
      mins,
      dayMinutes: allocateSegmentsToDayMinutes(this._segments, mins),
      checkinYmd: null
    }, nowMs);
  }

  /**
   * 强制终止当前会话（不写任何记录，用于清空/导入或 <60 秒早退）
   */
  abortActiveSession() {
    this._clearTicker();
    this._setKeepScreenOn(false);
    this._pendingSettlement = null;
    this.status = 'idle';
    this._segments = [];
    this._emit();
  }

  _emit(nowMs = Date.now()) {
    EventBus.emit('meditation:changed', this.getSnapshot(nowMs));
  }
}

const meditationService = new MeditationService();

module.exports = meditationService;
module.exports.MeditationService = MeditationService;
module.exports.allocateSegmentsToDayMinutes = allocateSegmentsToDayMinutes;
