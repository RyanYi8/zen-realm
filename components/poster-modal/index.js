const posterService = require('../../services/poster-service');

Component({
  properties: {
    visible: { type: Boolean, value: false },
    type: { type: String, value: 'zen' }, // zen | event
    payload: { type: Object, value: {} },
    copyText: { type: String, value: '' },
    copyLabel: { type: String, value: '复制文字' }
  },

  data: {
    saving: false,
    authDenied: false,
    statusTip: ''
  },

  observers: {
    'visible, type, payload'(visible) {
      if (visible) {
        this.setData({ saving: false, authDenied: false, statusTip: '' });
        setTimeout(() => this._renderCanvas(), 60);
      }
    }
  },

  methods: {
    _renderCanvas() {
      const query = this.createSelectorQuery();
      query
        .select('#posterCanvas')
        .fields({ node: true, size: true })
        .exec((res) => {
          const item = res && res[0];
          if (!item || !item.node) return;
          const canvas = item.node;
          const ctx = canvas.getContext('2d');
          const win = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
          const dpr = Math.min(3, win.pixelRatio || 2);
          const w = 320;
          const h = 440;
          canvas.width = w * dpr;
          canvas.height = h * dpr;
          ctx.scale(dpr, dpr);

          this._canvas = canvas;
          if (this.data.type === 'event' && this.data.payload && this.data.payload.event) {
            posterService.drawEventPoster(ctx, w, h, this.data.payload);
          } else if (this.data.payload && this.data.payload.quote) {
            posterService.drawZenPoster(ctx, w, h, this.data.payload);
          }
        });
    },

    async onSaveTap() {
      if (this.data.saving) return;
      if (!this._canvas) {
        wx.showToast({ title: '海报正在生成，请稍候', icon: 'none' });
        return;
      }
      this.setData({ saving: true, statusTip: '' });
      try {
        const tempFilePath = await posterService.exportCanvasToTempFile(this._canvas);
        const res = await posterService.saveImageToAlbum(tempFilePath);
        if (res.ok) {
          this.setData({ saving: false, authDenied: false, statusTip: '已保存到手机相册' });
          wx.showToast({ title: '海报已保存到相册', icon: 'success' });
        } else if (res.authDenied) {
          this.setData({
            saving: false,
            authDenied: true,
            statusTip: '未获得相册写入权限，可前往授权或直接复制文字'
          });
        } else {
          this.setData({
            saving: false,
            statusTip: '保存失败，请稍后重试或先复制文字'
          });
        }
      } catch (e) {
        this.setData({
          saving: false,
          statusTip: '海报导出失败，请稍后重试或复制文字'
        });
      }
    },

    onOpenSetting() {
      wx.openSetting({
        success: (res) => {
          if (res.authSetting && res.authSetting['scope.writePhotosAlbum']) {
            this.setData({ authDenied: false, statusTip: '已开启相册权限，请再次点击保存' });
          }
        }
      });
    },

    onCopyTap() {
      if (!this.data.copyText) return;
      wx.setClipboardData({
        data: this.data.copyText,
        success: () => {
          wx.showToast({ title: '已复制到剪贴板', icon: 'none' });
        },
        fail: () => {
          wx.showToast({ title: '复制失败，请稍后重试', icon: 'none' });
        }
      });
    },

    onClose() {
      this.triggerEvent('close');
    },

    noop() {}
  }
});
