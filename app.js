const storage = require('./services/storage-service');
const audioManager = require('./services/audio-manager');
const meditationService = require('./services/meditation-service');
const EventBus = require('./utils/event-bus');

App({
  onLaunch() {
    this._initLayoutMetrics();
    // 自动保存和手动操作共用失败提示，避免连续滚动等操作反复弹出同一条提示。
    EventBus.on('storage:failed', (title) => {
      const now = Date.now();
      if (this._lastError === title && now - this._lastErrorAt < 1800) return;
      this._lastError = title;
      this._lastErrorAt = now;
      wx.showToast({ title, icon: 'none', duration: 2600 });
    });
    EventBus.on('state:changed', () => { this._lastError = ''; });
    storage.load();

    // 听音定时到期时全局轻提示，不打断用户当前页面
    EventBus.on('audio:timer-expired', () => {
      wx.showToast({
        title: '听音定时已到，已渐弱停止',
        icon: 'none',
        duration: 2200
      });
    });

    // 静坐自然结束全局轻提示
    EventBus.on('meditation:completed', (res) => {
      if (res && res.mins) {
        wx.showToast({
          title: `静坐 ${res.mins} 分钟圆满，已自动打卡`,
          icon: 'none',
          duration: 2400
        });
      }
    });
  },

  onShow() {
    const now = new Date();
    if (storage.getLoadError() && !this._loadWarningShown) {
      this._loadWarningShown = true;
      wx.showModal({
        title: storage.getLoadError(),
        content: '当前记录只读，页面显示的统计可能不完整。请到「我的 → 备份与设置」重新读取，或使用已有备份恢复。',
        showCancel: false
      });
    }
    // 跨日重置今日数据、校准听音定时与静坐倒计时（含锁屏/后台回归）
    storage.ensureDailyReset(now);
    audioManager.syncTimer(now.getTime());
    // 后台结算失败时，用户可能没看到提示。
    if (meditationService.status === 'pending') {
      wx.showToast({ title: '静坐记录未保存，请在「静坐计时」重试', icon: 'none', duration: 2600 });
    }
    meditationService.sync(now.getTime());
  },

  _initLayoutMetrics() {
    let statusBarHeight = 20;
    let windowWidth = 375;
    let navBarHeight = 44;
    let capsuleRightSpace = 96;

    try {
      const win = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
      statusBarHeight = win.statusBarHeight || 20;
      windowWidth = win.windowWidth || 375;
      const menu = wx.getMenuButtonBoundingClientRect ? wx.getMenuButtonBoundingClientRect() : null;
      if (menu && menu.height) {
        navBarHeight = (menu.top - statusBarHeight) * 2 + menu.height;
        capsuleRightSpace = windowWidth - menu.left + 8;
      }
    } catch (e) {}

    this.globalData.layout = {
      statusBarHeight,
      navBarHeight,
      totalNavHeight: statusBarHeight + navBarHeight,
      capsuleRightSpace,
      windowWidth
    };
  },

  globalData: {
    layout: {
      statusBarHeight: 20,
      navBarHeight: 44,
      totalNavHeight: 64,
      capsuleRightSpace: 96,
      windowWidth: 375
    }
  }
});
