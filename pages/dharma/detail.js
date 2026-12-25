const { DHARMA_EVENTS, getEventById, getEventStatus } = require('../../data/dharma');
const storage = require('../../services/storage-service');
const practice = require('../../services/practice-service');
const EventBus = require('../../utils/event-bus');

Page({
  data: {
    nightMode: false,
    event: null,
    status: { text: '', tagCls: '' },
    isFav: false,
    posterVisible: false,
    posterPayload: {},
    posterCopyText: '',
    calendarFailModal: false,
    calendarFailTip: '',
    calendarAuthDenied: false
  },

  onLoad(options) {
    const id = (options && options.id) || DHARMA_EVENTS[1].id;
    this._eventId = id;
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
    const ev = getEventById(this._eventId);
    if (!ev) {
      this.setData({ nightMode: Boolean(st.prefs.nightMode), event: null });
      return;
    }
    const status = getEventStatus(ev, Date.now());
    const isFav = st.favorites.events.includes(ev.id);
    this.setData({
      nightMode: Boolean(st.prefs.nightMode),
      event: ev,
      status,
      isFav
    });
  },

  _buildCopyInfo(ev) {
    return [
      `${ev.displayTitle}`,
      `时间：${ev.fullDateRange}`,
      `地点：${ev.location}`,
      `联系：${ev.phone}`,
      `注意：${ev.note}`
    ].join('\n');
  },

  onToggleFav() {
    const ev = this.data.event;
    if (!ev) return;
    const res = practice.toggleFavorite('events', ev.id);
    if (res.ok) {
      wx.showToast({ title: res.isFav ? '已加入收藏' : '已取消收藏', icon: 'none' });
    }
  },

  onLocationTap() {
    const ev = this.data.event;
    if (!ev) return;
    if (ev.hasValidCoords && typeof ev.latitude === 'number' && typeof ev.longitude === 'number') {
      wx.showActionSheet({
        itemList: ['查看地图', '复制地址'],
        success: (res) => {
          if (res.tapIndex === 0) {
            wx.openLocation({
              latitude: ev.latitude,
              longitude: ev.longitude,
              name: ev.location,
              address: ev.address || ev.location
            });
          } else {
            this._copy(ev.address || ev.location, '地址已复制');
          }
        }
      });
    } else {
      this._copy(ev.location, '示例地址已复制（上线前将补充真实地图定位）');
    }
  },

  onPhoneTap() {
    const ev = this.data.event;
    if (!ev) return;
    if (ev.hasValidPhone) {
      wx.showActionSheet({
        itemList: ['拨打客堂电话', '复制号码'],
        success: (res) => {
          if (res.tapIndex === 0) {
            wx.makePhoneCall({ phoneNumber: ev.phone });
          } else {
            this._copy(ev.phone, '客堂电话已复制');
          }
        }
      });
    } else {
      this._copy(ev.phone, '当前为示例联系信息，已复制');
    }
  },

  _copy(text, tip) {
    wx.setClipboardData({
      data: text,
      success: () => wx.showToast({ title: tip, icon: 'none' }),
      fail: () => wx.showToast({ title: '复制失败，请稍后重试', icon: 'none' })
    });
  },

  /**
   * 存入手机系统日历（PRD 3.4：起止时间与详情严格一致，仅系统确认后才报成功）
   */
  onAddCalendar() {
    const ev = this.data.event;
    if (!ev) return;

    if (typeof wx.addPhoneCalendar !== 'function' || (wx.canIUse && !wx.canIUse('addPhoneCalendar'))) {
      this.setData({
        calendarFailModal: true,
        calendarAuthDenied: false,
        calendarFailTip: '当前设备或微信版本不支持直接写入系统日历，可复制活动信息手动记录。'
      });
      return;
    }

    wx.addPhoneCalendar({
      title: ev.displayTitle,
      startTime: Math.floor(ev.startMs / 1000),
      endTime: Math.floor(ev.endMs / 1000),
      location: ev.location,
      description: `${ev.note}（${ev.source}）`,
      alarm: true,
      alarmOffset: 1800,
      success: () => {
        wx.showToast({ title: '已存入手机日历', icon: 'success' });
      },
      fail: (err) => {
        const msg = (err && err.errMsg) || '';
        if (msg.includes('cancel')) {
          wx.showToast({ title: '已取消写入日历', icon: 'none' });
          return;
        }
        const denied =
          msg.includes('auth deny') ||
          msg.includes('auth denied') ||
          msg.includes('authorize');
        this.setData({
          calendarFailModal: true,
          calendarAuthDenied: denied,
          calendarFailTip: denied
            ? '未获得系统日历写入权限，可前往授权或先复制活动信息。'
            : '写入系统日历未完成，可复制活动信息自行添加到日历。'
        });
      }
    });
  },

  onOpenCalendarSetting() {
    wx.openSetting({
      success: () => {
        this.setData({ calendarFailModal: false });
      }
    });
  },

  onCopyEventInfo() {
    const ev = this.data.event;
    if (!ev) return;
    this._copy(this._buildCopyInfo(ev), '活动信息已复制');
    this.setData({ calendarFailModal: false });
  },

  onCloseCalendarModal() {
    this.setData({ calendarFailModal: false });
  },

  onOpenPoster() {
    const ev = this.data.event;
    if (!ev) return;
    this.setData({
      posterVisible: true,
      posterPayload: { event: ev },
      posterCopyText: this._buildCopyInfo(ev)
    });
  },

  onClosePoster() {
    this.setData({ posterVisible: false });
  },

  onShareAppMessage() {
    const ev = this.data.event;
    return {
      title: ev ? `${ev.displayTitle} · 地藏古寺` : '地藏古寺法会安排',
      path: ev ? `/pages/dharma/detail?id=${ev.id}` : '/pages/dharma/calendar'
    };
  },

  noop() {}
});
