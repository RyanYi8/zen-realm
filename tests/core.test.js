const test = require('node:test');
const assert = require('node:assert/strict');

const { solarToLunar, getSolarTerm } = require('../utils/lunar');
const {
  formatYMD,
  parseTempleTime,
  getTempleDayBounds,
  getTempleMonthBounds,
  splitIntervalByLocalDay
} = require('../utils/date');
const { validateBackupPayload } = require('../utils/validator');
const { DHARMA_EVENTS, getEventStatus, getEventsBetween, getNextUpcomingEvent } = require('../data/dharma');
const { BOOKS, calcBookProgressPct } = require('../data/books');

const storage = require('../services/storage-service');
const practice = require('../services/practice-service');
const meditationService = require('../services/meditation-service');
const audioManager = require('../services/audio-manager');

function makeMemoryAdapter(shouldFailWrite = () => false) {
  const map = new Map();
  return {
    _map: map,
    get(key) {
      return map.has(key) ? map.get(key) : '';
    },
    set(key, val) {
      if (shouldFailWrite(key, val)) {
        throw new Error('Simulated disk full');
      }
      map.set(key, val);
    }
  };
}

function makeMockAudioFactory() {
  const created = [];
  return {
    created,
    initOptions() {},
    createTrack(src, volume, loop) {
      const inst = {
        src,
        volume,
        loop,
        playing: false,
        destroyed: false,
        play() { this.playing = true; },
        stop() { this.playing = false; },
        seek() {},
        destroy() { this.playing = false; this.destroyed = true; }
      };
      created.push(inst);
      return inst;
    }
  };
}

test('1. 离线农历算法与 24 节气校验（GB/T 33661-2017 权威日期与 2024–2026 逐日校验）', () => {
  const fmt = new Intl.DateTimeFormat('zh-CN-u-ca-chinese', {
    timeZone: 'Asia/Shanghai',
    month: 'long',
    day: 'numeric'
  });
  const cnDays = ['', '初一','初二','初三','初四','初五','初六','初七','初八','初九','初十',
    '十一','十二','十三','十四','十五','十六','十七','十八','十九','二十',
    '廿一','廿二','廿三','廿四','廿五','廿六','廿七','廿八','廿九','三十'];

  // 逐日比对 2024-01-01 至 2026-12-31（覆盖 2025 闰六月全周期）
  const d = new Date(Date.UTC(2024, 0, 1, 4, 0, 0));
  let checkedDays = 0;
  while (d.getUTCFullYear() <= 2026) {
    const y = d.getUTCFullYear(), m = d.getUTCMonth() + 1, day = d.getUTCDate();
    const res = solarToLunar(y, m, day);
    const parts = fmt.formatToParts(d);
    const intlDayNum = parseInt((parts.find((p) => p.type === 'day') || {}).value, 10);
    const intlMonth = (parts.find((p) => p.type === 'month') || {}).value.replace('冬月', '十一月');

    assert.equal(res.dayStr, cnDays[intlDayNum], `Day mismatch on ${y}-${m}-${day}`);
    assert.equal(res.month, intlMonth, `Month mismatch on ${y}-${m}-${day}: got ${res.month}, expected ${intlMonth}`);

    d.setUTCDate(d.getUTCDate() + 1);
    checkedDays += 1;
  }
  assert.ok(checkedDays >= 1096);

  // 权威紫金山天文台农历关键节点校验（含 2025 闰六月、2027-02-06 春节、2028 闰五月、2030-02-03 春节）
  assert.equal(solarToLunar(2025, 7, 25).full, '闰六月初一');
  assert.equal(solarToLunar(2025, 8, 23).full, '七月初一');
  assert.equal(solarToLunar(2026, 12, 24).full, '十一月十六');
  assert.equal(solarToLunar(2027, 2, 6).full, '正月初一');
  assert.equal(solarToLunar(2028, 6, 23).full, '闰五月初一');
  assert.equal(solarToLunar(2030, 2, 3).full, '正月初一');

  // 核对 2026-12 ~ 2027-02 关键节气
  assert.equal(getSolarTerm(2026, 12, 7), '大雪');
  assert.equal(getSolarTerm(2026, 12, 22), '冬至');
  assert.equal(getSolarTerm(2027, 1, 5), '小寒');
  assert.equal(getSolarTerm(2027, 1, 20), '大寒');
  assert.equal(getSolarTerm(2027, 2, 4), '立春');
  assert.equal(getSolarTerm(2027, 2, 19), '雨水');
});

