/**
 * 日期与双时区工具
 * - 个人修行记录（打卡、每日一禅、木鱼、静坐跨日）使用设备本地日期
 * - 法会日程统一按寺院所在地时间（UTC+08:00）解析与展示，规避 iOS Date.parse 兼容性问题
 */

const TEMPLE_OFFSET_MS = 8 * 60 * 60 * 1000;
const YMD_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?(?:([+-])(\d{2}):?(\d{2})|Z)?$/;

function pad2(n) {
  return String(n).padStart(2, '0');
}

function formatYMD(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function formatDotDate(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  return `${d.getFullYear()}.${pad2(d.getMonth() + 1)}.${pad2(d.getDate())}`;
}

function formatMD(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

function dayOfYear(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  const start = new Date(d.getFullYear(), 0, 0);
  return Math.floor((d.getTime() - start.getTime()) / 86400000);
}

function isValidYMD(str) {
  if (typeof str !== 'string') return false;
  const m = YMD_RE.exec(str);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const da = Number(m[3]);
  if (mo < 1 || mo > 12 || da < 1 || da > 31) return false;
  const dt = new Date(y, mo - 1, da);
  return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === da;
}

/**
 * 将带偏移量或默认 UTC+08:00 的时间字符串解析为精确 UTC 毫秒时间戳
 */
function parseTempleTime(isoStr) {
  if (typeof isoStr === 'number') return isoStr;
  if (typeof isoStr !== 'string') return NaN;
  const m = ISO_RE.exec(isoStr.trim());
  if (!m) return NaN;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const hour = Number(m[4]);
  const minute = Number(m[5]);
  const second = Number(m[6] || 0);
  let offsetMs = TEMPLE_OFFSET_MS;
  if (isoStr.trim().endsWith('Z')) {
    offsetMs = 0;
  } else if (m[7]) {
    const sign = m[7] === '+' ? 1 : -1;
    offsetMs = sign * (Number(m[8]) * 60 + Number(m[9])) * 60 * 1000;
  }
  return Date.UTC(year, month - 1, day, hour, minute, second) - offsetMs;
}

function getTempleDateParts(ms) {
  const shifted = new Date(ms + TEMPLE_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
    second: shifted.getUTCSeconds()
  };
}

function formatTempleYMD(ms) {
  const p = getTempleDateParts(ms);
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)}`;
}

function formatTempleMD(ms) {
  const p = getTempleDateParts(ms);
  return `${p.month}月${p.day}日`;
}

function formatTempleHM(ms) {
  const p = getTempleDateParts(ms);
  return `${pad2(p.hour)}:${pad2(p.minute)}`;
}

function getTempleDayBounds(ymd) {
  const m = YMD_RE.exec(ymd);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const da = Number(m[3]);
  const startMs = Date.UTC(y, mo - 1, da, 0, 0, 0) - TEMPLE_OFFSET_MS;
  const endMs = startMs + 86400000;
  return { startMs, endMs };
}

function getTempleMonthBounds(year, monthIndex) {
  const startMs = Date.UTC(year, monthIndex, 1, 0, 0, 0) - TEMPLE_OFFSET_MS;
  const endMs = Date.UTC(year, monthIndex + 1, 1, 0, 0, 0) - TEMPLE_OFFSET_MS;
  return { startMs, endMs };
}

/**
 * 将一段 [startMs, endMs] 区间按设备本地 00:00:00 零点切分，返回每天占用的毫秒数
 */
function splitIntervalByLocalDay(startMs, endMs) {
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return [];
  }
  const result = [];
  let cursor = startMs;
  while (cursor < endMs) {
    const curDate = new Date(cursor);
    const ymd = formatYMD(curDate);
    const nextMidnight = new Date(
      curDate.getFullYear(),
      curDate.getMonth(),
      curDate.getDate() + 1,
      0, 0, 0, 0
    ).getTime();
    const sliceEnd = Math.min(endMs, nextMidnight);
    if (sliceEnd > cursor) {
      result.push({ ymd, ms: sliceEnd - cursor });
    }
    cursor = sliceEnd;
  }
  return result;
}

/**
 * 格式化备份时间为易读本地文本
 */
function formatDisplayDateTime(isoOrMs) {
  if (!isoOrMs) return '未记录';
  const d = new Date(isoOrMs);
  if (Number.isNaN(d.getTime())) return '未记录';
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

module.exports = {
  TEMPLE_OFFSET_MS,
  pad2,
  formatYMD,
  formatDotDate,
  formatMD,
  dayOfYear,
  isValidYMD,
  parseTempleTime,
  getTempleDateParts,
  formatTempleYMD,
  formatTempleMD,
  formatTempleHM,
  getTempleDayBounds,
  getTempleMonthBounds,
  splitIntervalByLocalDay,
  formatDisplayDateTime
};
