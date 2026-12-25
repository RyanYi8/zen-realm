/**
 * 多轨白噪音混音与音效服务
 * - 统一管理最多 4 轨同时播放（听音页 / 静坐页 / 木鱼页共用状态与上限）
 * - 定时关闭基于墙钟 timerEndAt，最后 5 秒线性渐弱并静默停止，绝不强跳页面
 * - 切后台/锁屏到期回前台后立即校正为停止状态
 * - 预留外部长音频扩展位（未启用前不在 UI 展示）
 */

const {
  MAX_ACTIVE_TRACKS,
  AUDIO_TRACKS,
  SFX_SOURCES,
  AUDIO_PRESETS,
  TIMER_OPTIONS,
  LONG_AUDIO_EXTENSION,
  getTrackById
} = require('../data/audio-config');
const EventBus = require('../utils/event-bus');

const FADE_WINDOW_SEC = 5;

function createPlatformAudioFactory() {
  let optionInitialized = false;
  return {
    initOptions() {
      if (optionInitialized) return;
      optionInitialized = true;
      if (typeof wx !== 'undefined' && typeof wx.setInnerAudioOption === 'function') {
        try {
          wx.setInnerAudioOption({ obeyMuteSwitch: false, mixWithOther: true });
        } catch (e) {}
      }
    },
    createTrack(src, volume, loop) {
      if (typeof wx === 'undefined' || typeof wx.createInnerAudioContext !== 'function') {
        return {
          src,
          loop,
          volume,
          playing: false,
          play() { this.playing = true; },
          stop() { this.playing = false; },
          destroy() { this.playing = false; }
        };
      }
      const ctx = wx.createInnerAudioContext();
      ctx.src = src;
      ctx.loop = Boolean(loop);
      ctx.volume = Math.max(0, Math.min(1, volume));
      ctx.onError((err) => {
        console.warn('[AudioManager] InnerAudioContext error:', src, err);
      });
      return ctx;
    }
  };
}

class AudioManager {
  constructor(factory = createPlatformAudioFactory()) {
    this._factory = factory;
    this._contexts = Object.create(null); // trackId -> InnerAudioContext
    this._activeVolumes = Object.create(null); // trackId -> 0..100
    this._activePresetId = '';

    this._timerMinutes = 0;
    this._timerEndAt = 0; // wall clock ms
    this._ticker = null;

    this._sfxMuyu = null;
    this._sfxChime = null;

    // 预留外部长音频扩展位
    this.longAudioExtension = { ...LONG_AUDIO_EXTENSION };
  }

  setFactory(factory) {
    this.stopAll({ silent: true });
    this._factory = factory;
  }

