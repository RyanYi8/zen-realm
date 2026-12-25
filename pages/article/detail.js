const { TEMPLE_INFO, ARTICLES, getArticleById } = require('../../data/temple');
const storage = require('../../services/storage-service');
const practice = require('../../services/practice-service');
const EventBus = require('../../utils/event-bus');

Page({
  data: {
    nightMode: false,
    templeName: TEMPLE_INFO.name,
    article: null,
    fontSize: 16,
    isLiked: false,
    isFav: false
  },

  onLoad(options) {
    const id = (options && options.id) || ARTICLES[0].id;
    this._articleId = id;
    const article = getArticleById(id);
    if (article) {
      // 打开详情后记录/置顶阅读历史
      practice.recordHistory('article', article.id);
    }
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
    const article = getArticleById(this._articleId);
    this.setData({
      nightMode: Boolean(st.prefs.nightMode),
      article,
      fontSize: st.prefs.articleFontSize || 16,
      isLiked: article ? st.likes.articles.includes(article.id) : false,
      isFav: article ? st.favorites.articles.includes(article.id) : false
    });
  },

  onAdjustFont(e) {
    const delta = Number(e.currentTarget.dataset.delta);
    const next = Math.min(22, Math.max(14, (this.data.fontSize || 16) + delta));
    if (next === this.data.fontSize) {
      wx.showToast({ title: delta > 0 ? '已是最大字号' : '已是最小字号', icon: 'none' });
      return;
    }
    practice.updatePrefs({ articleFontSize: next });
  },

  onToggleLike() {
    if (!this.data.article) return;
    const res = practice.toggleArticleLike(this.data.article.id);
    if (res.ok) {
      wx.showToast({ title: res.isLiked ? '已点赞' : '已取消点赞', icon: 'none' });
    }
  },

  onToggleFav() {
    if (!this.data.article) return;
    const res = practice.toggleFavorite('articles', this.data.article.id);
    if (res.ok) {
      wx.showToast({ title: res.isFav ? '已加入收藏' : '已取消收藏', icon: 'none' });
    }
  },

  onShareAppMessage() {
    const a = this.data.article;
    return {
      title: a ? `${a.title} - ${TEMPLE_INFO.name}` : TEMPLE_INFO.name,
      path: a ? `/pages/article/detail?id=${a.id}` : '/pages/home/index'
    };
  }
});
