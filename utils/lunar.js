/**
 * 零依赖离线公农历 & 二十四节气算法（覆盖 1900–2100 年）
 * 规避小程序部分机型缺少 Intl zh-CN-u-ca-chinese 支持的问题，保证离线双端一致
 */

const LUNAR_INFO = [
  0x04bd8, 0x04ae0, 0x0a570, 0x054d5, 0x0d260, 0x0d950, 0x16554, 0x056a0, 0x09ad0, 0x055d2,
  0x04ae0, 0x0a5b6, 0x0a4d0, 0x0d250, 0x1d255, 0x0b540, 0x0d6a0, 0x0ada2, 0x095b0, 0x14977,
  0x04970, 0x0a4b0, 0x0b4b5, 0x06a50, 0x06d40, 0x1ab54, 0x02b60, 0x09570, 0x052f2, 0x04970,
  0x06566, 0x0d4a0, 0x0ea50, 0x06e95, 0x05ad0, 0x02b60, 0x186e3, 0x092e0, 0x1c8d7, 0x0c950,
  0x0d4a0, 0x1d8a6, 0x0b550, 0x056a0, 0x1a5b4, 0x025d0, 0x092d0, 0x0d2b2, 0x0a950, 0x0b557,
  0x06ca0, 0x0b550, 0x15355, 0x04da0, 0x0a5b0, 0x14573, 0x052b0, 0x0a9a8, 0x0e950, 0x06aa0,
  0x0aea6, 0x0ab50, 0x04b60, 0x0aae4, 0x0a570, 0x05260, 0x0f263, 0x0d950, 0x05b57, 0x056a0,
  0x096d0, 0x04dd5, 0x04ad0, 0x0a4d0, 0x0d4d4, 0x0d250, 0x0d558, 0x0b540, 0x0b6a0, 0x195a6,
  0x095b0, 0x049b0, 0x0a974, 0x0a4b0, 0x0b27a, 0x06a50, 0x06d40, 0x0af46, 0x0ab60, 0x09570,
  0x04af5, 0x04970, 0x064b0, 0x074a3, 0x0ea50, 0x06b58, 0x055c0, 0x0ab60, 0x096d5, 0x092e0,
  0x0c960, 0x0d954, 0x0d4a0, 0x0da50, 0x07552, 0x056a0, 0x0abb7, 0x025d0, 0x092d0, 0x0cab5,
  0x0a950, 0x0b4a0, 0x0baa4, 0x0ad50, 0x055d9, 0x04ba0, 0x0a5b0, 0x15176, 0x052b0, 0x0a930,
  0x07954, 0x06aa0, 0x0ad50, 0x05b52, 0x04b60, 0x0a6e6, 0x0a4e0, 0x0d260, 0x0ea65, 0x0d530,
  0x05aa0, 0x076a3, 0x096d0, 0x04afb, 0x04ad0, 0x0a4d0, 0x1d0b6, 0x0d250, 0x0d520, 0x0dd45,
  0x0b5a0, 0x056d0, 0x055b2, 0x049b0, 0x0a577, 0x0a4b0, 0x0aa50, 0x1b255, 0x06d20, 0x0ada0,
  0x14b63, 0x09370, 0x049f8, 0x04970, 0x064b0, 0x168a6, 0x0ea50, 0x06b20, 0x1a6c4, 0x0aae0,
  0x0a2e0, 0x0d2e3, 0x0c960, 0x0d557, 0x0d4a0, 0x0da50, 0x05d55, 0x056a0, 0x0a6d0, 0x055d4,
  0x052d0, 0x0a9b8, 0x0a950, 0x0b4a0, 0x0b6a6, 0x0ad50, 0x055a0, 0x0aba4, 0x0a5b0, 0x052b0,
  0x0b273, 0x06930, 0x07337, 0x06aa0, 0x0ad50, 0x14b55, 0x04b60, 0x0a570, 0x054e4, 0x0d160,
  0x0e968, 0x0d520, 0x0daa0, 0x16aa6, 0x056d0, 0x04ae0, 0x0a9d4, 0x0a2d0, 0x0d150, 0x0f252,
  0x0d520
];

const SOLAR_TERMS = [
  '小寒', '大寒', '立春', '雨水', '惊蛰', '春分',
  '清明', '谷雨', '立夏', '小满', '芒种', '夏至',
  '小暑', '大暑', '立秋', '处暑', '白露', '秋分',
  '寒露', '霜降', '立冬', '小雪', '大雪', '冬至'
];

