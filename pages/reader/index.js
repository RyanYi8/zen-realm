const { BOOKS, getBookById, calcBookProgressPct } = require('../../data/books');
const storage = require('../../services/storage-service');
const practice = require('../../services/practice-service');
const EventBus = require('../../utils/event-bus');

const FONT_SIZES_RPX = [30, 34, 38, 44];
const FONT_LABELS = ['小', '标准', '大', '特大'];
const THEME_OPTIONS = [
  { id: 'paper', name: '暖纸白' },
  { id: 'gray', name: '浅灰' },
  { id: 'dark', name: '夜间深色' }
];

Page({
  data: {
    navTotalHeight: 64,
    book: null,
    chapterIndex: 0,
    paragraphIndex: 0,
    chapter: null,
    pct: 0,
    scrollIntoId: '',

    showToolbar: true,
    showAnnotation: false,
    isFav: false,

    fontLevel: 1,
    fontSizeRpx: 34,
    fontLabel: '标准',
    fontLabels: FONT_LABELS,

    theme: 'paper',
    themeOptions: THEME_OPTIONS,

    activeModal: '', // '' | 'font' | 'theme' | 'toc' | 'bookmarks'
    bookmarks: []
  },

  onLoad(options) {
    const app = getApp();
    const layout = (app && app.globalData && app.globalData.layout) || {};
    const bookId = (options && options.id) || BOOKS[0].id;
    this._bookId = bookId;
    const book = getBookById(bookId);

    if (!book) {
      this.setData({ navTotalHeight: layout.totalNavHeight || 64, book: null });
      return;
    }

    const st = storage.getState();
    const saved = st.readingProgress[book.id] || { chapterIndex: 0, paragraphIndex: 0, pct: 0 };
    const chapterIndex = Math.min(saved.chapterIndex || 0, book.chapters.length - 1);
    const ch = book.chapters[chapterIndex];
    const paragraphIndex = Math.min(saved.paragraphIndex || 0, Math.max(0, ch.paragraphs.length - 1));
    const pct = saved.pct || calcBookProgressPct(book, chapterIndex, paragraphIndex);

    // 记录/置顶阅读历史并保存续读位置
    practice.recordHistory('book', book.id);
    practice.saveReadingProgress(book.id, chapterIndex, paragraphIndex, pct);

    this.setData(
      {
        navTotalHeight: layout.totalNavHeight || 64,
        book,
        chapterIndex,
        paragraphIndex,
        chapter: ch,
        pct
      },
      () => {
        this._restoreParagraphAnchor(paragraphIndex);
      }
    );

    this._unsub = EventBus.on('state:changed', () => this._syncPrefsAndMeta());
    this._syncPrefsAndMeta();
  },

  onShow() {
    this._syncPrefsAndMeta();
  },

  onUnload() {
    if (this._scrollTimer) clearTimeout(this._scrollTimer);
    if (this._unsub) this._unsub();
    this._persistCurrentPosition();
  },

  _syncPrefsAndMeta() {
    const st = storage.getState();
    const fontLevel = typeof st.prefs.readerFontLevel === 'number' ? st.prefs.readerFontLevel : 1;
    const theme = st.prefs.readerTheme || 'paper';
    const isFav = this.data.book ? st.favorites.books.includes(this.data.book.id) : false;
    const bookmarks = this.data.book ? st.bookmarks[this.data.book.id] || [] : [];

    this._applyStatusBarColor(theme);
    this.setData({
      fontLevel,
      fontSizeRpx: FONT_SIZES_RPX[fontLevel] || 34,
      fontLabel: FONT_LABELS[fontLevel] || '标准',
      theme,
      isFav,
      bookmarks
    });
  },

  _applyStatusBarColor(theme) {
    if (typeof wx.setNavigationBarColor === 'function') {
      wx.setNavigationBarColor({
        frontColor: theme === 'dark' ? '#ffffff' : '#000000',
        backgroundColor: theme === 'dark' ? '#1F2220' : (theme === 'gray' ? '#E9ECEA' : '#F5F2EB')
      });
    }
  },

  /**
   * 强制锚定到目标段落：先清空 scrollIntoId 再在下一帧写入，确保字号/主题变更后稳定复位到同一段
   */
  _restoreParagraphAnchor(paraIdx) {
    this.setData({ scrollIntoId: '' }, () => {
      setTimeout(() => {
        this.setData({ scrollIntoId: `para-${paraIdx}` });
      }, 30);
    });
  },

  _persistCurrentPosition() {
    const { book, chapterIndex, paragraphIndex } = this.data;
    if (!book) return;
    const pct = calcBookProgressPct(book, chapterIndex, paragraphIndex);
    practice.saveReadingProgress(book.id, chapterIndex, paragraphIndex, pct);
  },

  /**
   * 滚动防抖探测视口顶部可见段落，实现自动段落级位置保存
   */
  onReaderScroll() {
    if (this.data.showAnnotation) return;
    if (this._scrollTimer) clearTimeout(this._scrollTimer);
    this._scrollTimer = setTimeout(() => {
      this._detectTopVisibleParagraph();
    }, 180);
  },

  _detectTopVisibleParagraph() {
    const { book, chapterIndex, navTotalHeight } = this.data;
    if (!book) return;
    const query = wx.createSelectorQuery();
    query.selectAll('.para-item').boundingClientRect((rects) => {
      if (!Array.isArray(rects) || !rects.length) return;
      const threshold = navTotalHeight + 24;
      let visibleIdx = 0;
      for (let i = 0; i < rects.length; i++) {
        if (rects[i].bottom >= threshold) {
          visibleIdx = i;
          break;
        }
        visibleIdx = i;
      }
      const pct = calcBookProgressPct(book, chapterIndex, visibleIdx);
      if (visibleIdx !== this.data.paragraphIndex || pct !== this.data.pct) {
        this.setData({ paragraphIndex: visibleIdx, pct });
        practice.saveReadingProgress(book.id, chapterIndex, visibleIdx, pct);
      }
    }).exec();
  },

  onToggleToolbar() {
    this.setData({ showToolbar: !this.data.showToolbar });
  },

  onToggleAnnotation() {
    const next = !this.data.showAnnotation;
    this.setData({ showAnnotation: next }, () => {
      if (!next) {
        this._restoreParagraphAnchor(this.data.paragraphIndex);
      }
    });
  },

  onProgressSliderChange(e) {
    const { book, chapterIndex } = this.data;
    if (!book) return;
    const ch = book.chapters[chapterIndex];
    const val = Number(e.detail.value);
    const paraIdx = Math.min(
      ch.paragraphs.length - 1,
      Math.max(0, Math.round((val / 100) * (ch.paragraphs.length - 1)))
    );
    const pct = calcBookProgressPct(book, chapterIndex, paraIdx);
    this.setData({ paragraphIndex: paraIdx, pct, showAnnotation: false }, () => {
      this._restoreParagraphAnchor(paraIdx);
    });
    practice.saveReadingProgress(book.id, chapterIndex, paraIdx, pct);
  },

  onOpenModal(e) {
    const name = e.currentTarget.dataset.modal;
    this.setData({ activeModal: name });
  },

  onCloseModal() {
    this.setData({ activeModal: '' });
  },

  onSelectFont(e) {
    const level = Number(e.currentTarget.dataset.level);
    const keepPara = this.data.paragraphIndex;
    if (!practice.updatePrefs({ readerFontLevel: level }).ok) return;
    this.setData(
      {
        fontLevel: level,
        fontSizeRpx: FONT_SIZES_RPX[level],
        fontLabel: FONT_LABELS[level],
        activeModal: ''
      },
      () => {
        // 调整字号后保持当前段落位置（PRD 3.3）
        this._restoreParagraphAnchor(keepPara);
      }
    );
  },

  onSelectTheme(e) {
    const theme = e.currentTarget.dataset.theme;
    const keepPara = this.data.paragraphIndex;
    if (!practice.updatePrefs({ readerTheme: theme }).ok) return;
    this._applyStatusBarColor(theme);
    this.setData({ theme, activeModal: '' }, () => {
      // 调整背景后保持当前段落位置（PRD 3.3）
      this._restoreParagraphAnchor(keepPara);
    });
  },

  onSelectChapter(e) {
    const idx = Number(e.currentTarget.dataset.idx);
    const book = this.data.book;
    if (!book || !book.chapters[idx]) return;
    const ch = book.chapters[idx];
    const pct = calcBookProgressPct(book, idx, 0);
    this.setData(
      {
        chapterIndex: idx,
        paragraphIndex: 0,
        chapter: ch,
        pct,
        showAnnotation: false,
        activeModal: ''
      },
      () => {
        this._restoreParagraphAnchor(0);
      }
    );
    practice.saveReadingProgress(book.id, idx, 0, pct);
  },

  onAddBookmark() {
    const { book, chapterIndex, chapter, paragraphIndex, pct } = this.data;
    if (!book || !chapter) return;
    const snippet = chapter.paragraphs[paragraphIndex] || chapter.title;
    const res = practice.addBookmark(book.id, {
      chapterIndex,
      chapterTitle: chapter.title,
      paragraphIndex,
      snippet,
      pct
    });
    if (res.ok) {
      wx.showToast({ title: '已添加书签', icon: 'none' });
    }
  },

  onJumpBookmark(e) {
    const bmId = e.currentTarget.dataset.id;
    const bm = (this.data.bookmarks || []).find((x) => x.id === bmId);
    const book = this.data.book;
    if (!bm || !book) return;
    const ci = Math.min(bm.chapterIndex, book.chapters.length - 1);
    const ch = book.chapters[ci];
    const pi = Math.min(bm.paragraphIndex, Math.max(0, ch.paragraphs.length - 1));
    const pct = calcBookProgressPct(book, ci, pi);
    this.setData(
      {
        chapterIndex: ci,
        paragraphIndex: pi,
        chapter: ch,
        pct,
        showAnnotation: false,
        activeModal: ''
      },
      () => {
        this._restoreParagraphAnchor(pi);
      }
    );
    practice.saveReadingProgress(book.id, ci, pi, pct);
  },

  onDeleteBookmark(e) {
    const bmId = e.currentTarget.dataset.id;
    if (!this.data.book) return;
    if (!practice.deleteBookmark(this.data.book.id, bmId).ok) return;
    wx.showToast({ title: '书签已删除', icon: 'none' });
  },

  onToggleFav() {
    if (!this.data.book) return;
    const res = practice.toggleFavorite('books', this.data.book.id);
    if (res.ok) {
      wx.showToast({ title: res.isFav ? '已加入收藏' : '已取消收藏', icon: 'none' });
    }
  },

  noop() {}
});
