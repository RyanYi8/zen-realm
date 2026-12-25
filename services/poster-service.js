/**
 * Canvas 2D 海报绘制与相册保存服务
 * - 支持「每日一禅」海报与「法会详情」海报
 * - 示例法会海报明确标注「示例」
 * - 严格在 wx.saveImageToPhotosAlbum 成功后才返回成功；拒权时返回 authDenied 便于降级提示与复制
 */

const { TEMPLE_INFO } = require('../data/temple');

function drawWrappedText(ctx, text, x, startY, maxWidth, lineHeight) {
  const paragraphs = String(text || '').split('\n');
  let y = startY;
  paragraphs.forEach((para) => {
    let line = '';
    for (let i = 0; i < para.length; i++) {
      const test = line + para[i];
      if (ctx.measureText(test).width > maxWidth && line.length > 0) {
        ctx.fillText(line, x, y);
        line = para[i];
        y += lineHeight;
      } else {
        line = test;
      }
    }
    if (line) {
      ctx.fillText(line, x, y);
      y += lineHeight;
    }
  });
  return y;
}

function drawPosterBase(ctx, w, h) {
  // 宣纸底色
  ctx.fillStyle = '#F5F2EB';
  ctx.fillRect(0, 0, w, h);

  // 雅致细边框
  ctx.strokeStyle = '#E8E3D9';
  ctx.lineWidth = 2;
  ctx.strokeRect(14, 14, w - 28, h - 28);

  // 水墨远山剪影
  ctx.save();
  ctx.fillStyle = '#6B7C6E';
  ctx.globalAlpha = 0.14;
  ctx.beginPath();
  ctx.moveTo(14, 126);
  ctx.quadraticCurveTo(w * 0.3, 66, w * 0.58, 98);
  ctx.quadraticCurveTo(w * 0.82, 74, w - 14, 114);
  ctx.lineTo(w - 14, 148);
  ctx.lineTo(14, 148);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 道场名与朱红印章
  ctx.fillStyle = '#2C2C2A';
  ctx.font = 'bold 24px serif';
  ctx.textAlign = 'center';
  ctx.fillText(TEMPLE_INFO.name, w / 2 - 12, 78);

  const sealX = w / 2 + 48;
  ctx.fillStyle = '#9B3B33';
  ctx.fillRect(sealX, 55, 22, 34);
  ctx.fillStyle = '#FFF9F2';
  ctx.font = '11px serif';
  ctx.fillText('地', sealX + 11, 70);
  ctx.fillText('藏', sealX + 11, 84);

  // 底部道场副标题
  ctx.fillStyle = '#7A7974';
  ctx.font = '12px sans-serif';
  ctx.fillText(TEMPLE_INFO.subtitle, w / 2, h - 38);
}

function drawZenPoster(ctx, w, h, { quote, dateLabel, lunarLabel }) {
  drawPosterBase(ctx, w, h);

  // 日期
  ctx.fillStyle = '#7A7974';
  ctx.font = '12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${dateLabel} · 农历${lunarLabel}`, w / 2, 134);

  // 装饰分割线
  ctx.strokeStyle = '#E8E3D9';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 44, 152);
  ctx.lineTo(w / 2 + 44, 152);
  ctx.stroke();

  // 禅语正文
  ctx.fillStyle = '#2C2C2A';
  ctx.font = '17px serif';
  const endY = drawWrappedText(ctx, `「${quote.text}」`, w / 2, 200, w - 68, 32);

  // 出处
  ctx.fillStyle = '#A67B5B';
  ctx.font = '13px sans-serif';
  ctx.fillText(`—— ${quote.author}`, w / 2, Math.min(h - 90, endY + 20));
}

function drawEventPoster(ctx, w, h, { event }) {
  drawPosterBase(ctx, w, h);

  // 示例标识
  if (event.isDemo) {
    ctx.fillStyle = '#F3ECE3';
    ctx.fillRect(w / 2 - 58, 118, 116, 24);
    ctx.fillStyle = '#A67B5B';
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('示例法会 · 仅供参考', w / 2, 134);
  }

  ctx.fillStyle = '#2C2C2A';
  ctx.font = 'bold 19px serif';
  ctx.textAlign = 'center';
  const titleText = event.isDemo ? `示例 · ${event.title}` : event.title;
  const afterTitle = drawWrappedText(ctx, titleText, w / 2, 186, w - 64, 28);

  ctx.fillStyle = '#5C5B56';
  ctx.font = '13px sans-serif';
  const afterDate = drawWrappedText(ctx, `时间：${event.date}  ${event.timeRange}`, w / 2, afterTitle + 20, w - 60, 24);
  const afterLoc = drawWrappedText(ctx, `地点：${event.location}`, w / 2, afterDate + 8, w - 60, 24);

  if (event.note) {
    ctx.fillStyle = '#7A7974';
    ctx.font = '12px sans-serif';
    drawWrappedText(ctx, event.note, w / 2, afterLoc + 18, w - 68, 20);
  }
}

function exportCanvasToTempFile(canvas) {
  return new Promise((resolve, reject) => {
    wx.canvasToTempFilePath({
      canvas,
      fileType: 'png',
      quality: 1,
      success: (res) => resolve(res.tempFilePath),
      fail: (err) => reject(err)
    });
  });
}

function saveImageToAlbum(filePath) {
  return new Promise((resolve) => {
    wx.saveImageToPhotosAlbum({
      filePath,
      success: () => resolve({ ok: true }),
      fail: (err) => {
        const msg = (err && err.errMsg) || '';
        const denied =
          msg.includes('auth deny') ||
          msg.includes('auth denied') ||
          msg.includes('authorize no response') ||
          msg.includes('authorize:fail');
        resolve({ ok: false, authDenied: denied, errMsg: msg });
      }
    });
  });
}

module.exports = {
  drawZenPoster,
  drawEventPoster,
  exportCanvasToTempFile,
  saveImageToAlbum
};