test('2. 首次启动空态、清空记录保留资料与偏好、备份严格校验与写失败回滚', () => {
  let failWrite = false;
  const adapter = makeMemoryAdapter(() => failWrite);
  storage.setAdapter(adapter);
  const now = new Date(2026, 11, 24, 10, 0, 0);

  // 首次启动全空
  const init = storage.load(now);
  assert.equal(init.profile.nickname, '静心行者');
  assert.equal(init.checkins.length, 0);
  assert.equal(init.meditation.totalMin, 0);
  assert.equal(init.muyu.total, 0);
  assert.equal(init.favorites.articles.length, 0);
  assert.equal(init.lastReadBookId, '');

  // 修改资料、偏好并写入个人记录
  practice.updateProfile({ nickname: '清风居士', avatarId: 'moon' }, now);
  practice.updatePrefs({ readerFontLevel: 3, nightMode: true, muyuText: '静心 +1' }, now);
  practice.checkinToday(now);
  for (let i = 0; i < 37; i++) practice.tapMuyu(now);
  practice.toggleFavorite('books', 'b_xinjing', now);
  practice.toggleArticleLike('art_1', now);
  practice.saveReadingProgress('b_xinjing', 0, 4, 56, now);
  practice.addBookmark('b_xinjing', {
    chapterIndex: 0,
    chapterTitle: '全文',
    paragraphIndex: 4,
    snippet: '无无明，亦无无明尽',
    pct: 56
  }, now);

  // 导出有效备份
  const backupStr = storage.exportBackupString(now);
  const validRes = validateBackupPayload(backupStr);
  assert.equal(validRes.ok, true);
  assert.equal(validRes.summary.muyuTotal, 37);
  assert.equal(validRes.summary.bookmarkCount, 1);

  // 异常备份应全部拒绝
  assert.equal(validateBackupPayload('').ok, false);
  assert.equal(validateBackupPayload('{bad json').ok, false);
  const badVer = JSON.parse(backupStr);
  badVer.schemaVersion = 99;
  assert.equal(validateBackupPayload(JSON.stringify(badVer)).ok, false);
  const missingBookmarks = JSON.parse(backupStr);
  delete missingBookmarks.bookmarks;
  assert.equal(validateBackupPayload(JSON.stringify(missingBookmarks)).ok, false);

  // 模拟存储写入失败时导入，原 37 次木鱼数据完整保留
  const emptyBackup = JSON.parse(backupStr);
  emptyBackup.muyu.total = 0;
  const emptyValid = validateBackupPayload(JSON.stringify(emptyBackup));
  assert.equal(emptyValid.ok, true);
  failWrite = true;
  const importFail = storage.importValidatedState(emptyValid.state, now);
  assert.equal(importFail.ok, false);
  assert.equal(storage.getState(now).muyu.total, 37);
  failWrite = false;

  // 清空本地记录：统计与记录归零，但保留昵称、头像与偏好
  const clearRes = storage.clearPersonalRecords(now);
  assert.equal(clearRes.ok, true);
  const afterClear = storage.getState(now);
  assert.equal(afterClear.profile.nickname, '清风居士');
  assert.equal(afterClear.profile.avatarId, 'moon');
  assert.equal(afterClear.prefs.readerFontLevel, 3);
  assert.equal(afterClear.prefs.nightMode, true);
  assert.equal(afterClear.checkins.length, 0);
  assert.equal(afterClear.muyu.total, 0);
  assert.equal(afterClear.favorites.books.length, 0);
  assert.equal(afterClear.likes.articles.length, 0);
  assert.equal(afterClear.lastReadBookId, '');

  // 重新导入有效备份准确恢复
  const restoreRes = storage.importValidatedState(validRes.state, now);
  assert.equal(restoreRes.ok, true);
  assert.equal(storage.getState(now).muyu.total, 37);
  assert.equal(storage.getState(now).readingProgress.b_xinjing.paragraphIndex, 4);
});

