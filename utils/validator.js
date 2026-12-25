/**
 * 本地数据结构 Schema v2 定义与备份严格校验器
 */

const { formatYMD, isValidYMD, formatDisplayDateTime } = require('./date');

const SCHEMA_VERSION = 2;
const VALID_AVATARS = new Set(['lotus', 'moon', 'tea']);
const VALID_THEMES = new Set(['paper', 'gray', 'dark']);

function createEmptyState(now = new Date()) {
  const today = formatYMD(now);
  return {
    schemaVersion: SCHEMA_VERSION,
    profile: {
      nickname: '静心行者',
      avatarId: 'lotus'
    },
    checkins: [],
    meditation: {
      totalMin: 0,
      byDate: {}
    },
    muyu: {
      total: 0,
      todayDate: today,
      todayDisplayCount: 0,
      todayActualCount: 0
    },
    favorites: {
      articles: [],
      books: [],
      events: []
    },
    likes: {
      articles: []
    },
    history: [],
    readingProgress: {},
    bookmarks: {},
    lastReadBookId: '',
    prefs: {
      articleFontSize: 16,
      readerFontLevel: 1,
      readerTheme: 'paper',
      muyuSound: true,
      muyuVibrate: true,
      muyuText: '功德 +1',
      keepAwake: true,
      nightMode: false,
      lockTip: true
    }
  };
}

function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function isNonNegInt(v) {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0;
}

function isStringArray(arr) {
  return Array.isArray(arr) && arr.every((x) => typeof x === 'string' && x.length > 0);
}

/**
 * 严格校验备份字符串，不修改任何当前状态
 */
