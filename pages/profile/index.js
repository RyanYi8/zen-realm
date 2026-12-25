const { TEMPLE_INFO, AVATARS, getAvatarById } = require('../../data/temple');
const practice = require('../../services/practice-service');
const EventBus = require('../../utils/event-bus');
const nav = require('../../utils/nav');

Page({
  data: {
    statusBarHeight: 20,
    nightMode: false,
    templeName: TEMPLE_INFO.name,
    avatars: AVATARS,

    nickname: '静心行者',
    avatarId: 'lotus',
    avatarSrc: '/assets/images/avatar-lotus.png',
    checkedToday: false,
    streak: 0,
    totalCheckinDays: 0,
    totalMeditationMin: 0,
    totalMuyu: 0,
    favTotal: 0,

    menus: [
      { route: '/pages/tools/meditation', label: '静坐计时', sub: '' },
      { route: '/pages/tools/muyu', label: '电子木鱼', sub: '' },
      { route: '/pages/dharma/calendar', label: '法会日历', sub: '' },
      { route: '/pages/profile/records', label: '收藏与记录', sub: '文章 / 经书 / 法会' },
      { route: '/pages/profile/settings', label: '备份与设置', sub: '导出 / 安全恢复' }
    ],

    showNicknameModal: false,
    nicknameDraft: '',
    showAvatarModal: false
  },

  onLoad() {
    const app = getApp();
    const layout = (app && app.globalData && app.globalData.layout) || {};
    this.setData({ statusBarHeight: layout.statusBarHeight || 20 });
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
    const s = practice.getPracticeSummary();
    const av = getAvatarById(s.profile.avatarId);
    this.setData({
      nightMode: Boolean(s.prefs && s.prefs.nightMode),
      nickname: s.profile.nickname,
      avatarId: av.id,
      avatarSrc: av.src,
      checkedToday: s.checkedToday,
      streak: s.streak,
      totalCheckinDays: s.totalCheckinDays,
      totalMeditationMin: s.totalMeditationMin,
      totalMuyu: s.totalMuyu,
      favTotal: s.favTotal
    });
  },

  onCheckinTap() {
    const res = practice.checkinToday();
    if (!res.ok) return;
    wx.showToast({
      title: res.alreadyChecked ? '今日已打卡，随喜功德' : '今日打卡成功',
      icon: 'none'
    });
  },

  onMenuTap(e) {
    const route = e.currentTarget.dataset.route;
    if (route) nav.navigateTo(route);
  },

  onOpenNickname() {
    this.setData({
      showNicknameModal: true,
      nicknameDraft: this.data.nickname
    });
  },

  onNicknameInput(e) {
    this.setData({ nicknameDraft: e.detail.value });
  },

  onSaveNickname() {
    const val = (this.data.nicknameDraft || '').trim();
    if (!val) {
      wx.showToast({ title: '昵称不能为空', icon: 'none' });
      return;
    }
    const res = practice.updateProfile({ nickname: val });
    if (!res.ok) return;
    this.setData({ showNicknameModal: false });
    wx.showToast({ title: '昵称已更新', icon: 'none' });
  },

  onOpenAvatar() {
    this.setData({ showAvatarModal: true });
  },

  onSelectAvatar(e) {
    const id = e.currentTarget.dataset.id;
    const res = practice.updateProfile({ avatarId: id });
    if (res.ok) {
      this.setData({ showAvatarModal: false });
      wx.showToast({ title: '头像已更换', icon: 'none' });
    }
  },

  onCloseModals() {
    this.setData({ showNicknameModal: false, showAvatarModal: false });
  },

  noop() {}
});
