/**
 * 修行记录与个人数据业务服务
 * - 打卡去重（手动打卡 / 静坐自然结束 / 木鱼满 10 次共用同一天记录）
 * - 严格区分连续打卡天数（今日未打卡从昨日回溯）与累计打卡天数
 * - 木鱼双计数：todayDisplayCount 供页面与首页统一展示；todayActualCount 用于当日满 10 次自动打卡
 * - 收藏、点赞、阅读历史（重读置顶）、阅读进度与书签
 */

const storage = require('./storage-service');
const { formatYMD, formatMD } = require('../utils/date');

/**
 * 计算连续打卡天数（按设备本地日期）
 * PRD 3.5：今天尚未打卡时，从昨天向前计算连续天数；昨天也未打卡时显示 0
 */
function calcStreak(checkins, now = new Date()) {
  if (!Array.isArray(checkins) || checkins.length === 0) return 0;
  const set = new Set(checkins);
  const cur = new Date(now instanceof Date ? now.getTime() : now);
  cur.setHours(0, 0, 0, 0);

  if (!set.has(formatYMD(cur))) {
    cur.setDate(cur.getDate() - 1);
    if (!set.has(formatYMD(cur))) return 0;
  }

  let streak = 0;
  while (set.has(formatYMD(cur))) {
    streak += 1;
    cur.setDate(cur.getDate() - 1);
  }
  return streak;
}

function addCheckinInDraft(draft, ymd) {
  if (!draft.checkins.includes(ymd)) {
    draft.checkins.push(ymd);
    draft.checkins.sort();
    return true;
  }
  return false;
}

function checkinToday(now = new Date()) {
  const today = formatYMD(now);
  const res = storage.mutate((draft) => {
    const added = addCheckinInDraft(draft, today);
    if (!added) return false;
    return { added: true, ymd: today };
  }, now);
  return {
    ok: res.ok,
    alreadyChecked: res.ok && !res.changed,
    added: Boolean(res.ok && res.changed),
    err: res.err
  };
}

/**
 * 结算分段拆分后的静坐分钟数（支持跨日按实际所属日期入账 + 结束日自动打卡）
 */
function recordMeditationSplit(dayMinutesMap, autoCheckinYmd, now = new Date()) {
  let addedTotal = 0;
  Object.values(dayMinutesMap).forEach((m) => {
    if (m > 0) addedTotal += m;
  });
  return storage.mutate((draft) => {
    Object.entries(dayMinutesMap).forEach(([ymd, mins]) => {
      if (mins > 0) {
        draft.meditation.byDate[ymd] = (draft.meditation.byDate[ymd] || 0) + mins;
      }
    });
    draft.meditation.totalMin += addedTotal;
    let checkedInNow = false;
    if (autoCheckinYmd) {
      checkedInNow = addCheckinInDraft(draft, autoCheckinYmd);
    }
    return { addedTotal, checkedInNow, autoCheckinYmd };
  }, now, '静坐记录未保存，请在「静坐计时」重试');
}

/**
 * 敲击木鱼（手动与自动敲击共用）：
 * - todayDisplayCount / todayActualCount / total 同时 +1
 * - 当日实际敲击达到 10 次（todayActualCount >= 10）且今日尚未打卡时自动完成今日打卡
 */
function tapMuyu(now = new Date()) {
  const today = formatYMD(now);
  const res = storage.mutate((draft) => {
    if (draft.muyu.todayDate !== today) {
      draft.muyu.todayDate = today;
      draft.muyu.todayDisplayCount = 0;
      draft.muyu.todayActualCount = 0;
    }
    draft.muyu.todayDisplayCount += 1;
    draft.muyu.todayActualCount += 1;
    draft.muyu.total += 1;

    let autoCheckedIn = false;
    if (draft.muyu.todayActualCount >= 10) {
      autoCheckedIn = addCheckinInDraft(draft, today);
    }
    return {
      todayCount: draft.muyu.todayDisplayCount,
      todayActualCount: draft.muyu.todayActualCount,
      total: draft.muyu.total,
      autoCheckedIn
    };
  }, now);

  return {
    ok: res.ok,
    ...(res.meta || {
      todayCount: res.state.muyu.todayDisplayCount,
      todayActualCount: res.state.muyu.todayActualCount,
      total: res.state.muyu.total,
      autoCheckedIn: false
    })
  };
}

/**
 * 重新计数：仅清除当日敲击显示（木鱼页与首页同步归零），保留累计次数、当日实际计数与已完成打卡
 */
function resetMuyuTodayDisplay(now = new Date()) {
  return storage.mutate((draft) => {
    draft.muyu.todayDisplayCount = 0;
    return true;
  }, now);
}

function toggleFavorite(bucket, id, now = new Date()) {
  const res = storage.mutate((draft) => {
    const arr = draft.favorites[bucket];
    if (!Array.isArray(arr)) return false;
    const idx = arr.indexOf(id);
    if (idx >= 0) {
      arr.splice(idx, 1);
      return { isFav: false };
    }
    arr.unshift(id);
    return { isFav: true };
  }, now);
  return { ok: res.ok, isFav: Boolean(res.meta && res.meta.isFav) };
}

