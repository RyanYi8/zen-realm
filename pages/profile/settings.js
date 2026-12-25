const { TEMPLE_INFO } = require('../../data/temple');
const storage = require('../../services/storage-service');
const practice = require('../../services/practice-service');
const meditationService = require('../../services/meditation-service');
const { validateBackupPayload } = require('../../utils/validator');
const EventBus = require('../../utils/event-bus');

Page({
  data: {
    version: TEMPLE_INFO.version,
    loadError: '',
    prefs: {
      muyuVibrate: true,
      keepAwake: true,
      nightMode: false,
      lockTip: true
    },

    // 导出预览弹窗
    showExportModal: false,
    exportCode: '',
    exportTip: '',

    // 导入 2 步弹窗
    showImportStep1: false,
    importRaw: '',
    showImportStep2: false,
    importSummary: null,
    medRunningWarn: false,

    // 清空二次确认弹窗
    showClearModal: false
  },

  onLoad() {
    this._pendingImportState = null;
    this._unsub = EventBus.on('state:changed', () => this._refresh());
    this._refresh();
  },

  onShow() {
    this._refresh();
  },

  onUnload() {
    if (this._unsub) this._unsub();
  },

  _refresh() {
    const st = storage.getState();
    this.setData({ prefs: { ...st.prefs }, loadError: storage.getLoadError() });
  },

  onRetryLoad() {
    if (!storage.getLoadError()) return;
    storage.load();
    this._refresh();
    wx.showToast({ title: storage.getLoadError() || '已重新读取本地记录', icon: 'none' });
  },

  onTogglePref(e) {
    const key = e.currentTarget.dataset.key;
    const nextVal = !this.data.prefs[key];
    if (!practice.updatePrefs({ [key]: nextVal }).ok) return;
    if (key === 'keepAwake') {
      meditationService.syncKeepAwakePref();
    }
  },

  // 1. 导出备份码（复制失败时也保留手动复制预览框）
  onExportBackup() {
    const code = storage.exportBackupString(new Date());
    if (!code) {
      wx.showToast({ title: '请先重新读取本地记录', icon: 'none' });
      return;
    }
    wx.setClipboardData({
      data: code,
      success: () => {
        this.setData({
          showExportModal: true,
          exportCode: code,
          exportTip: '已复制到剪贴板，请妥善保存至备忘录或文件'
        });
      },
      fail: () => {
        this.setData({
          showExportModal: true,
          exportCode: code,
          exportTip: '自动复制未成功，请长按下方备份码手动全选复制'
        });
      }
    });
  },

  onCopyExportAgain() {
    wx.setClipboardData({
      data: this.data.exportCode,
      success: () => wx.showToast({ title: '备份码已复制', icon: 'none' }),
      fail: () => wx.showToast({ title: '复制失败，请长按文本手动复制', icon: 'none' })
    });
  },

  // 2. 导入备份码 第 1 步：粘贴并校验
  onOpenImport() {
    this._pendingImportState = null;
    this.setData({
      showImportStep1: true,
      importRaw: ''
    });
  },

  onImportInput(e) {
    this.setData({ importRaw: e.detail.value });
  },

  onValidateImport() {
    const res = validateBackupPayload(this.data.importRaw);
    if (!res.ok) {
      wx.showToast({ title: `${res.err}，原数据未改动`, icon: 'none', duration: 2400 });
      return;
    }
    this._pendingImportState = res.state;
    const medSnap = meditationService.getSnapshot();
    this.setData({
      showImportStep1: false,
      showImportStep2: true,
      importSummary: res.summary,
      medRunningWarn: medSnap.status !== 'idle'
    });
  },

  // 3. 导入备份码 第 2 步：概览确认后事务覆盖
  onCommitImport() {
    if (!this._pendingImportState) return;
    const res = storage.importValidatedState(this._pendingImportState, new Date());
    if (!res.ok) {
      wx.showToast({ title: res.err || '写入失败，已保留原数据', icon: 'none', duration: 2400 });
      return;
    }
    this._pendingImportState = null;
    this.setData({ showImportStep2: false, importSummary: null });
    wx.showToast({ title: '备份数据已恢复', icon: 'success' });
  },

  // 4. 清空本地个人记录（保留昵称、头像和偏好设置）
  onOpenClear() {
    const medSnap = meditationService.getSnapshot();
    this.setData({
      showClearModal: true,
      medRunningWarn: medSnap.status !== 'idle'
    });
  },

  onCommitClear() {
    const res = storage.clearPersonalRecords(new Date());
    if (!res.ok) {
      wx.showToast({ title: res.err || '清空失败，已保留原数据', icon: 'none' });
      return;
    }
    this.setData({ showClearModal: false });
    wx.showToast({ title: '个人记录已清空，资料与偏好已保留', icon: 'none' });
  },

  onCloseModals() {
    this._pendingImportState = null;
    this.setData({
      showExportModal: false,
      showImportStep1: false,
      showImportStep2: false,
      showClearModal: false
    });
  },

  noop() {}
});
