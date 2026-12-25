const { AUDIO_TRACKS } = require('../../data/audio-config');
const storage = require('../../services/storage-service');
const practice = require('../../services/practice-service');
const audioManager = require('../../services/audio-manager');
const EventBus = require('../../utils/event-bus');

const TEXT_PRESETS = ['功德 +1', '静心 +1', '烦恼 -1'];

Page({
  data: {
    nightMode: false,
    todayCount: 0,
    totalCount: 0,
    soundOn: true,
    vibrateOn: true,
    floatText: '功德 +1',
    textPresets: TEXT_PRESETS,

    hitAnim: false,
    rippleKey: 0,
    pops: [],
    autoRunning: false,

    activeBgSummary: '未开启',
    bgTracks: [],

    showResetModal: false,
    showTextModal: false,
    textDraft: '',
    showAudioModal: false
  },

  onLoad() {
    this._popSeq = 0;
    this._unsubState = EventBus.on('state:changed', () => this._syncState());
    this._unsubAudio = EventBus.on('audio:changed', () => this._syncAudio());
    this._syncState();
    this._syncAudio();
  },

  onShow() {
    storage.ensureDailyReset(new Date());
    audioManager.syncTimer(Date.now());
    this._syncState();
    this._syncAudio();
  },

  onHide() {
    this._stopAuto();
  },

  onUnload() {
    this._stopAuto();
    if (this._hitTimer) clearTimeout(this._hitTimer);
    if (this._unsubState) this._unsubState();
    if (this._unsubAudio) this._unsubAudio();
  },

  _syncState() {
    const st = storage.getState();
    this.setData({
      nightMode: Boolean(st.prefs.nightMode),
      todayCount: st.muyu.todayDisplayCount,
      totalCount: st.muyu.total,
      soundOn: Boolean(st.prefs.muyuSound),
      vibrateOn: Boolean(st.prefs.muyuVibrate),
      floatText: st.prefs.muyuText || '功德 +1'
    });
  },

  _syncAudio() {
    const snap = audioManager.getSnapshot();
    const activeNames = [];
    const bgTracks = AUDIO_TRACKS.map((tr) => {
      const on = snap.activeVolumes[tr.id] !== undefined;
      if (on) activeNames.push(tr.name);
      return { id: tr.id, name: tr.name, on };
    });
    this.setData({
      bgTracks,
      activeBgSummary: activeNames.length ? activeNames.join(' · ') : '未开启'
    });
  },

  onTapMuyu() {
    const res = practice.tapMuyu(new Date());
    if (!res.ok) {
      this._stopAuto();
      return;
    }

    if (res.autoCheckedIn) {
      wx.showToast({ title: '今日敲击满 10 次，已自动完成打卡', icon: 'none' });
    }

    if (this.data.soundOn) {
      audioManager.playMuyu();
    }
    if (this.data.vibrateOn && typeof wx.vibrateShort === 'function') {
      try {
        wx.vibrateShort({ type: 'light' });
      } catch (e) {}
    }

    // 触发木鱼缩放 + 涟漪 + 浮现文字
    const nextPopList = this.data.pops.slice(-5);
    const txt = this.data.floatText;
    if (txt && txt !== '关闭') {
      this._popSeq += 1;
      nextPopList.push({ id: this._popSeq, text: txt });
    }

    this.setData({
      todayCount: res.todayCount,
      totalCount: res.total,
      hitAnim: true,
      rippleKey: this.data.rippleKey + 1,
      pops: nextPopList
    });

    if (this._hitTimer) clearTimeout(this._hitTimer);
    this._hitTimer = setTimeout(() => {
      this.setData({ hitAnim: false });
    }, 95);
  },

  onToggleSound() {
    practice.updatePrefs({ muyuSound: !this.data.soundOn });
  },

  onToggleVibrate() {
    practice.updatePrefs({ muyuVibrate: !this.data.vibrateOn });
  },

  onOpenTextModal() {
    const cur = this.data.floatText;
    this.setData({
      showTextModal: true,
      textDraft: cur === '关闭' ? '' : cur
    });
  },

  onTextInput(e) {
    this.setData({ textDraft: e.detail.value });
  },

  onPickTextPreset(e) {
    this.setData({ textDraft: e.currentTarget.dataset.text });
  },

  onSaveFloatText() {
    const val = (this.data.textDraft || '').trim();
    if (!practice.updatePrefs({ muyuText: val ? val.slice(0, 12) : '关闭' }).ok) return;
    this.setData({ showTextModal: false });
  },

  onOpenAudioModal() {
    this.setData({ showAudioModal: true });
  },

  onToggleBgTrack(e) {
    const id = e.currentTarget.dataset.id;
    const res = audioManager.toggleTrack(id);
    if (!res.ok) {
      wx.showToast({ title: res.err || '最多同时叠加 4 种声音', icon: 'none' });
    }
  },

  onOpenResetModal() {
    this.setData({ showResetModal: true });
  },

  onConfirmResetToday() {
    const res = practice.resetMuyuTodayDisplay(new Date());
    if (res.ok) {
      this.setData({ showResetModal: false });
      wx.showToast({ title: '今日计数已清零，累计与打卡已保留', icon: 'none' });
    }
  },

  onToggleAuto() {
    if (this.data.autoRunning) {
      this._stopAuto();
    } else {
      this.setData({ autoRunning: true });
      this.onTapMuyu();
      if (!this.data.autoRunning) return;
      this._autoTimer = setInterval(() => {
        this.onTapMuyu();
      }, 1000);
    }
  },

  _stopAuto() {
    if (this._autoTimer) {
      clearInterval(this._autoTimer);
      this._autoTimer = null;
    }
    if (this.data.autoRunning) {
      this.setData({ autoRunning: false });
    }
  },

  onCloseModals() {
    this.setData({
      showResetModal: false,
      showTextModal: false,
      showAudioModal: false
    });
  },

  noop() {}
});