function removeFavorite(bucket, id, now = new Date()) {
  return storage.mutate((draft) => {
    const arr = draft.favorites[bucket];
    if (!Array.isArray(arr)) return false;
    const idx = arr.indexOf(id);
    if (idx < 0) return false;
    arr.splice(idx, 1);
    return true;
  }, now);
}

function toggleArticleLike(articleId, now = new Date()) {
  const res = storage.mutate((draft) => {
    const arr = draft.likes.articles;
    const idx = arr.indexOf(articleId);
    if (idx >= 0) {
      arr.splice(idx, 1);
      return { isLiked: false };
    }
    arr.unshift(articleId);
    return { isLiked: true };
  }, now);
  return { ok: res.ok, isLiked: Boolean(res.meta && res.meta.isLiked) };
}

/**
 * 记录阅读历史：重复打开时更新时间并置顶
 */
function recordHistory(type, id, now = new Date()) {
  const ts = now instanceof Date ? now.getTime() : Number(now);
  const timeLabel = formatMD(new Date(ts));
  return storage.mutate((draft) => {
    draft.history = draft.history.filter((h) => !(h.type === type && h.id === id));
    draft.history.unshift({ type, id, updatedAt: ts, timeLabel });
    if (draft.history.length > 50) {
      draft.history = draft.history.slice(0, 50);
    }
    return true;
  }, now);
}

function removeHistoryItem(type, id, now = new Date()) {
  return storage.mutate((draft) => {
    const before = draft.history.length;
    draft.history = draft.history.filter((h) => !(h.type === type && h.id === id));
    return draft.history.length !== before;
  }, now);
}

function saveReadingProgress(bookId, chapterIndex, paragraphIndex, pct, now = new Date()) {
  const ts = now instanceof Date ? now.getTime() : Number(now);
  return storage.mutate((draft) => {
    draft.lastReadBookId = bookId;
    draft.readingProgress[bookId] = {
      chapterIndex,
      paragraphIndex,
      pct: Math.max(0, Math.min(100, Math.round(pct))),
      updatedAt: ts
    };
    return true;
  }, now);
}

function addBookmark(bookId, { chapterIndex, chapterTitle, paragraphIndex, snippet, pct }, now = new Date()) {
  const ts = now instanceof Date ? now.getTime() : Number(now);
  const bm = {
    id: `bm_${ts}_${Math.floor(Math.random() * 1000)}`,
    chapterIndex,
    chapterTitle,
    paragraphIndex,
    snippet: (snippet || '').slice(0, 28),
    pct: Math.max(0, Math.min(100, Math.round(pct))),
    createdAt: ts,
    timeLabel: formatMD(new Date(ts))
  };
  const res = storage.mutate((draft) => {
    if (!Array.isArray(draft.bookmarks[bookId])) {
      draft.bookmarks[bookId] = [];
    }
    draft.bookmarks[bookId].unshift(bm);
    return bm;
  }, now);
  return { ok: res.ok, bookmark: bm };
}

function deleteBookmark(bookId, bookmarkId, now = new Date()) {
  return storage.mutate((draft) => {
    if (!Array.isArray(draft.bookmarks[bookId])) return false;
    draft.bookmarks[bookId] = draft.bookmarks[bookId].filter((b) => b.id !== bookmarkId);
    return true;
  }, now);
}

function updateProfile(patch, now = new Date()) {
  return storage.mutate((draft) => {
    if (typeof patch.nickname === 'string') {
      const cleaned = patch.nickname.trim().slice(0, 12);
      if (!cleaned) return false;
      draft.profile.nickname = cleaned;
    }
    if (typeof patch.avatarId === 'string') {
      draft.profile.avatarId = patch.avatarId;
    }
    return true;
  }, now);
}

function updatePrefs(patch, now = new Date()) {
  return storage.mutate((draft) => {
    Object.assign(draft.prefs, patch);
    return true;
  }, now);
}

/**
 * 汇总首页「今日修行」与「我的」共享统计口径
 */
function getPracticeSummary(now = new Date()) {
  const st = storage.getState(now);
  const today = formatYMD(now);
  const checkedToday = st.checkins.includes(today);
  const streak = calcStreak(st.checkins, now);
  const totalCheckinDays = new Set(st.checkins).size;
  const todayMeditationMin = st.meditation.byDate[today] || 0;
  const favTotal =
    st.favorites.articles.length +
    st.favorites.books.length +
    st.favorites.events.length;

  return {
    today,
    checkedToday,
    streak,
    totalCheckinDays,
    todayMeditationMin,
    totalMeditationMin: st.meditation.totalMin,
    todayMuyuCount: st.muyu.todayDisplayCount,
    todayMuyuActualCount: st.muyu.todayActualCount,
    totalMuyu: st.muyu.total,
    favTotal,
    lastReadBookId: st.lastReadBookId,
    profile: st.profile,
    prefs: st.prefs
  };
}

module.exports = {
  calcStreak,
  checkinToday,
  recordMeditationSplit,
  tapMuyu,
  resetMuyuTodayDisplay,
  toggleFavorite,
  removeFavorite,
  toggleArticleLike,
  recordHistory,
  removeHistoryItem,
  saveReadingProgress,
  addBookmark,
  deleteBookmark,
  updateProfile,
  updatePrefs,
  getPracticeSummary
};