test('3. 打卡去重、连续 vs 累计天数、木鱼满 10 次打卡与重新计数、跨日重置', () => {
  storage.setAdapter(makeMemoryAdapter());
  const day1 = new Date(2026, 11, 24, 15, 0, 0);
  const day2 = new Date(2026, 11, 25, 9, 0, 0);
  const day4 = new Date(2026, 11, 27, 9, 0, 0);
  storage.load(day1);

  // 敲 9 次 -> 重新计数 -> 再敲 1 次：显示为 1，累计为 10，触发当日自动打卡
  for (let i = 0; i < 9; i++) {
    const r = practice.tapMuyu(day1);
    assert.equal(r.autoCheckedIn, false);
  }
  practice.resetMuyuTodayDisplay(day1);
  assert.equal(practice.getPracticeSummary(day1).todayMuyuCount, 0);
  assert.equal(practice.getPracticeSummary(day1).totalMuyu, 9);

  const tap10 = practice.tapMuyu(day1);
  assert.equal(tap10.todayCount, 1);
  assert.equal(tap10.total, 10);
  assert.equal(tap10.autoCheckedIn, true);

  // 同日再手动打卡去重
  const dup = practice.checkinToday(day1);
  assert.equal(dup.alreadyChecked, true);
  assert.equal(practice.getPracticeSummary(day1).totalCheckinDays, 1);

  // 再次重新计数：今日显示归零，但保留累计与今日已打卡
  practice.resetMuyuTodayDisplay(day1);
  const s1 = practice.getPracticeSummary(day1);
  assert.equal(s1.todayMuyuCount, 0);
  assert.equal(s1.totalMuyu, 10);
  assert.equal(s1.checkedToday, true);

  // 跨到次日（未打卡）：今日木鱼仍为 0，累计保留 10，连续天数从昨日回溯为 1
  const s2Before = practice.getPracticeSummary(day2);
  assert.equal(s2Before.todayMuyuCount, 0);
  assert.equal(s2Before.totalMuyu, 10);
  assert.equal(s2Before.checkedToday, false);
  assert.equal(s2Before.streak, 1);
  assert.equal(s2Before.totalCheckinDays, 1);

  // 次日打卡：连续 2 天，累计 2 天
  practice.checkinToday(day2);
  const s2After = practice.getPracticeSummary(day2);
  assert.equal(s2After.streak, 2);
  assert.equal(s2After.totalCheckinDays, 2);

  // 跳过 day3 到 day4（未打卡）：昨日未打卡 -> 连续 0 天，累计仍 2 天
  const s4 = practice.getPracticeSummary(day4);
  assert.equal(s4.streak, 0);
  assert.equal(s4.totalCheckinDays, 2);
});

test('4. 静坐 59s/60s 提前结束、暂停不计入、跨零点拆分、清空后旧会话失效', () => {
  storage.setAdapter(makeMemoryAdapter());
  audioManager.setFactory(makeMockAudioFactory());
  const base = new Date(2026, 11, 24, 20, 0, 0);
  storage.load(base);
  meditationService.abortActiveSession();

  // 4.1 59 秒提前结束直接丢弃
  meditationService.setDuration(10);
  const t0 = base.getTime();
  meditationService.start(t0);
  meditationService.pause(t0 + 30000);
  // 暂停 5 分钟不计入
  meditationService.resume(t0 + 330000);
  const early59 = meditationService.requestEarlyFinish(t0 + 330000 + 29000);
  assert.equal(early59.action, 'discarded');
  assert.equal(meditationService.status, 'idle');
  assert.equal(storage.getState(base).meditation.totalMin, 0);

  // 4.2 60 秒提前结束询问确认，确认计入但不自动打卡
  meditationService.start(t0);
  const early60 = meditationService.requestEarlyFinish(t0 + 60000);
  assert.equal(early60.action, 'confirm');
  assert.equal(early60.mins, 1);
  const rec60 = meditationService.commitEarlyFinish(true, t0 + 60000);
  assert.equal(rec60.recorded, true);
  assert.equal(storage.getState(base).meditation.totalMin, 1);
  assert.equal(storage.getState(base).checkins.length, 0);

  // 4.3 23:58 开始静坐 5 分钟并自然结束 -> 前日 2 分，次日 3 分，自动打卡记在次日，且仅结算一次
  storage.clearPersonalRecords(base);
  const crossStart = new Date(2026, 11, 24, 23, 58, 0).getTime();
  const crossEnd = new Date(2026, 11, 25, 0, 3, 0).getTime();
  meditationService.setDuration(5);
  meditationService.start(crossStart);
  meditationService.sync(crossEnd + 15000); // 模拟回前台晚了 15 秒
  meditationService.sync(crossEnd + 30000); // 再次 sync 不得重复结算

  const stCross = storage.getState(new Date(crossEnd));
  assert.equal(stCross.meditation.byDate['2026-12-24'], 2);
  assert.equal(stCross.meditation.byDate['2026-12-25'], 3);
  assert.equal(stCross.meditation.totalMin, 5);
  assert.deepEqual(stCross.checkins, ['2026-12-25']);

  // 4.4 静坐期间执行清空，原会话立即失效不再写入
  meditationService.setDuration(5);
  meditationService.start(crossEnd);
  storage.clearPersonalRecords(new Date(crossEnd + 60000));
  assert.equal(meditationService.status, 'idle');
  meditationService.sync(crossEnd + 10 * 60 * 1000);
  assert.equal(storage.getState(new Date(crossEnd)).meditation.totalMin, 0);
  assert.equal(storage.getState(new Date(crossEnd)).checkins.length, 0);
});