  _ensureOptions() {
    this._factory.initOptions();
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
      this.syncTimer(Date.now());
    }, 500);
  }

  getActiveCount() {
    return Object.keys(this._activeVolumes).length;
  }

  isTrackActive(id) {
    return this._activeVolumes[id] !== undefined;
  }

  getSnapshot(nowMs = Date.now()) {
    const remainSec = this._timerEndAt > 0
      ? Math.max(0, Math.ceil((this._timerEndAt - nowMs) / 1000))
      : 0;
    return {
      activeVolumes: { ...this._activeVolumes },
      activeCount: this.getActiveCount(),
      maxTracks: MAX_ACTIVE_TRACKS,
      activePresetId: this._activePresetId,
      timerMinutes: this._timerMinutes,
      timerRemainSec: remainSec
    };
  }

  toggleTrack(id, customVol) {
    if (this.isTrackActive(id)) {
      this.stopTrack(id);
      this._activePresetId = '';
      this._emit();
      return { ok: true, active: false };
    }
    if (this.getActiveCount() >= MAX_ACTIVE_TRACKS) {
      return { ok: false, err: `最多同时叠加 ${MAX_ACTIVE_TRACKS} 种声音` };
    }
    const track = getTrackById(id);
    if (!track) return { ok: false, err: '未找到音轨' };

    const vol = typeof customVol === 'number' ? customVol : track.defaultVol;
    this._startTrackContext(track, vol);
    this._activePresetId = '';
    this._emit();
    return { ok: true, active: true };
  }

  _startTrackContext(track, volPercent) {
    this._ensureOptions();
    const clamped = Math.max(5, Math.min(100, Math.round(volPercent)));
    this._activeVolumes[track.id] = clamped;
    if (this._contexts[track.id]) {
      this._contexts[track.id].volume = clamped / 100;
      return;
    }
    const ctx = this._factory.createTrack(track.src, clamped / 100, true);
    this._contexts[track.id] = ctx;
    try {
      ctx.play();
    } catch (e) {}
  }

  setTrackVolume(id, volPercent) {
    const clamped = Math.max(5, Math.min(100, Math.round(Number(volPercent))));
    if (!this.isTrackActive(id)) return;
    this._activeVolumes[id] = clamped;
    const ctx = this._contexts[id];
    if (ctx) {
      const scale = this._currentFadeScale(Date.now());
      ctx.volume = (clamped / 100) * scale;
    }
    this._emit();
  }

  stopTrack(id) {
    const ctx = this._contexts[id];
    if (ctx) {
      try { ctx.stop(); } catch (e) {}
      try { ctx.destroy(); } catch (e) {}
      delete this._contexts[id];
    }
    delete this._activeVolumes[id];
  }

  applyPreset(presetId) {
    const preset = AUDIO_PRESETS.find((p) => p.id === presetId);
    if (!preset) return { ok: false, err: '预设不存在' };
    // 先停掉旧音轨，但保留当前已设定时（如需）
    Object.keys(this._contexts).forEach((id) => this.stopTrack(id));
    this._activeVolumes = Object.create(null);

    Object.entries(preset.tracks).forEach(([id, vol]) => {
      const track = getTrackById(id);
      if (track) this._startTrackContext(track, vol);
    });
    this._activePresetId = preset.id;
    this._emit();
    return { ok: true, preset };
  }

  cycleTimer(nowMs = Date.now()) {
    const idx = TIMER_OPTIONS.indexOf(this._timerMinutes);
    const nextMin = TIMER_OPTIONS[(idx + 1) % TIMER_OPTIONS.length];
    return this.setTimerMinutes(nextMin, nowMs);
  }

  setTimerMinutes(minutes, nowMs = Date.now()) {
    if (!TIMER_OPTIONS.includes(minutes)) return { ok: false };
    this._clearTicker();
    this._timerMinutes = minutes;
    if (minutes === 0) {
      this._timerEndAt = 0;
      this._applyFadeScale(1);
    } else {
      this._timerEndAt = nowMs + minutes * 60 * 1000;
      this._applyFadeScale(1);
      this._startTicker();
    }
    this._emit(nowMs);
    return { ok: true, minutes };
  }

  _currentFadeScale(nowMs) {
    if (!this._timerEndAt) return 1;
    const remainSec = (this._timerEndAt - nowMs) / 1000;
    if (remainSec <= 0) return 0;
    if (remainSec < FADE_WINDOW_SEC) {
      return Math.max(0.02, remainSec / FADE_WINDOW_SEC);
    }
    return 1;
  }

  _applyFadeScale(scale) {
    Object.keys(this._contexts).forEach((id) => {
      const ctx = this._contexts[id];
      const base = (this._activeVolumes[id] || 50) / 100;
      if (ctx) {
        ctx.volume = Math.max(0, Math.min(1, base * scale));
      }
    });
  }

  /**
   * 墙钟定时校验：最后 5 秒线性渐弱，到期静默停止且保留用户所在页面与状态
   */
  syncTimer(nowMs = Date.now()) {
    if (!this._timerEndAt) return this.getSnapshot(nowMs);
    const remainMs = this._timerEndAt - nowMs;
    if (remainMs <= 0) {
      this.stopAll({ silent: false, reason: 'timer_expired' });
      EventBus.emit('audio:timer-expired');
      return this.getSnapshot(nowMs);
    }
    const scale = this._currentFadeScale(nowMs);
    if (scale < 1) {
      this._applyFadeScale(scale);
    }
    this._emit(nowMs);
    return this.getSnapshot(nowMs);
  }

  /**
   * 全部停止并取消定时
   */
  stopAll({ silent = false, reason = 'manual' } = {}) {
    this._clearTicker();
    this._timerMinutes = 0;
    this._timerEndAt = 0;
    this._activePresetId = '';
    Object.keys(this._contexts).forEach((id) => this.stopTrack(id));
    this._activeVolumes = Object.create(null);
    if (!silent) {
      this._emit();
    }
    return { ok: true, reason };
  }

  /**
   * 播放电子木鱼短音效（支持快速连敲重播）
   */
  playMuyu() {
    this._ensureOptions();
    if (!this._sfxMuyu) {
      this._sfxMuyu = this._factory.createTrack(SFX_SOURCES.muyu, 0.9, false);
    }
    try {
      this._sfxMuyu.stop();
      if (typeof this._sfxMuyu.seek === 'function') this._sfxMuyu.seek(0);
      this._sfxMuyu.play();
    } catch (e) {}
  }

  /**
   * 播放静坐引磬提示音
   */
  playChime() {
    this._ensureOptions();
    if (!this._sfxChime) {
      this._sfxChime = this._factory.createTrack(SFX_SOURCES.chime, 0.85, false);
    }
    try {
      this._sfxChime.stop();
      if (typeof this._sfxChime.seek === 'function') this._sfxChime.seek(0);
      this._sfxChime.play();
    } catch (e) {}
  }

  _emit(nowMs = Date.now()) {
    EventBus.emit('audio:changed', this.getSnapshot(nowMs));
  }
}

const audioManager = new AudioManager();

module.exports = audioManager;
module.exports.AudioManager = AudioManager;
module.exports.AUDIO_TRACKS = AUDIO_TRACKS;
