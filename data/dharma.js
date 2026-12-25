/**
 * 法会日程与常年重复规则（地藏古寺 · UTC+08:00）
 * 遵循 PRD 3.4：
 * - 每场法会使用固定标识与显式东八区起止时间
 * - 标明来源、更新时间与有效期；示例日程与海报明确标注「示例」
 * - 预告、月历、详情、海报与系统日历严格共用同一场次数据
 */

const {
  parseTempleTime,
  formatTempleYMD,
  formatTempleHM,
  formatTempleMD,
  getTempleDateParts
} = require('../utils/date');
const { solarToLunar } = require('../utils/lunar');

const RAW_DHARMA_EVENTS = [
  {
    id: 'ev_20261223_winter_prayer',
    isDemo: true,
    title: '冬日祈福 · 岁寒共修',
    subtitle: '冬日专场 · 禅坐诵经',
    type: '祈福共修',
    startTime: '2026-12-23T09:00:00+08:00',
    endTime: '2026-12-23T11:00:00+08:00',
    location: '地藏古寺 · 大雄宝殿',
    address: '地藏古寺大雄宝殿（示例地址，上线前核实）',
    phone: '示例号码（上线前核实）',
    hasValidPhone: false,
    hasValidCoords: false,
    target: '大众信众、禅修爱好者',
    note: '请着宽松素雅便装，提前 10 分钟入场，手机调至静音。',
    intro: '岁寒时节聚众禅坐诵经，沉淀一年浮躁，为亲友与众生祈福回向。',
    source: '示例日程（实际安排以地藏古寺客堂公告为准）',
    updatedAt: '2026-12-24',
    validUntil: '2027-01-31',
    timeline: [
      { time: '08:50 – 09:00', desc: '入场静候、安顿身心' },
      { time: '09:00 – 09:45', desc: '引磬起香 · 禅坐静心' },
      { time: '09:45 – 10:50', desc: '诵经祈福 · 功德回向' },
      { time: '10:50 – 11:00', desc: '法会圆满 · 序退' }
    ]
  },
  {
    id: 'ev_20261224_zen_practice',
    isDemo: true,
    title: '冬日静心共修',
    subtitle: '地藏古寺 · 禅堂共修',
    type: '祈福共修',
    startTime: '2026-12-24T08:30:00+08:00',
    endTime: '2026-12-24T21:30:00+08:00',
    location: '地藏古寺 · 静心禅堂',
    address: '地藏古寺静心禅堂（示例地址，上线前核实）',
    phone: '示例号码（上线前核实）',
    hasValidPhone: false,
    hasValidCoords: false,
    target: '大众信众、禅修爱好者',
    note: '全天分时段开放，入堂请轻步静音。',
    intro: '分早、午、晚三支香共修静坐与经行，适合日常工作之余随喜参与。',
    source: '示例日程（实际安排以地藏古寺客堂公告为准）',
    updatedAt: '2026-12-24',
    validUntil: '2027-01-31',
    timeline: [
      { time: '08:30 – 10:30', desc: '早香禅坐 · 经行' },
      { time: '14:00 – 16:00', desc: '午后诵经 · 心得交流' },
      { time: '19:00 – 21:30', desc: '晚香静坐 · 功德回向' }
    ]
  },
  {
    id: 'ev_20261227_morning_bell',
    isDemo: true,
    title: '晨钟祈福共修',
    subtitle: '晨间早课 · 迎新祈福',
    type: '祈福共修',
    startTime: '2026-12-27T06:30:00+08:00',
    endTime: '2026-12-27T08:00:00+08:00',
    location: '地藏古寺 · 法堂',
    address: '地藏古寺法堂（示例地址，上线前核实）',
    phone: '示例号码（上线前核实）',
    hasValidPhone: false,
    hasValidCoords: false,
    target: '广大居士与传统文化爱好者',
    note: '晨间微凉，请注意添衣保暖。',
    intro: '伴随清越晨钟共诵早课与吉祥普佛，迎接清净澄明的一日。',
    source: '示例日程（实际安排以地藏古寺客堂公告为准）',
    updatedAt: '2026-12-24',
    validUntil: '2027-01-31',
    timeline: [
      { time: '06:20 – 06:30', desc: '大众集合' },
      { time: '06:30 – 07:20', desc: '晨钟诵持 · 吉祥普佛' },
      { time: '07:20 – 08:00', desc: '早课回向' }
    ]
  },
  {
    id: 'ev_20261230_copy_sutra',
    isDemo: true,
    title: '岁末抄经 · 雅集沙龙',
    subtitle: '传统文化 · 静态写经体验',
    type: '文化雅集',
    startTime: '2026-12-30T14:00:00+08:00',
    endTime: '2026-12-30T16:00:00+08:00',
    location: '地藏古寺 · 般若书屋',
    address: '地藏古寺般若书屋（示例地址，上线前核实）',
    phone: '示例号码（上线前核实）',
    hasValidPhone: false,
    hasValidCoords: false,
    target: '零基础亦可参与',
    note: '现场备有笔墨宣纸，净手入座即可。',
    intro: '以一笔一划静心临摹《心经》，在墨香与清茶中安顿思绪。',
    source: '示例日程（实际安排以地藏古寺客堂公告为准）',
    updatedAt: '2026-12-24',
    validUntil: '2027-01-31',
    timeline: [
      { time: '14:00 – 14:20', desc: '净手焚香 · 讲解笔法' },
      { time: '14:20 – 15:40', desc: '静心临摹《心经》' },
      { time: '15:40 – 16:00', desc: '茶叙交流 · 作品留念' }
    ]
  },
  {
    id: 'ev_20261231_newyear_bell',
    isDemo: true,
    title: '除旧迎新 · 跨年撞钟祈福',
    subtitle: '跨日场次 · 钟声祈愿',
    type: '祈福共修',
    startTime: '2026-12-31T21:30:00+08:00',
    endTime: '2027-01-01T00:45:00+08:00',
    location: '地藏古寺 · 钟楼与大雄宝殿',
    address: '地藏古寺钟楼（示例地址，上线前核实）',
    phone: '示例号码（上线前核实）',
    hasValidPhone: false,
    hasValidCoords: false,
    target: '大众信众与市民随喜参与',
    note: '跨日夜间室外寒冷，请穿戴防寒衣物，听从现场引导有序鸣钟。',
    intro: '岁末夜诵经祈福，零点撞响 108 声吉祥钟，祈愿新年风调雨顺、身心安泰。',
    source: '示例日程（实际安排以地藏古寺客堂公告为准）',
    updatedAt: '2026-12-24',
    validUntil: '2027-01-31',
    timeline: [
      { time: '21:30 – 22:30', desc: '普佛诵经 · 感恩岁末' },
      { time: '22:30 – 23:45', desc: '传灯祈愿 · 静候新年' },
      { time: '23:45 – 00:45', desc: '撞响 108 声新年祈福钟' }
    ]
  }
];

