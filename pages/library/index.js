const { BOOKS, getBookById } = require('../../data/books');
const storage = require('../../services/storage-service');
const EventBus = require('../../utils/event-bus');
const nav = require('../../utils/nav');

Page({
  data: {
    statusBarHeight: 20,
    nightMode: false,
    categories: ['全部', '经典名篇', '入门', '随笔', '收藏'],
    activeCat: '全部',
    query: '',
    lastBook: null,
    books: []
  },

  onLoad() {
    const app = getApp();
    const layout = (app && app.globalData && app.globalData.layout) || {};
    this.setData({ statusBarHeight: layout.statusBarHeight || 20 });
    this._unsub = EventBus.on('state:changed', () => this._refreshList());
    this._refreshList();
  },

  onShow() {
    // 刷新进度与收藏，保留当前筛选和搜索关键词以及滚动位置
    this._refreshList();
  },

  onUnload() {
    if (this._unsub) this._unsub();
  },

  _refreshList() {
    const st = storage.getState();
    const lastBookObj = st.lastReadBookId ? getBookById(st.lastReadBookId) : null;
    const lastBook = lastBookObj
      ? {
          id: lastBookObj.id,
          title: lastBookObj.title,
          pct: (st.readingProgress[lastBookObj.id] && st.readingProgress[lastBookObj.id].pct) || 0
        }
      : null;

    const books = this._computeFilteredBooks(st, this.data.activeCat, this.data.query);
    this.setData({
      nightMode: Boolean(st.prefs && st.prefs.nightMode),
      lastBook,
      books
    });
  },

  _computeFilteredBooks(st, cat, queryStr) {
    const q = (queryStr || '').trim().toLowerCase();
    return BOOKS.filter((b) => {
      const matchCat =
        cat === '全部' ||
        (cat === '收藏' ? st.favorites.books.includes(b.id) : b.cat === cat);
      const matchQ =
        !q ||
        b.title.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        b.cat.toLowerCase().includes(q);
      return matchCat && matchQ;
    }).map((b) => {
      const prog = st.readingProgress[b.id] || { pct: 0 };
      return {
        id: b.id,
        title: b.title,
        spine: b.spine,
        author: b.author,
        cat: b.cat,
        scope: b.scope,
        chapterCount: b.chapters.length,
        pct: prog.pct || 0
      };
    });
  },

  /**
   * 仅更新结果列表，不改动 input 绑定值以保留输入法合成态和焦点
   */
  onSearchInput(e) {
    const val = e.detail.value || '';
    this._rawQuery = val;
    const st = storage.getState();
    const books = this._computeFilteredBooks(st, this.data.activeCat, val);
    this.setData({ books });
  },

  onClearSearch() {
    this._rawQuery = '';
    const st = storage.getState();
    const books = this._computeFilteredBooks(st, this.data.activeCat, '');
    this.setData({ query: '', books });
  },

  onCategoryTap(e) {
    const cat = e.currentTarget.dataset.cat;
    const q = this._rawQuery !== undefined ? this._rawQuery : this.data.query;
    const st = storage.getState();
    const books = this._computeFilteredBooks(st, cat, q);
    this.setData({ activeCat: cat, books });
  },

  onOpenBook(e) {
    const id = e.currentTarget.dataset.id;
    nav.navigateTo(`/pages/reader/index?id=${id}`);
  }
});