function validateBackupPayload(rawStr) {
  if (typeof rawStr !== 'string' || !rawStr.trim()) {
    return { ok: false, err: '请输入备份码' };
  }

  let parsed;
  try {
    parsed = JSON.parse(rawStr.trim());
  } catch (e) {
    return { ok: false, err: '备份码 JSON 格式有误，请确认已完整复制' };
  }

  if (!isPlainObject(parsed)) {
    return { ok: false, err: '备份数据结构无效' };
  }

  if (parsed.schemaVersion !== SCHEMA_VERSION) {
    return {
      ok: false,
      code: parsed.schemaVersion === undefined ? 'invalid' : 'incompatible',
      err: `备份版本（${String(parsed.schemaVersion)}）与当前版本（v${SCHEMA_VERSION}）不兼容`
    };
  }

  // 1. profile
  if (!isPlainObject(parsed.profile) ||
      typeof parsed.profile.nickname !== 'string' ||
      !parsed.profile.nickname.trim() ||
      parsed.profile.nickname.trim().length > 24 ||
      !VALID_AVATARS.has(parsed.profile.avatarId)) {
    return { ok: false, err: '个人资料字段缺失或格式无效' };
  }

  // 2. checkins
  if (!Array.isArray(parsed.checkins) || !parsed.checkins.every((d) => isValidYMD(d))) {
    return { ok: false, err: '打卡日期列表格式无效' };
  }

  // 3. meditation
  if (!isPlainObject(parsed.meditation) ||
      !isNonNegInt(parsed.meditation.totalMin) ||
      !isPlainObject(parsed.meditation.byDate)) {
    return { ok: false, err: '静坐统计字段缺失或格式无效' };
  }
  const medDateKeys = Object.keys(parsed.meditation.byDate);
  for (let i = 0; i < medDateKeys.length; i++) {
    const k = medDateKeys[i];
    if (!isValidYMD(k) || !isNonNegInt(parsed.meditation.byDate[k])) {
      return { ok: false, err: '静坐分日记录格式无效' };
    }
  }

  // 4. muyu
  if (!isPlainObject(parsed.muyu) ||
      !isNonNegInt(parsed.muyu.total) ||
      !isValidYMD(parsed.muyu.todayDate) ||
      !isNonNegInt(parsed.muyu.todayDisplayCount) ||
      !isNonNegInt(parsed.muyu.todayActualCount)) {
    return { ok: false, err: '木鱼统计字段缺失或格式无效' };
  }

  // 5. favorites
  if (!isPlainObject(parsed.favorites) ||
      !isStringArray(parsed.favorites.articles) ||
      !isStringArray(parsed.favorites.books) ||
      !isStringArray(parsed.favorites.events)) {
    return { ok: false, err: '收藏列表字段缺失或格式无效' };
  }

  // 6. likes
  if (!isPlainObject(parsed.likes) || !isStringArray(parsed.likes.articles)) {
    return { ok: false, err: '点赞记录字段缺失或格式无效' };
  }

  // 7. history
  if (!Array.isArray(parsed.history)) {
    return { ok: false, err: '阅读历史字段格式无效' };
  }
  for (let i = 0; i < parsed.history.length; i++) {
    const h = parsed.history[i];
    if (!isPlainObject(h) ||
        (h.type !== 'article' && h.type !== 'book') ||
        typeof h.id !== 'string' || !h.id ||
        typeof h.timeLabel !== 'string' ||
        (h.updatedAt !== undefined && (typeof h.updatedAt !== 'number' || !Number.isFinite(h.updatedAt)))) {
      return { ok: false, err: '阅读历史条目结构无效' };
    }
  }

  // 8. readingProgress
  if (!isPlainObject(parsed.readingProgress)) {
    return { ok: false, err: '阅读进度字段缺失或格式无效' };
  }
  const rpKeys = Object.keys(parsed.readingProgress);
  for (let i = 0; i < rpKeys.length; i++) {
    const p = parsed.readingProgress[rpKeys[i]];
    if (!isPlainObject(p) ||
        !isNonNegInt(p.chapterIndex) ||
        !isNonNegInt(p.paragraphIndex) ||
        typeof p.pct !== 'number' || p.pct < 0 || p.pct > 100) {
      return { ok: false, err: '书籍阅读进度字段格式无效' };
    }
  }

  // 9. bookmarks
  if (!isPlainObject(parsed.bookmarks)) {
    return { ok: false, err: '书签字段缺失或格式无效' };
  }
  const bmKeys = Object.keys(parsed.bookmarks);
  for (let i = 0; i < bmKeys.length; i++) {
    const list = parsed.bookmarks[bmKeys[i]];
    if (!Array.isArray(list)) {
      return { ok: false, err: '书签列表结构无效' };
    }
    for (let j = 0; j < list.length; j++) {
      const bm = list[j];
      if (!isPlainObject(bm) ||
          typeof bm.id !== 'string' || !bm.id ||
          !isNonNegInt(bm.chapterIndex) ||
          !isNonNegInt(bm.paragraphIndex) ||
          typeof bm.chapterTitle !== 'string' ||
          typeof bm.pct !== 'number' || bm.pct < 0 || bm.pct > 100 ||
          typeof bm.timeLabel !== 'string') {
        return { ok: false, err: '书签条目格式无效' };
      }
    }
  }

  // 10. lastReadBookId
  if (typeof parsed.lastReadBookId !== 'string') {
    return { ok: false, err: '最近阅读书籍字段格式无效' };
  }

  // 11. prefs
  const pf = parsed.prefs;
  if (!isPlainObject(pf) ||
      typeof pf.articleFontSize !== 'number' || pf.articleFontSize < 12 || pf.articleFontSize > 26 ||
      !isNonNegInt(pf.readerFontLevel) || pf.readerFontLevel > 3 ||
      !VALID_THEMES.has(pf.readerTheme) ||
      typeof pf.muyuSound !== 'boolean' ||
      typeof pf.muyuVibrate !== 'boolean' ||
      typeof pf.muyuText !== 'string' ||
      typeof pf.keepAwake !== 'boolean' ||
      typeof pf.nightMode !== 'boolean' ||
      typeof pf.lockTip !== 'boolean') {
    return { ok: false, err: '偏好设置字段缺失或格式无效' };
  }

  // 规范化（去重并排序打卡、剥离多余顶层元字段但保留 exportedAt 给概览）
  const exportedAt = typeof parsed.exportedAt === 'string' ? parsed.exportedAt : '';
  const state = {
    schemaVersion: SCHEMA_VERSION,
    profile: {
      nickname: parsed.profile.nickname.trim().slice(0, 12),
      avatarId: parsed.profile.avatarId
    },
    checkins: Array.from(new Set(parsed.checkins)).sort(),
    meditation: {
      totalMin: parsed.meditation.totalMin,
      byDate: { ...parsed.meditation.byDate }
    },
    muyu: {
      total: parsed.muyu.total,
      todayDate: parsed.muyu.todayDate,
      todayDisplayCount: parsed.muyu.todayDisplayCount,
      todayActualCount: parsed.muyu.todayActualCount
    },
    favorites: {
      articles: Array.from(new Set(parsed.favorites.articles)),
      books: Array.from(new Set(parsed.favorites.books)),
      events: Array.from(new Set(parsed.favorites.events))
    },
    likes: {
      articles: Array.from(new Set(parsed.likes.articles))
    },
    history: parsed.history.map((h) => ({
      type: h.type,
      id: h.id,
      updatedAt: h.updatedAt || 0,
      timeLabel: h.timeLabel
    })),
    readingProgress: JSON.parse(JSON.stringify(parsed.readingProgress)),
    bookmarks: JSON.parse(JSON.stringify(parsed.bookmarks)),
    lastReadBookId: parsed.lastReadBookId,
    prefs: {
      articleFontSize: pf.articleFontSize,
      readerFontLevel: pf.readerFontLevel,
      readerTheme: pf.readerTheme,
      muyuSound: pf.muyuSound,
      muyuVibrate: pf.muyuVibrate,
      muyuText: pf.muyuText.slice(0, 12) || '关闭',
      keepAwake: pf.keepAwake,
      nightMode: pf.nightMode,
      lockTip: pf.lockTip
    }
  };

  return {
    ok: true,
    state,
    exportedAt,
    summary: buildBackupSummary(state, exportedAt)
  };
}

function buildBackupSummary(state, exportedAt) {
  const favCount =
    state.favorites.articles.length +
    state.favorites.books.length +
    state.favorites.events.length;
  const bookmarkCount = Object.values(state.bookmarks).reduce(
    (acc, arr) => acc + (Array.isArray(arr) ? arr.length : 0),
    0
  );
  return {
    exportedAtLabel: formatDisplayDateTime(exportedAt),
    nickname: state.profile.nickname,
    checkinDays: state.checkins.length,
    meditationTotalMin: state.meditation.totalMin,
    muyuTotal: state.muyu.total,
    favCount,
    bookmarkCount,
    historyCount: state.history.length,
    likeCount: state.likes.articles.length
  };
}

module.exports = {
  SCHEMA_VERSION,
  VALID_AVATARS,
  VALID_THEMES,
  createEmptyState,
  validateBackupPayload,
  buildBackupSummary
};
