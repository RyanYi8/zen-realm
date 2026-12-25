const { getArticleById } = require('../../data/temple');
const { getBookById } = require('../../data/books');
const { getEventById } = require('../../data/dharma');
const storage = require('../../services/storage-service');
const practice = require('../../services/practice-service');
const EventBus = require('../../utils/event-bus');
const nav = require('../../utils/nav');

Page({
  data: {
    nightMode: false,
    activeTab: 'fav', // fav | hist
    favSubs: ['全部', '文章', '书籍', '法会'],
    favSub: '全部',
    items: []
  },

  onLoad() {
    this._unsub = EventBus.on('state:changed', () => this._refresh());
    this._refresh();
  },

  onShow() {
    // 刷新列表同时保留当前 activeTab / favSub 及页面滚动位置
    this._refresh();
  },

  onUnload() {
    if (this._unsub) this._unsub();
  },

  _refresh() {
    const st = storage.getState();
    const { activeTab, favSub } = this.data;
    const items = [];

    if (activeTab === 'fav') {
      if (favSub === '全部' || favSub === '文章') {
        st.favorites.articles.forEach((id) => {
          const a = getArticleById(id);
          items.push(
            a
              ? {
                  key: `fav_art_${id}`,
                  kind: 'fav',
                  bucket: 'articles',
                  id,
                  typeLabel: '文章',
                  title: a.title,
                  sub: a.category,
                  route: `/pages/article/detail?id=${id}`,
                  offline: false
                }
              : {
                  key: `fav_art_${id}`,
                  kind: 'fav',
                  bucket: 'articles',
                  id,
                  typeLabel: '文章',
                  title: '该内容已下线',
                  sub: '原文章已不可访问，可移除此收藏记录',
                  route: '',
                  offline: true
                }
          );
        });
      }

      if (favSub === '全部' || favSub === '书籍') {
        st.favorites.books.forEach((id) => {
          const b = getBookById(id);
          items.push(
            b
              ? {
                  key: `fav_book_${id}`,
                  kind: 'fav',
                  bucket: 'books',
                  id,
                  typeLabel: '书籍',
                  title: b.title,
                  sub: b.author,
                  route: `/pages/reader/index?id=${id}`,
                  offline: false
                }
              : {
                  key: `fav_book_${id}`,
                  kind: 'fav',
                  bucket: 'books',
                  id,
                  typeLabel: '书籍',
                  title: '该内容已下线',
                  sub: '原经书已不可访问，可移除此收藏记录',
                  route: '',
                  offline: true
                }
          );
        });
      }

      if (favSub === '全部' || favSub === '法会') {
        st.favorites.events.forEach((id) => {
          const ev = getEventById(id);
          items.push(
            ev
              ? {
                  key: `fav_ev_${id}`,
                  kind: 'fav',
                  bucket: 'events',
                  id,
                  typeLabel: '法会',
                  title: ev.displayTitle,
                  sub: `${ev.date} · ${ev.timeRange}`,
                  route: `/pages/dharma/detail?id=${id}`,
                  offline: false
                }
              : {
                  key: `fav_ev_${id}`,
                  kind: 'fav',
                  bucket: 'events',
                  id,
                  typeLabel: '法会',
                  title: '该内容已下线',
                  sub: '原法会场次已下线，可移除此收藏记录',
                  route: '',
                  offline: true
                }
          );
        });
      }
    } else {
      st.history.forEach((h) => {
        if (h.type === 'book') {
          const b = getBookById(h.id);
          items.push(
            b
              ? {
                  key: `hist_book_${h.id}`,
                  kind: 'hist',
                  histType: 'book',
                  id: h.id,
                  typeLabel: '书籍',
                  title: b.title,
                  sub: `${h.timeLabel} 阅读`,
                  route: `/pages/reader/index?id=${h.id}`,
                  offline: false
                }
              : {
                  key: `hist_book_${h.id}`,
                  kind: 'hist',
                  histType: 'book',
                  id: h.id,
                  typeLabel: '书籍',
                  title: '该内容已下线',
                  sub: `${h.timeLabel} 阅读 · 原经书已下线`,
                  route: '',
                  offline: true
                }
          );
        } else {
          const a = getArticleById(h.id);
          items.push(
            a
              ? {
                  key: `hist_art_${h.id}`,
                  kind: 'hist',
                  histType: 'article',
                  id: h.id,
                  typeLabel: '文章',
                  title: a.title,
                  sub: `${h.timeLabel} 阅读`,
                  route: `/pages/article/detail?id=${h.id}`,
                  offline: false
                }
              : {
                  key: `hist_art_${h.id}`,
                  kind: 'hist',
                  histType: 'article',
                  id: h.id,
                  typeLabel: '文章',
                  title: '该内容已下线',
                  sub: `${h.timeLabel} 阅读 · 原文章已下线`,
                  route: '',
                  offline: true
                }
          );
        }
      });
    }

    this.setData({
      nightMode: Boolean(st.prefs.nightMode),
      items
    });
  },

  onSwitchTab(e) {
    this.setData({ activeTab: e.currentTarget.dataset.tab });
    this._refresh();
  },

  onSwitchSub(e) {
    this.setData({ favSub: e.currentTarget.dataset.sub });
    this._refresh();
  },

  onItemTap(e) {
    const { route, offline } = e.currentTarget.dataset;
    if (offline || !route) {
      wx.showToast({ title: '该内容已下线，可点击右侧移除记录', icon: 'none' });
      return;
    }
    nav.navigateTo(route);
  },

  onRemoveTap(e) {
    const { kind, bucket, histType, id } = e.currentTarget.dataset;
    if (kind === 'fav') {
      if (!practice.removeFavorite(bucket, id).ok) return;
      wx.showToast({ title: '已取消收藏', icon: 'none' });
    } else if (kind === 'hist') {
      if (!practice.removeHistoryItem(histType, id).ok) return;
      wx.showToast({ title: '已移除记录', icon: 'none' });
    }
  }
});
