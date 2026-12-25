const test = require('node:test');
const assert = require('node:assert/strict');
const { createEmptyState, validateBackupPayload } = require('../utils/validator');
const { formatYMD } = require('../utils/date');
const EventBus = require('../utils/event-bus');
const storage = require('../services/storage-service');
const practice = require('../services/practice-service');
const meditation = require('../services/meditation-service');

function setup(t, now = new Date()) {
  const db = {
    raw: JSON.stringify(createEmptyState(now)),
    failRead: false,
    failWrite: false,
    writes: 0,
    get() {
      if (this.failRead) throw new Error('read failed');
      return this.raw;
    },
    set(key, value) {
      assert.equal(key, storage.STORAGE_KEY);
      this.writes++;
      if (this.failWrite) throw new Error('write failed');
      this.raw = value;
    }
  };
  storage.setAdapter(db);
  meditation.setChimeEnabled(false);
  t.after(() => meditation.abortActiveSession());
  return db;
}

test('启动读取失败后只读，自动写入、跨日、清空及导出均不覆盖原记录，重读可恢复', (t) => {
  const now = new Date(2026, 11, 24);
  const db = setup(t, now);
  const original = createEmptyState(now);
  original.muyu.total = 108;
  original.checkins = ['2026-12-23'];
  db.raw = JSON.stringify(original);
  db.failRead = true;
  storage.load(now);
  assert.match(storage.getLoadError(), /读取/);
  db.failRead = false;
  assert.equal(practice.recordHistory('article', 'art_1', now).ok, false);
  assert.equal(practice.saveReadingProgress('b_xinjing', 0, 0, 11, now).ok, false);
  assert.equal(practice.tapMuyu(now).ok, false);
  assert.equal(storage.ensureDailyReset(new Date(2026, 11, 25)), false);
  assert.equal(storage.clearPersonalRecords(now).ok, false);
  assert.equal(storage.exportBackupString(now), null);
  meditation.start(+now);
  assert.equal(meditation.status, 'idle');
  assert.equal(db.writes, 0);
  assert.deepEqual(storage.load(now), original);
  assert.equal(storage.getLoadError(), '');
  assert.equal(practice.recordHistory('article', 'art_1', now).ok, true);
  assert.equal(JSON.parse(db.raw).muyu.total, 108);
});

test('空键可初始化，已有键返回空字符串时保持只读', (t) => {
  const keys = [];
  global.wx = { getStorageSync: () => '', getStorageInfoSync: () => ({ keys }) };
  t.after(() => { delete global.wx; });
  const store = new storage.StorageService();
  store.load();
  assert.equal(store.getLoadError(), '');
  keys.push(storage.STORAGE_KEY);
  store.load();
  assert.match(store.getLoadError(), /损坏/);
});

test('损坏、缺字段及版本不兼容均禁止写回，只有确认导入并写入成功才解除保护', (t) => {
  const db = setup(t);
  const backup = validateBackupPayload(db.raw);
  for (const raw of ['{', 'null', { schemaVersion: 2 }, { schemaVersion: 9 }]) {
    db.raw = raw;
    storage.load();
    assert.match(storage.getLoadError(), raw.schemaVersion === 9 ? /版本/ : /损坏/);
    assert.equal(practice.checkinToday().ok, false);
    assert.equal(db.writes, 0);
    assert.equal(db.raw, raw);
  }
  db.failWrite = true;
  assert.equal(storage.importValidatedState(backup.state).ok, false);
  assert.ok(storage.getLoadError());
  assert.equal(db.raw.schemaVersion, 9);
  db.failWrite = false;
  assert.equal(storage.importValidatedState(backup.state).ok, true);
  assert.equal(storage.getLoadError(), '');
  assert.equal(practice.checkinToday().ok, true);
});

test('到点与最后一次 tick 之间点击暂停或提前结束，均只自然结算一次', (t) => {
  const start = new Date(2026, 11, 24, 10);
  setup(t, start);
  meditation.setDuration(1);
  meditation.start(+start);
  meditation.pause(+start + 60000);
  assert.equal(meditation.status, 'idle');
  meditation.sync(+start + 60050);
  meditation.start(+start + 70000);
  assert.equal(meditation.requestEarlyFinish(+start + 130001).action, 'none');
  assert.equal(meditation.status, 'idle');
  assert.equal(storage.getState(start).meditation.totalMin, 2);
  assert.deepEqual(storage.getState(start).checkins, [formatYMD(start)]);
});

test('自然结束保存失败，跨日多次重试只结算一次，不重复引磬或清零当日木鱼', (t) => {
  const start = new Date(2026, 11, 24, 23, 58);
  const finish = +start + 300000;
  const retry = new Date(2026, 11, 26, 8);
  const db = setup(t, start);
  const completed = [];
  t.after(EventBus.on('meditation:completed', (event) => completed.push(event)));
  const chime = t.mock.method(require('../services/audio-manager'), 'playChime', () => {});
  meditation.setChimeEnabled(true);
  meditation.setDuration(5);
  meditation.start(+start);
  db.failWrite = true;
  meditation.sync(finish);
  assert.equal(meditation.status, 'pending');
  assert.equal(meditation.getSnapshot(finish).pendingMinutes, 5);
  assert.equal(meditation.retrySettlement(finish + 1000).recorded, false);
  meditation.start(finish + 2000);
  meditation.sync(finish + 400000);
  assert.equal(completed.length, 0);
  assert.equal(JSON.parse(db.raw).meditation.totalMin, 0);
  assert.deepEqual(JSON.parse(db.raw).checkins, []);
  db.failWrite = false;
  practice.tapMuyu(retry);
  assert.equal(meditation.retrySettlement(+retry).recorded, true);
  assert.equal(meditation.retrySettlement(+retry).recorded, false);
  assert.equal(chime.mock.callCount(), 2);
  assert.equal(completed.length, 1);
  const saved = JSON.parse(db.raw);
  assert.deepEqual(saved.meditation.byDate, { '2026-12-24': 2, '2026-12-25': 3 });
  assert.equal(saved.meditation.totalMin, 5);
  assert.deepEqual(saved.checkins, ['2026-12-25']);
  assert.equal(saved.muyu.todayDisplayCount, 1);
});

