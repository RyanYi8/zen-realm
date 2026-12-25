const { AUDIO_TRACKS, AUDIO_PRESETS, MAX_ACTIVE_TRACKS } = require('../../data/audio-config');
const audioManager = require('../../services/audio-manager');
const storage = require('../../services/storage-service');
const EventBus = require('../../utils/event-bus');
const { pad2 } = require('../../utils/date');

Page({
  data: {
    statusBarHeight: 20,
    nightMode: false,
    lockTip: true,
    presets: AUDIO_PRESETS,
    activePresetId: '',
    tracks: [],
    activeCount: 0,
    maxTracks: MAX_ACTIVE_TRACKS,
    timerLabel: '不限时'
  },

  onLoad() {
    const app = getApp();
    const layout = (app && app.globalData && app.globalData.layout) || {};
    this.setData({ statusBarHeight: layout.statusBarHeight || 20 });

    this._unsubAudio = EventBus.on('audio:changed', () => this._syncView());
    this._unsubState = EventBus.on('state:changed', () => this._syncPrefs());
    this._syncPrefs();
    this._syncView();
  },

  onShow() {
    audioManager.syncTimer(Date.now());
    this._syncPrefs();
    this._syncView();
  },

  onUnload() {
    if (this._unsubAudio) this._unsubAudio();
    if (this._unsubState) this._unsubState();
  },

  _syncPrefs() {
    const prefs = storage.getState().prefs;
    this.setData({
      nightMode: Boolean(prefs.nightMode),
      lockTip: Boolean(prefs.lockTip)
    });
  },

  _syncView() {
    const snap = audioManager.getSnapshot();
    const tracks = AUDIO_TRACKS.map((tr) => {
      const on = snap.activeVolumes[tr.id] !== undefined;
      return {
        ...tr,
        on,
        vol: on ? snap.activeVolumes[tr.id] : tr.defaultVol
      };
    });

    const timerLabel = snap.timerRemainSec > 0
      ? `${pad2(Math.floor(snap.timerRemainSec / 60))}:${pad2(snap.timerRemainSec % 60)}`
      : '不限时';

    this.setData({
      tracks,
      activeCount: snap.activeCount,
      activePresetId: snap.activePresetId,
      timerLabel
    });
  },

  onApplyPreset(e) {
    const id = e.currentTarget.dataset.id;
    const res = audioManager.applyPreset(id);
    if (res.ok && res.preset) {
      wx.showToast({ title: `已开启「${res.preset.name}」`, icon: 'none' });
    }
  },

  onToggleTrack(e) {
    const id = e.currentTarget.dataset.id;
    const res = audioManager.toggleTrack(id);
    if (!res.ok) {
      wx.showToast({ title: res.err || '最多同时叠加 4 种声音', icon: 'none' });
    }
  },

  onVolumeChanging(e) {
    const id = e.currentTarget.dataset.id;
    const val = Number(e.detail.value);
    if (audioManager.isTrackActive(id)) {
      audioManager.setTrackVolume(id, val);
    }
  },

  onVolumeChange(e) {
    const id = e.currentTarget.dataset.id;
    const val = Number(e.detail.value);
    if (audioManager.isTrackActive(id)) {
      audioManager.setTrackVolume(id, val);
    } else {
      const res = audioManager.toggleTrack(id, val);
      if (!res.ok) {
        wx.showToast({ title: res.err || '最多同时叠加 4 种声音', icon: 'none' });
        this._syncView();
      }
    }
  },

  onCycleTimer() {
    const res = audioManager.cycleTimer();
    if (res.ok) {
      wx.showToast({
        title: res.minutes > 0 ? `定时 ${res.minutes} 分钟后渐弱停止` : '已取消定时',
        icon: 'none'
      });
    }
  },

  onStopAll() {
    audioManager.stopAll();
    wx.showToast({ title: '已全部停止', icon: 'none' });
  }
});
