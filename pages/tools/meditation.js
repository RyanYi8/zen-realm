const { AUDIO_TRACKS } = require('../../data/audio-config');
const storage = require('../../services/storage-service');
const practice = require('../../services/practice-service');
const meditationService = require('../../services/meditation-service');
const audioManager = require('../../services/audio-manager');
const EventBus = require('../../utils/event-bus');
const { pad2 } = require('../../utils/date');

const PRESET_MINUTES = [5, 10, 20, 30, 45];

Page({
  data: {
    nightMode: false,
    status: 'idle', // idle | running | paused | pending
    pendingMinutes: 0,
    durationMin: 20,
    isCustomDuration: false,
    presets: PRESET_MINUTES,
    clockText: '20:00',
    chimeEnabled: true,
    breathEnabled: true,
    keepAwake: true,
    activeBgSummary: '未开启',
    bgTracks: [],

    showCustomModal: false,
    customDraft: '20',
    showEarlyModal: false,
    earlyMins: 0,
    showAudioModal: false
  },

  onLoad() {
    this._unsubMed = EventBus.on('meditation:changed', () => this._syncAll());
    this._unsubState = EventBus.on('state:changed', () => this._syncAll());
    this._unsubAudio = EventBus.on('audio:changed', () => this._syncAudio());
    this._syncAll();
    this._syncAudio();
  },

  onReady() {
    this._initRingCanvas();
  },

  onShow() {
    meditationService.sync(Date.now());
    audioManager.syncTimer(Date.now());
    this._syncAll();
    this._syncAudio();
  },

  onUnload() {
    if (this._unsubMed) this._unsubMed();
    if (this._unsubState) this._unsubState();
    if (this._unsubAudio) this._unsubAudio();
  },

  _initRingCanvas() {
    const query = wx.createSelectorQuery();
    query
      .select('#medRingCanvas')
      .fields({ node: true, size: true })
      .exec((res) => {
        const item = res && res[0];
        if (!item || !item.node) return;
        const canvas = item.node;
        const ctx = canvas.getContext('2d');
        const win = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
        const dpr = Math.min(3, win.pixelRatio || 2);
        const size = item.width || 210;
        canvas.width = size * dpr;
        canvas.height = size * dpr;
        ctx.scale(dpr, dpr);
        this._ringCtx = ctx;
        this._ringSize = size;
        this._drawRing(meditationService.getSnapshot().progress);
      });
  },

  _drawRing(progress) {
    const ctx = this._ringCtx;
    const size = this._ringSize || 210;
    if (!ctx) return;
    const cx = size / 2;
    const cy = size / 2;
    const r = size / 2 - 10;

    ctx.clearRect(0, 0, size, size);
    // 底层轨道圆
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = '#E8E3D9';
    ctx.lineWidth = 5;
    ctx.stroke();

    // 进度圆弧
    if (progress > 0) {
      const start = -Math.PI / 2;
      const end = start + Math.PI * 2 * Math.min(1, progress);
      ctx.beginPath();
      ctx.arc(cx, cy, r, start, end);
      ctx.strokeStyle = '#6B7C6E';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
  },

  _syncAll() {
    const st = storage.getState();
    const snap = meditationService.getSnapshot();
    const mm = pad2(Math.floor(snap.remainSec / 60));
    const ss = pad2(snap.remainSec % 60);

    this.setData({
      nightMode: Boolean(st.prefs.nightMode),
      keepAwake: Boolean(st.prefs.keepAwake),
      status: snap.status,
      pendingMinutes: snap.pendingMinutes,
      durationMin: snap.durationMin,
      isCustomDuration: !PRESET_MINUTES.includes(snap.durationMin),
      clockText: `${mm}:${ss}`,
      chimeEnabled: snap.chimeEnabled,
      breathEnabled: snap.breathEnabled
    });
    this._drawRing(snap.progress);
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

  onSelectPreset(e) {
    const mins = Number(e.currentTarget.dataset.min);
    meditationService.setDuration(mins);
  },

  onOpenCustomDuration() {
    this.setData({
      showCustomModal: true,
      customDraft: String(this.data.durationMin)
    });
  },

  onCustomInput(e) {
    this.setData({ customDraft: e.detail.value });
  },

  onConfirmCustomDuration() {
    const raw = (this.data.customDraft || '').trim();
    if (!/^\d+$/.test(raw)) {
      wx.showToast({ title: '请输入 1～120 的整数', icon: 'none' });
      return;
    }
    const val = Number(raw);
    const res = meditationService.setDuration(val);
    if (!res.ok) {
      wx.showToast({ title: res.err, icon: 'none' });
      return;
    }
    this.setData({ showCustomModal: false });
  },

  onToggleChime() {
    meditationService.setChimeEnabled(!this.data.chimeEnabled);
  },

  onToggleBreath() {
    meditationService.setBreathEnabled(!this.data.breathEnabled);
  },

  onToggleKeepAwake() {
    if (!practice.updatePrefs({ keepAwake: !this.data.keepAwake }).ok) return;
    meditationService.syncKeepAwakePref();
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

  onStart() {
    meditationService.start(Date.now());
  },

  onPause() {
    meditationService.pause(Date.now());
  },

  onResume() {
    meditationService.resume(Date.now());
  },

  onRequestEarlyFinish() {
    const res = meditationService.requestEarlyFinish(Date.now());
    if (res.action === 'discarded') {
      wx.showToast({ title: '静坐不足 1 分钟，已结束', icon: 'none' });
    } else if (res.action === 'confirm') {
      this.setData({
        showEarlyModal: true,
        earlyMins: res.mins
      });
    }
  },

  onCommitEarlyDiscard() {
    meditationService.commitEarlyFinish(false, Date.now());
    this.setData({ showEarlyModal: false });
    wx.showToast({ title: '已结束静坐', icon: 'none' });
  },

  onCommitEarlyRecord() {
    const res = meditationService.commitEarlyFinish(true, Date.now());
    this.setData({ showEarlyModal: false });
    if (res.recorded) {
      wx.showToast({ title: `已计入 ${res.mins} 分钟静坐时长`, icon: 'none' });
    }
  },

  onRetrySave() {
    const res = meditationService.retrySettlement();
    if (res.recorded && res.type === 'early') {
      wx.showToast({ title: `已计入 ${res.mins} 分钟静坐时长`, icon: 'none' });
    }
  },

  onDiscardPending() {
    wx.showModal({
      title: '放弃本次静坐记录？',
      content: '这次静坐将不会计入时长或打卡，放弃后无法恢复。',
      confirmText: '放弃记录',
      success: ({ confirm }) => {
        if (confirm && meditationService.status === 'pending') {
          meditationService.abortActiveSession();
        }
      }
    });
  },

  onCloseModals() {
    this.setData({
      showCustomModal: false,
      showEarlyModal: false,
      showAudioModal: false
    });
  },

  noop() {}
});
