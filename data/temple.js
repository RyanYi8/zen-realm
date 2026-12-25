/**
 * 地藏古寺静态道场信息、每日禅语库、精选文章与本地头像配置
 */

const TEMPLE_INFO = {
  name: '地藏古寺',
  seal: '地藏',
  subtitle: '一念静心 · 自在清凉',
  version: 'v0.2.1'
};

const DAILY_QUOTES = [
  {
    text: '春有百花秋有月，夏有凉风冬有雪。\n若无闲事挂心头，便是人间好时节。',
    author: '慧开禅师'
  },
  {
    text: '行到水穷处，坐看云起时。',
    author: '唐 · 王维'
  },
  {
    text: '心无罣碍，无罣碍故，无有恐怖。',
    author: '般若波罗蜜多心经'
  },
  {
    text: '多欲为苦，生死疲劳，从贪欲起；\n少欲无为，身心自在。',
    author: '佛说八大人觉经'
  },
  {
    text: '不近愚痴人，与贤者交游，\n礼敬有德者，是为最吉祥。',
    author: '吉祥经'
  },
  {
    text: '八风不动心，无忧无污染，\n宁静无烦恼，是为最吉祥。',
    author: '吉祥经'
  },
  {
    text: '常念知足，安贫守道，惟慧是业。',
    author: '佛说八大人觉经'
  }
];

const ARTICLES = [
  {
    id: 'art_1',
    category: '新闻动态',
    title: '冬至一阳生：在最长的夜里安顿身心',
    readMin: 4,
    date: '12月22日',
    cover: '/assets/images/art-thumb.png',
    banner: '/assets/images/art-banner.png',
    body: [
      '冬至，是北半球白昼最短、黑夜最长的一天。古人云：“冬至一阳生”，在至阴至寒的深处，最微弱、最纯净的阳气已经悄然萌动。',
      '古德常说：“动极思静，静极生阳。”生命在严冬最漫长的黑夜里，不是枯竭，而是归根与休养。将身心安顿下来，泡一盏热茶，听窗外风过寒林，便是最本真的修行。',
      '在日常忙碌中，我们总在向外奔波。不妨借冬至之静，放下心中杂念，坐看云起。静中蕴藉生机，冬藏方有春生。'
    ]
  },
  {
    id: 'art_2',
    category: '新闻动态',
    title: '一盏清茶里的静心功课',
    readMin: 3,
    date: '12月20日',
    cover: '/assets/images/art-thumb.png',
    banner: '/assets/images/art-banner.png',
    body: [
      '茶道讲究“和、敬、清、寂”。温壶、置茶、注水、出汤，每一个看似寻常的动作，若能全神贯注去做，便是一场极好的正念练习。',
      '当沸水轻抚茶叶，香气徐徐散开，不妨放下手机，只感受掌心的温度与茶汤滑过喉间的清甜。片刻清明，足以抵御一日浮躁。'
    ]
  },
  {
    id: 'art_3',
    category: '公告通知',
    title: '地藏古寺岁末共修日程与入场须知',
    readMin: 2,
    date: '12月18日',
    cover: '/assets/images/art-thumb.png',
    banner: '/assets/images/art-banner.png',
    body: [
      '【示例】冬日静心共修、晨钟共修及抄经雅集的日期和流程可在法会日历中查看。实际活动请以寺院公告为准。',
      '请参加大众着宽松素雅便装，提前 10 分钟入场就坐，手机调至静音，共同护持清净道场氛围。'
    ]
  },
  {
    id: 'art_4',
    category: '公告通知',
    title: '关于本地数据备份与版本说明 (v0.2.1)',
    readMin: 2,
    date: '12月15日',
    cover: '/assets/images/art-thumb.png',
    banner: '/assets/images/art-banner.png',
    body: [
      '慧心禅境（地藏古寺版）为纯本地零成本版本，您的打卡、静坐时长、木鱼计数、书签与阅读进度均安全保存在当前设备中。',
      '如需更换手机或清理缓存，请先前往「我的 - 备份与设置」一键导出备份码妥善保存。'
    ]
  }
];

const AVATARS = [
  { id: 'lotus', name: '水墨莲', src: '/assets/images/avatar-lotus.png' },
  { id: 'moon', name: '松间月', src: '/assets/images/avatar-moon.png' },
  { id: 'tea', name: '清心茶', src: '/assets/images/avatar-tea.png' }
];

function getArticleById(id) {
  return ARTICLES.find((a) => a.id === id) || null;
}

function getAvatarById(id) {
  return AVATARS.find((a) => a.id === id) || AVATARS[0];
}

module.exports = {
  TEMPLE_INFO,
  DAILY_QUOTES,
  ARTICLES,
  AVATARS,
  getArticleById,
  getAvatarById
};