test('5. 听音 4 轨上限、预设应用、墙钟定时最后 5 秒渐弱与到期停止', () => {
  const factory = makeMockAudioFactory();
  audioManager.setFactory(factory);

  assert.equal(audioManager.toggleTrack('rain').ok, true);
  assert.equal(audioManager.toggleTrack('stream').ok, true);
  assert.equal(audioManager.toggleTrack('wind').ok, true);
  assert.equal(audioManager.toggleTrack('bell').ok, true);
  // 第 5 轨被拒绝并保持原 4 轨
  const fifth = audioManager.toggleTrack('bowl');
  assert.equal(fifth.ok, false);
  assert.equal(audioManager.getActiveCount(), 4);

  // 预设切换
  const presetRes = audioManager.applyPreset('read');
  assert.equal(presetRes.ok, true);
  assert.equal(audioManager.getActiveCount(), 2);

  // 定时 15 分钟，最后 2 秒渐弱，到期后停止并清除定时
  const t0 = 1700000000000;
  audioManager.setTimerMinutes(15, t0);
  audioManager.syncTimer(t0 + 15 * 60000 - 2000);
  assert.equal(audioManager.getActiveCount(), 2);
  // 渐弱中音量应小于初始值
  const activeRainCtx = audioManager._contexts.rain;
  assert.ok(activeRainCtx.volume < 0.65);

  audioManager.syncTimer(t0 + 15 * 60000 + 100);
  assert.equal(audioManager.getActiveCount(), 0);
  assert.equal(audioManager.getSnapshot().timerRemainSec, 0);
});

test('6. 法会东八区状态边界、跨日覆盖、按月筛选与首页预告优先级', () => {
  // ev_20261224_zen_practice: 08:30 ~ 21:30+08:00
  const evToday = DHARMA_EVENTS.find((e) => e.id === 'ev_20261224_zen_practice');
  assert.equal(getEventStatus(evToday, parseTempleTime('2026-12-24T08:29:59+08:00')).code, 'upcoming');
  assert.equal(getEventStatus(evToday, parseTempleTime('2026-12-24T08:30:00+08:00')).code, 'live');
  assert.equal(getEventStatus(evToday, parseTempleTime('2026-12-24T21:29:59+08:00')).code, 'live');
  assert.equal(getEventStatus(evToday, parseTempleTime('2026-12-24T21:30:00+08:00')).code, 'ended');

  // 进行中优先于未开始
  const noticeLive = getNextUpcomingEvent(parseTempleTime('2026-12-24T10:00:00+08:00'));
  assert.equal(noticeLive.id, 'ev_20261224_zen_practice');

  // 全部场次结束后隐藏预告
  const noticeNone = getNextUpcomingEvent(parseTempleTime('2027-02-01T00:00:00+08:00'));
  assert.equal(noticeNone, null);

  // 跨年跨日法会（12-31 21:30 ~ 01-01 00:45）在 12 月与 1 月、31 日与 1 日均可见
  const decBounds = getTempleMonthBounds(2026, 11);
  const janBounds = getTempleMonthBounds(2027, 0);
  assert.ok(getEventsBetween(decBounds.startMs, decBounds.endMs).some((e) => e.id === 'ev_20261231_newyear_bell'));
  assert.ok(getEventsBetween(janBounds.startMs, janBounds.endMs).some((e) => e.id === 'ev_20261231_newyear_bell'));
  const jan1Bounds = getTempleDayBounds('2027-01-01');
  assert.equal(getEventsBetween(jan1Bounds.startMs, jan1Bounds.endMs).length, 1);
  const jan2Bounds = getTempleDayBounds('2027-01-02');
  assert.equal(getEventsBetween(jan2Bounds.startMs, jan2Bounds.endMs).length, 0);
});

test('7. 阅读历史重读置顶与多章经文进度计算', () => {
  storage.setAdapter(makeMemoryAdapter());
  const t1 = new Date(2026, 11, 24, 10, 0, 0);
  const t2 = new Date(2026, 11, 24, 11, 0, 0);
  storage.load(t1);

  practice.recordHistory('article', 'art_1', t1);
  practice.recordHistory('book', 'b_xinjing', t1);
  practice.recordHistory('article', 'art_1', t2);
  const hist = storage.getState(t2).history;
  assert.equal(hist.length, 2);
  assert.equal(hist[0].id, 'art_1');
  assert.equal(hist[0].updatedAt, t2.getTime());

  const b42 = BOOKS.find((b) => b.id === 'b_42');
  assert.equal(calcBookProgressPct(b42, 0, 0), 17);
  assert.equal(calcBookProgressPct(b42, 2, 1), 100);

  // 跨日切分函数基本验证
  const parts = splitIntervalByLocalDay(
    new Date(2026, 11, 24, 23, 58, 0).getTime(),
    new Date(2026, 11, 25, 0, 3, 0).getTime()
  );
  assert.deepEqual(parts, [
    { ymd: '2026-12-24', ms: 120000 },
    { ymd: '2026-12-25', ms: 180000 }
  ]);
});
