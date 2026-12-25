const { TEMPLE_INFO, DAILY_QUOTES, ARTICLES } = require('../../data/temple');
const { getBookById } = require('../../data/books');
const { getNextUpcomingEvent } = require('../../data/dharma');
const { formatDotDate, dayOfYear } = require('../../utils/date');
const { getLunarParts } = require('../../utils/lunar');
const practice = require('../../services/practice-service');
const EventBus = require('../../utils/event-bus');
const nav = require('../../utils/nav');

Page({
  data: {
    statusBarHeight: 20,
    temple: TEMPLE_INFO,
    nightMode: false,

    // 每日一禅
    dateLabel: '',
    lunarLabel: '',
    quote: DAILY_QUOTES[0],

    // 今日修行
    checkedToday: false,
    todayMeditationMin: 0,
    todayMuyuCount: 0,
    streak: 0,
    lastBookId: '',
    lastBookSpine: '',

    // 近期法会预告
    upcomingEvent: null,

    // 精选文章（保留筛选状态）
    artCategories: ['全部', '新闻动态', '公告通知'],
    artFilter: '全部',
    filteredArticles: ARTICLES,

    // 海报弹窗
    posterVisible: false,
    posterPayload: {},
    posterCopyText: ''
  },

  onLoad() {
    const app = getApp();
    const layout = (app && app.globalData && app.globalData.layout) || {};
    this.setData({ statusBarHeight: layout.statusBarHeight || 20 });
    this._unsub = EventBus.on('state:changed', () => this._refreshDynamic());
    this._refreshDynamic();
  },

  onShow() {
    // 仅刷新动态数据，绝不重置 artFilter 和页面滚动位置
    this._refreshDynamic();
  },

  onUnload() {
    if (this._unsub) this._unsub();
  },

  _refreshDynamic() {
    const now = new Date();
    const lunar = getLunarParts(now);
    const quote = DAILY_QUOTES[dayOfYear(now) % DAILY_QUOTES.length];
    const summary = practice.getPracticeSummary(now);
    const lastBook = summary.lastReadBookId ? getBookById(summary.lastReadBookId) : null;
    const upcomingEvent = getNextUpcomingEvent(now.getTime());

    this.setData({
      nightMode: Boolean(summary.prefs && summary.prefs.nightMode),
      dateLabel: formatDotDate(now),
      lunarLabel: lunar.full,
      quote,
      checkedToday: summary.checkedToday,
      todayMeditationMin: summary.todayMeditationMin,
      todayMuyuCount: summary.todayMuyuCount,
      streak: summary.streak,
      lastBookId: lastBook ? lastBook.id : '',
      lastBookSpine: lastBook ? lastBook.spine : '',
      upcomingEvent
    });
  },

  onCopyQuote() {
    const q = this.data.quote;
    wx.setClipboardData({
      data: `${q.text} —— ${q.author}`,
      success: () => wx.showToast({ title: '每日禅语已复制', icon: 'none' }),
      fail: () => wx.showToast({ title: '复制失败，请稍后重试', icon: 'none' })
    });
  },

  onOpenZenPoster() {
    const q = this.data.quote;
    this.setData({
      posterVisible: true,
      posterPayload: {
        quote: q,
        dateLabel: this.data.dateLabel,
        lunarLabel: this.data.lunarLabel
      },
      posterCopyText: `${q.text} —— ${q.author}`
    });
  },

  onClosePoster() {
    this.setData({ posterVisible: false });
  },

  onCheckinTap() {
    const res = practice.checkinToday();
    if (!res.ok) return;
    if (res.alreadyChecked) {
      wx.showToast({ title: '今日已打卡，随喜功德', icon: 'none' });
    } else {
      wx.showToast({ title: '今日打卡成功', icon: 'none' });
    }
  },

  onContinueReadTap() {
    if (this.data.lastBookId) {
      nav.navigateTo(`/pages/reader/index?id=${this.data.lastBookId}`);
    } else {
      nav.switchTab('/pages/library/index');
    }
  },

  onNoticeBarTap() {
    const ev = this.data.upcomingEvent;
    if (!ev) return;
    nav.navigateTo(`/pages/dharma/calendar?date=${ev.date}`);
  },

  onQuickTap(e) {
    const target = e.currentTarget.dataset.target;
    if (target === 'calendar') nav.navigateTo('/pages/dharma/calendar');
    else if (target === 'meditation') nav.navigateTo('/pages/tools/meditation');
    else if (target === 'muyu') nav.navigateTo('/pages/tools/muyu');
    else if (target === 'audio') nav.switchTab('/pages/audio/index');
  },

  onFilterArticle(e) {
    const cat = e.currentTarget.dataset.cat;
    const filteredArticles =
      cat === '全部' ? ARTICLES : ARTICLES.filter((a) => a.category === cat);
    this.setData({ artFilter: cat, filteredArticles });
  },

  onArticleTap(e) {
    const id = e.currentTarget.dataset.id;
    nav.navigateTo(`/pages/article/detail?id=${id}`);
  }
});