test('提前结束失败后暂停时长不入账，重试保留原时长且不自动打卡', (t) => {
  const start = new Date(2026, 11, 24, 12);
  const db = setup(t, start);
  meditation.setDuration(10);
  meditation.start(+start);
  meditation.pause(+start + 120000);
  db.failWrite = true;
  assert.equal(meditation.commitEarlyFinish(true, +start + 180000).recorded, false);
  assert.equal(meditation.status, 'pending');
  db.failWrite = false;
  assert.equal(meditation.retrySettlement(+start + 600000).mins, 2);
  assert.equal(meditation.status, 'idle');
  assert.deepEqual(JSON.parse(db.raw).checkins, []);
  assert.equal(JSON.parse(db.raw).meditation.totalMin, 2);
});

test('清空或导入失败保留待保存记录，成功后原会话无法补写', (t) => {
  const start = new Date(2026, 11, 24, 12);
  const db = setup(t, start);
  for (const replace of [
    () => storage.clearPersonalRecords(start),
    () => storage.importValidatedState(createEmptyState(start), start)
  ]) {
    meditation.setDuration(1);
    meditation.start(+start);
    db.failWrite = true;
    meditation.sync(+start + 60000);
    assert.equal(replace().ok, false);
    assert.equal(meditation.status, 'pending');
    db.failWrite = false;
    assert.equal(replace().ok, true);
    assert.equal(meditation.status, 'idle');
    assert.equal(meditation.retrySettlement(+start + 80000).recorded, false);
    assert.equal(JSON.parse(db.raw).meditation.totalMin, 0);
  }
});

test('页面读写反馈：重读恢复、写失败不报成功、保留表单、静坐可跨页面重试', (t) => {
  const db = setup(t);
  db.failRead = true;
  let app;
  const messages = [];
  const modals = [];
  global.App = (config) => { app = config; };
  global.getApp = () => app;
  global.wx = {
    getWindowInfo: () => ({}),
    showModal: ({ title }) => modals.push(title),
    showToast: ({ title }) => messages.push(title)
  };
  const pages = [];
  function open(route, options = {}) {
    let page;
    global.Page = (config) => {
      page = config;
      page.setData = (patch, callback) => {
        Object.assign(page.data, patch);
        if (callback) callback();
      };
    };
    require('../pages/' + route);
    page.onLoad(options);
    pages.push(page);
    return page;
  }
  t.after(() => {
    pages.forEach((page) => page.onUnload());
    delete global.App;
    delete global.Page;
    delete global.getApp;
    delete global.wx;
  });
  require('../app');
  app.onLaunch();
  app.onShow();
  assert.match(modals[0], /读取/);
  const settings = open('profile/settings');
  assert.ok(settings.data.loadError);
  db.failRead = false;
  settings.onRetryLoad();
  assert.equal(settings.data.loadError, '');
  practice.toggleFavorite('articles', 'art_1');
  const reader = open('reader/index', { id: 'b_42' });
  reader.onAddBookmark();
  const bookmark = reader.data.bookmarks[0];
  const records = open('profile/records');
  const muyu = open('tools/muyu');
  const med = open('tools/meditation');
  const original = db.raw;
  db.failWrite = true;
  messages.length = 0;
  records.onRemoveTap({ currentTarget: { dataset: { kind: 'fav', bucket: 'articles', id: 'art_1' } } });
  reader.onDeleteBookmark({ currentTarget: { dataset: { id: bookmark.id } } });
  reader.onSelectTheme({ currentTarget: { dataset: { theme: 'dark' } } });
  assert.equal(reader.data.theme, 'paper');
  muyu.onOpenTextModal();
  muyu.onTextInput({ detail: { value: '新文字' } });
  muyu.onSaveFloatText();
  assert.equal(muyu.data.showTextModal, true);
  assert.equal(muyu.data.textDraft, '新文字');
  muyu.onToggleAuto();
  assert.equal(muyu.data.autoRunning, false);
  assert.ok(!muyu._autoTimer);
  assert.match(messages[0], /保存失败/);
  const now = new Date();
  now.setHours(12, 0, 0, 0);
  meditation.setDuration(1);
  meditation.start(+now);
  med.onUnload();
  meditation.sync(+now + 60000);
  assert.equal(db.raw, original);
  assert.match(messages.at(-1), /静坐记录未保存/);
  assert.doesNotMatch(messages.join(' '), /已取消收藏|书签已删除|已自动打卡/);
  med.onLoad();
  assert.equal(med.data.status, 'pending');
  db.failWrite = false;
  med.onRetrySave();
  med.onRetrySave();
  assert.equal(med.data.status, 'idle');
  assert.equal(messages.filter((m) => m.includes('已自动打卡')).length, 1);
  assert.equal(JSON.parse(db.raw).meditation.totalMin, 1);
});