// 1900 年起各节气距 1900-01-06 02:05 UTC 的分钟偏移常数
const S_TERM_INFO = [
  0, 21208, 42467, 63836, 85337, 107014,
  128867, 150921, 173149, 195551, 218072, 240693,
  263343, 285989, 308563, 331033, 353350, 375494,
  397447, 419210, 440795, 462224, 483532, 504758
];

const CN_MONTHS = [
  '', '正月', '二月', '三月', '四月', '五月', '六月',
  '七月', '八月', '九月', '十月', '十一月', '腊月'
];

const CN_DAYS = [
  '', '初一', '初二', '初三', '初四', '初五', '初六', '初七', '初八', '初九', '初十',
  '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十',
  '廿一', '廿二', '廿三', '廿四', '廿五', '廿六', '廿七', '廿八', '廿九', '三十'
];

function leapMonth(year) {
  return LUNAR_INFO[year - 1900] & 0xf;
}

function leapDays(year) {
  if (leapMonth(year)) {
    return (LUNAR_INFO[year - 1900] & 0x10000) ? 30 : 29;
  }
  return 0;
}

function monthDays(year, month) {
  return (LUNAR_INFO[year - 1900] & (0x10000 >> month)) ? 30 : 29;
}

function lunarYearDays(year) {
  let sum = 348;
  const info = LUNAR_INFO[year - 1900];
  for (let i = 0x8000; i > 0x8; i >>= 1) {
    sum += (info & i) ? 1 : 0;
  }
  return sum + leapDays(year);
}

/**
 * 计算某公历年份第 n (0~23) 个节气的公历日（按东八区日期）
 */
function getSolarTermDay(year, termIndex) {
  const baseMs = Date.UTC(1900, 0, 6, 2, 5, 0);
  const termMs = baseMs + 31556925974.7 * (year - 1900) + S_TERM_INFO[termIndex] * 60000;
  return new Date(termMs).getUTCDate();
}

function getSolarTerm(year, month, day) {
  const idx1 = (month - 1) * 2;
  const idx2 = idx1 + 1;
  if (day === getSolarTermDay(year, idx1)) return SOLAR_TERMS[idx1];
  if (day === getSolarTermDay(year, idx2)) return SOLAR_TERMS[idx2];
  return '';
}

/**
 * 公历 (year, month 1-12, day 1-31) -> 农历与节气信息
 */
function solarToLunar(year, month, day) {
  if (year < 1900 || year > 2100) {
    return {
      lunarYear: year,
      lunarMonth: month,
      lunarDay: day,
      isLeap: false,
      month: '',
      dayNum: day,
      dayStr: '',
      term: '',
      full: '',
      shortLabel: ''
    };
  }

  let offset = Math.floor(
    (Date.UTC(year, month - 1, day) - Date.UTC(1900, 0, 31)) / 86400000
  );

  let lunarYear = 1900;
  let daysInYear = 0;
  for (; lunarYear < 2101 && offset > 0; lunarYear++) {
    daysInYear = lunarYearDays(lunarYear);
    if (offset < daysInYear) break;
    offset -= daysInYear;
  }

  const leap = leapMonth(lunarYear);
  const months = [];
  for (let m = 1; m <= 12; m++) {
    months.push({ m, isLeap: false, days: monthDays(lunarYear, m) });
    if (m === leap) {
      months.push({ m, isLeap: true, days: leapDays(lunarYear) });
    }
  }

  let lunarMonth = 1;
  let isLeap = false;
  for (let i = 0; i < months.length; i++) {
    if (offset < months[i].days) {
      lunarMonth = months[i].m;
      isLeap = months[i].isLeap;
      break;
    }
    offset -= months[i].days;
  }

  const lunarDay = offset + 1;
  const monthStr = `${isLeap ? '闰' : ''}${CN_MONTHS[lunarMonth] || ''}`;
  const dayStr = CN_DAYS[lunarDay] || '';
  const term = getSolarTerm(year, month, day);
  const shortLabel = term || (lunarDay === 1 ? monthStr : dayStr);

  return {
    lunarYear,
    lunarMonth,
    lunarDay,
    isLeap,
    month: monthStr,
    dayNum: lunarDay,
    dayStr,
    term,
    full: `${monthStr}${dayStr}`,
    shortLabel
  };
}

function getLunarParts(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  return solarToLunar(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

module.exports = {
  solarToLunar,
  getLunarParts,
  getSolarTerm
};
