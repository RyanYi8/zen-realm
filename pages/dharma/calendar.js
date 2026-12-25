const { DHARMA_EVENTS, RECURRING_RULES, getEventStatus, getEventsBetween } = require('../../data/dharma');
const {
  pad2,
  isValidYMD,
  formatTempleYMD,
  getTempleDateParts,
  getTempleDayBounds,
  getTempleMonthBounds
} = require('../../utils/date');
const { solarToLunar } = require('../../utils/lunar');
const storage = require('../../services/storage-service');
const nav = require('../../utils/nav');

Page({
  data: {
    nightMode: false,
    year: 2026,
    month: 12, // 1-12
    selectedDate: '',
    activeTab: 'recent', // recent | regular
    weekdays: ['日', '一', '二', '三', '四', '五', '六'],
    cells: [],
    filteredEvents: [],
    recurringRules: RECURRING_RULES
  },

  onLoad(options) {
    const nowMs = Date.now();
    const todayParts = getTempleDateParts(nowMs);
    let year = todayParts.year;
    let month = todayParts.month;
    let selectedDate = '';

    // 从首页预告进入时，自动定位该场次所在月和日期
    if (options && options.date && isValidYMD(options.date)) {
      const parts = options.date.split('-').map(Number);
      year = parts[0];
      month = parts[1];
      selectedDate = options.date;
    }

    this.setData({ year, month, selectedDate, activeTab: 'recent' });
    this._renderCalendar();
  },

  onShow() {
    this.setData({ nightMode: Boolean(storage.getState().prefs.nightMode) });
    // 回到页面时刷新状态标签（如法会刚跨过起止时间），保留当前筛选月份与日期
    this._renderCalendar();
  },

  _renderCalendar() {
    const nowMs = Date.now();
    const todayYMD = formatTempleYMD(nowMs);
    const { year, month, selectedDate } = this.data;
    const monthIndex = month - 1;
    const firstWeekday = new Date(year, monthIndex, 1).getDay();
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

    const cells = [];
    for (let i = 0; i < firstWeekday; i++) {
      cells.push({ empty: true, key: `e_${i}` });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const ymd = `${year}-${pad2(month)}-${pad2(d)}`;
      const bounds = getTempleDayBounds(ymd);
      const dayEvents = getEventsBetween(bounds.startMs, bounds.endMs, DHARMA_EVENTS);
      const lunar = solarToLunar(year, month, d);
      cells.push({
        empty: false,
        key: ymd,
        ymd,
        day: d,
        lunarLabel: lunar.shortLabel,
        isTerm: Boolean(lunar.term),
        hasEvent: dayEvents.length > 0,
        isToday: ymd === todayYMD,
        isSelected: selectedDate === ymd
      });
    }

    let rawList = [];
    if (selectedDate) {
      const bounds = getTempleDayBounds(selectedDate);
      rawList = bounds ? getEventsBetween(bounds.startMs, bounds.endMs, DHARMA_EVENTS) : [];
    } else {
      const bounds = getTempleMonthBounds(year, monthIndex);
      rawList = getEventsBetween(bounds.startMs, bounds.endMs, DHARMA_EVENTS);
    }

    const filteredEvents = rawList.map((ev) => ({
      ...ev,
      status: getEventStatus(ev, nowMs)
    }));

    this.setData({ cells, filteredEvents });
  },

  onPrevMonth() {
    let { year, month } = this.data;
    month -= 1;
    if (month < 1) {
      month = 12;
      year -= 1;
    }
    // 切换月份时清除日期筛选，仅显示目标月场次（PRD 3.4）
    this.setData({ year, month, selectedDate: '' });
    this._renderCalendar();
  },

  onNextMonth() {
    let { year, month } = this.data;
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
    this.setData({ year, month, selectedDate: '' });
    this._renderCalendar();
  },

  onSelectDate(e) {
    const ymd = e.currentTarget.dataset.ymd;
    if (!ymd) return;
    const next = this.data.selectedDate === ymd ? '' : ymd;
    this.setData({ selectedDate: next, activeTab: 'recent' });
    this._renderCalendar();
  },

  onClearDateFilter() {
    this.setData({ selectedDate: '' });
    this._renderCalendar();
  },

  onSwitchTab(e) {
    const tab = e.currentTarget.dataset.tab;
    this.setData({ activeTab: tab });
  },

  onOpenEvent(e) {
    const id = e.currentTarget.dataset.id;
    nav.navigateTo(`/pages/dharma/detail?id=${id}`);
  }
});
