# 慧心禅境 · 地藏古寺

[English](README.md) · **简体中文**

慧心禅境是一款面向地藏古寺的原生微信小程序。你可以伴着雨声读经、跟随呼吸引导静坐，也可以查看法会安排和每天的修行记录。

**v0.2.1** · 4 个主页面 · 8 个二级页面 · 无需注册 · 个人记录保存在本机

## 主要功能

| 模块 | 可以做什么 |
| --- | --- |
| 禅境 | 读每日禅语、生成海报，在「今日修行」打卡、查看统计或接续阅读 |
| 文库 | 内置《心经》等 5 部经文及选段，支持按书名、作者或译者搜索，切换原典与白话简注，添加书签 |
| 听音 | 选用 3 种场景预设，或从 6 种声音中混合最多 4 轨，独立调节各轨音量，为整组声音设置定时 |
| 修行工具 | 设置静坐时长和呼吸引导，手动或自动敲木鱼，分别记录今日与累计次数 |
| 寺院资讯 | 阅读新闻和公告，按公农历查法会、收藏场次、生成海报或存入手机日历 |
| 我的 | 查看连续与累计打卡天数，管理收藏、阅读历史、备份码和偏好设置 |

## 界面预览

以下 12 张图取自 **v0.2.1 交互稿**，使用示例记录和日程。点击任一图片可查看原图。

### 从首页继续读经

首页「今日修行」和文库共用阅读进度。图中的《心经》已读至 45%，从任一入口都能回到上次阅读的位置。轻触正文可收起工具栏，也可以选择四档字号、三种背景或添加书签。

<p align="center">
  <a href="readme-assets/v0.2.1/home.png"><img src="readme-assets/v0.2.1/home.png" width="31%" alt="禅境首页显示每日一禅、今日修行和继续阅读《心经》的入口"></a>
  <a href="readme-assets/v0.2.1/library.png"><img src="readme-assets/v0.2.1/library.png" width="31%" alt="文库展示搜索栏、经书分类和《心经》45% 的阅读进度"></a>
  <a href="readme-assets/v0.2.1/reader.png"><img src="readme-assets/v0.2.1/reader.png" width="31%" alt="《心经》阅读页展示白话简注入口和字号、背景、目录、书签、收藏工具"></a>
</p>

### 听音、静坐与木鱼

「雨夜读书」把檐下细雨和古寺远钟叠在一起。设好 15 分钟定时后，可以切到文库读经，声音会在最后 5 秒渐弱，阅读页面保持不变。

<p align="center">
  <a href="readme-assets/v0.2.1/audio.png"><img src="readme-assets/v0.2.1/audio.png" width="31%" alt="听音页选中雨夜读书，细雨音量 65%，远钟音量 40%，定时 15 分钟"></a>
  <a href="readme-assets/v0.2.1/meditation.png"><img src="readme-assets/v0.2.1/meditation.png" width="31%" alt="静坐计时选中 20 分钟，可设置引磬、呼吸引导、常亮和背景音"></a>
  <a href="readme-assets/v0.2.1/muyu.png"><img src="readme-assets/v0.2.1/muyu.png" width="31%" alt="电子木鱼展示今日与累计敲击次数，以及重新计数和自动敲击入口"></a>
</p>

静坐倒计时自然结束或当天敲木鱼满 10 次时，系统会自动打卡。手动和自动打卡每天合计只记一次。

### 阅读寺院文章，按日期查法会

从首页打开精选文章，或进入法会日历，点选带圆点的日期查看当天安排。打开场次后，可以核对时间、地点和分时段流程。实际日程以地藏古寺公告为准。

<p align="center">
  <a href="readme-assets/v0.2.1/article.png"><img src="readme-assets/v0.2.1/article.png" width="31%" alt="文章详情展示冬至主题文章、字号调节和收藏按钮"></a>
  <a href="readme-assets/v0.2.1/calendar.png"><img src="readme-assets/v0.2.1/calendar.png" width="31%" alt="法会日历选中 12 月 25 日，下方仅显示当天的示例场次"></a>
  <a href="readme-assets/v0.2.1/event.png"><img src="readme-assets/v0.2.1/event.png" width="31%" alt="冬日静心共修示例详情展示起止时间、地点和分时段流程"></a>
</p>

交互稿用「复制标题」和「导出日历文件」演示操作。小程序对应的按钮为「分享」和「存入手机日历」。

### 查看记录与备份

在「我的」查看修行统计，进入「收藏与记录」找回文章、经书和法会。换设备前，先到「备份与设置」导出并妥善保存备份码。导入时会先校验并展示概览，确认后才会覆盖当前记录。

<p align="center">
  <a href="readme-assets/v0.2.1/profile.png"><img src="readme-assets/v0.2.1/profile.png" width="31%" alt="我的页面分别展示连续打卡、累计打卡、静坐时长和木鱼次数"></a>
  <a href="readme-assets/v0.2.1/records.png"><img src="readme-assets/v0.2.1/records.png" width="31%" alt="我的收藏按文章、书籍和法会分类展示"></a>
  <a href="readme-assets/v0.2.1/settings.png"><img src="readme-assets/v0.2.1/settings.png" width="31%" alt="备份与设置提供备份码导出、粘贴恢复和本地偏好开关"></a>
</p>

## 本地运行

1. 在微信开发者工具中选择「导入项目」，打开仓库根目录。
2. 在开发者工具中配置有权限使用的小程序 AppID。
3. 点击「编译」，从 `pages/home/index` 进入首页。

项目使用原生 JavaScript、WXML 和 WXSS，无需自建后端。首次加载完成后，内置经文、音效和修行工具可离线使用。相册保存、日历写入和分享请在微信真机环境中验证。

### 运行测试

在仓库根目录使用 Node.js 运行核心逻辑与数据可靠性测试。

```bash
node --test tests/*.test.js
```

开发约定见[开发指引](AGENTS.md)。[README 配图](readme-assets/v0.2.1/)按版本保存，完整需求文档、交互稿和评审记录保留在维护者本机的 `docs/` 目录。