function hydrateEvent(ev) {
  const startMs = parseTempleTime(ev.startTime);
  const endMs = parseTempleTime(ev.endTime);
  const startDate = formatTempleYMD(startMs);
  const endDate = formatTempleYMD(endMs);
  const isCrossDay = startDate !== endDate;
  const sp = getTempleDateParts(startMs);
  const ep = getTempleDateParts(endMs);
  const startLunar = solarToLunar(sp.year, sp.month, sp.day);
  const endLunar = solarToLunar(ep.year, ep.month, ep.day);
  const timeRange = isCrossDay
    ? `${formatTempleHM(startMs)} – 次日 ${formatTempleHM(endMs)}`
    : `${formatTempleHM(startMs)} – ${formatTempleHM(endMs)}`;
  const fullDateRange = isCrossDay
    ? `${startDate}（农历${startLunar.full}）${formatTempleHM(startMs)} 至 ${endDate}（农历${endLunar.full}）${formatTempleHM(endMs)}`
    : `${startDate} · 农历${startLunar.full} (${timeRange})`;
  const noticeDateLabel = formatTempleMD(startMs);

  return {
    ...ev,
    startMs,
    endMs,
    date: startDate,
    endDate,
    isCrossDay,
    timeRange,
    fullDateRange,
    noticeDateLabel,
    displayTitle: ev.isDemo ? `示例 · ${ev.title}` : ev.title
  };
}

const DHARMA_EVENTS = RAW_DHARMA_EVENTS.map(hydrateEvent);

const RECURRING_RULES = [
  {
    id: 'rec_1',
    title: '初一、十五常规早课',
    rule: '每月农历初一、十五',
    timeRange: '05:30 – 07:00',
    location: '地藏古寺 · 大雄宝殿',
    desc: '常住与随喜大众共诵早课，祈愿风调雨顺、国泰民安。'
  },
  {
    id: 'rec_2',
    title: '周末静心禅坐',
    rule: '每周六上午',
    timeRange: '09:00 – 11:00',
    location: '地藏古寺 · 静心禅堂',
    desc: '两支香静坐与行禅，零基础居士亦可随喜参加。'
  },
  {
    id: 'rec_3',
    title: '地藏菩萨圣诞法会',
    rule: '每年农历七月三十',
    timeRange: '08:00 – 16:30',
    location: '地藏古寺 · 地藏殿',
    desc: '恭诵《地藏菩萨本愿经》，礼拜忏仪，普利冥阳。'
  }
];

/**
 * 严格状态判定：开始前=未开始，[startMs, endMs)=进行中，>=endMs=已结束
 */
function getEventStatus(ev, nowMs = Date.now()) {
  if (nowMs < ev.startMs) {
    return { code: 'upcoming', text: '未开始', tagCls: 'tag-upcoming' };
  }
  if (nowMs < ev.endMs) {
    return { code: 'live', text: '进行中', tagCls: 'tag-live' };
  }
  return { code: 'ended', text: '已结束', tagCls: 'tag-ended' };
}

/**
 * 按区间 [startMs, endMs) 筛选覆盖的法会（自动支持跨日场次）
 */
function getEventsBetween(startMs, endMs, events = DHARMA_EVENTS) {
  return events
    .filter((ev) => ev.startMs < endMs && ev.endMs > startMs)
    .sort((a, b) => a.startMs - b.startMs);
}

/**
 * 首页预告：优先展示进行中场次，其次展示即将开始的最近一场；无符合条件时返回 null
 */
function getNextUpcomingEvent(nowMs = Date.now(), events = DHARMA_EVENTS) {
  const live = [];
  const upcoming = [];
  events.forEach((ev) => {
    const st = getEventStatus(ev, nowMs);
    if (st.code === 'live') live.push(ev);
    else if (st.code === 'upcoming') upcoming.push(ev);
  });
  live.sort((a, b) => a.startMs - b.startMs);
  upcoming.sort((a, b) => a.startMs - b.startMs);
  if (live.length) return { ...live[0], status: getEventStatus(live[0], nowMs) };
  if (upcoming.length) return { ...upcoming[0], status: getEventStatus(upcoming[0], nowMs) };
  return null;
}

function getEventById(id) {
  return DHARMA_EVENTS.find((ev) => ev.id === id) || null;
}

module.exports = {
  DHARMA_EVENTS,
  RECURRING_RULES,
  hydrateEvent,
  getEventStatus,
  getEventsBetween,
  getNextUpcomingEvent,
  getEventById
};
