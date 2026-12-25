/**
 * 页面安全导航封装
 * - 二级页严格走原生页面栈 navigateTo / navigateBack，天然保留筛选与滚动位置
 * - 栈深达到 10 层上限时自动降级 redirectTo，避免跳转报错
 */

const TAB_ROUTES = new Set([
  '/pages/home/index',
  '/pages/audio/index',
  '/pages/library/index',
  '/pages/profile/index'
]);

function navigateTo(url) {
  if (TAB_ROUTES.has(url.split('?')[0])) {
    wx.switchTab({ url: url.split('?')[0] });
    return;
  }
  const pages = getCurrentPages();
  if (pages.length >= 10) {
    wx.redirectTo({ url });
  } else {
    wx.navigateTo({ url });
  }
}

function navigateBack(fallbackTab = '/pages/home/index') {
  const pages = getCurrentPages();
  if (pages.length > 1) {
    wx.navigateBack({ delta: 1 });
  } else {
    wx.switchTab({ url: fallbackTab });
  }
}

function switchTab(url) {
  wx.switchTab({ url });
}

module.exports = {
  navigateTo,
  navigateBack,
  switchTab
};
