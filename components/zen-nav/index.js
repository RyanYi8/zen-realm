const nav = require('../../utils/nav');

Component({
  properties: {
    title: { type: String, value: '' },
    showBack: { type: Boolean, value: true },
    customBack: { type: Boolean, value: false },
    theme: { type: String, value: 'default' }, // default | paper | gray | dark | transparent
    rightIcon: { type: String, value: '' },
    rightActive: { type: Boolean, value: false },
    placeholder: { type: Boolean, value: true }
  },

  data: {
    statusBarHeight: 20,
    navBarHeight: 44,
    totalHeight: 64,
    capsuleRightSpace: 96
  },

  lifetimes: {
    attached() {
      const app = getApp();
      const layout = (app && app.globalData && app.globalData.layout) || {};
      this.setData({
        statusBarHeight: layout.statusBarHeight || 20,
        navBarHeight: layout.navBarHeight || 44,
        totalHeight: layout.totalNavHeight || 64,
        capsuleRightSpace: layout.capsuleRightSpace || 96
      });
    }
  },

  methods: {
    onBackTap() {
      if (this.data.customBack) {
        this.triggerEvent('back');
      } else {
        nav.navigateBack();
      }
    },
    onRightTap() {
      this.triggerEvent('righttap');
    }
  }
});
