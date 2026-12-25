# Zen Realm · Dizang Temple

**English** · [简体中文](README.zh-CN.md)

Zen Realm (慧心禅境) is a native WeChat Mini Program for Dizang Temple (地藏古寺). Read Buddhist texts to the sound of rain, follow breathing cues during meditation, and check the temple calendar. Your reading progress and practice records stay on your device.

**v0.2.1** · 4 main tabs · 8 additional screens · No sign-up required

## Features

| Area | What you can do |
| --- | --- |
| Home | Read a daily reflection, turn it into a shareable poster, check in, or pick up where you left off. |
| Library | Search five Buddhist works by title, author, or translator. Read full texts or excerpts, switch to notes in modern Chinese, and bookmark passages. |
| Soundscapes | Start with one of three presets or layer up to four sounds from a library of six. Adjust each track’s volume and set a timer for the mix. |
| Practice | Set a meditation timer with breathing cues. Play the digital wooden fish by hand or turn on automatic tapping. Track daily and lifetime totals. |
| Temple news and events | Read announcements, browse Gregorian and Chinese lunar dates, save an event to your favorites, create a poster, or add it to your phone’s calendar. |
| Profile | Review your current check-in streak and total days of practice. Manage favorites, reading history, backups, and preferences. |

## Screenshots

These 12 screens come from the **v0.2.1 interactive prototype**. The interface is in Simplified Chinese, and the records and event schedules are examples. Select any image to open it at full size.

### Resume reading from Home or the Library

In this example, the reader is 45% of the way through the *Heart Sutra*. **Today’s Practice** on the Home screen and **Continue Reading** in the Library both return to the same passage. Tap the text to hide or show the toolbar, choose from four font sizes and three themes, or add a bookmark.

<p align="center">
  <a href="readme-assets/v0.2.1/home.png"><img src="readme-assets/v0.2.1/home.png" width="31%" alt="Home with a daily reflection, a practice summary, and a shortcut to resume the Heart Sutra"></a>
  <a href="readme-assets/v0.2.1/library.png"><img src="readme-assets/v0.2.1/library.png" width="31%" alt="Library search, category filters, and the Heart Sutra at 45%"></a>
  <a href="readme-assets/v0.2.1/reader.png"><img src="readme-assets/v0.2.1/reader.png" width="31%" alt="Heart Sutra reader with notes, font size, theme, chapters, bookmarks, and favorites"></a>
</p>

### Listen, meditate, and keep count

The **Rainy Night Reading** preset pairs gentle rain with a distant temple bell. Set a 15-minute timer and switch to the Library. The sound fades out over the last five seconds while your book stays open.

<p align="center">
  <a href="readme-assets/v0.2.1/audio.png"><img src="readme-assets/v0.2.1/audio.png" width="31%" alt="Rainy Night Reading with rain at 65%, a distant bell at 40%, and a 15-minute timer"></a>
  <a href="readme-assets/v0.2.1/meditation.png"><img src="readme-assets/v0.2.1/meditation.png" width="31%" alt="20-minute meditation timer with options for chimes, breathing cues, keeping the screen on, and background sound"></a>
  <a href="readme-assets/v0.2.1/muyu.png"><img src="readme-assets/v0.2.1/muyu.png" width="31%" alt="Digital wooden fish showing 108 taps today and 360 total, with reset and automatic tapping controls"></a>
</p>

The wooden fish is a traditional percussion instrument used in Buddhist practice. The app checks you in automatically when you reach ten taps in a day or finish a timed meditation. Manual and automatic check-ins count only once per day.

### Read temple news and find a gathering

Open a featured article from Home, or select a date marked with a dot on the calendar to see that day’s events. Open an event to check the time, location, and schedule. For confirmed dates and times, refer to the temple’s announcements.

<p align="center">
  <a href="readme-assets/v0.2.1/article.png"><img src="readme-assets/v0.2.1/article.png" width="31%" alt="Winter solstice article with text size and favorite controls"></a>
  <a href="readme-assets/v0.2.1/calendar.png"><img src="readme-assets/v0.2.1/calendar.png" width="31%" alt="December 25 selected on the calendar with one sample event for that day"></a>
  <a href="readme-assets/v0.2.1/event.png"><img src="readme-assets/v0.2.1/event.png" width="31%" alt="Sample temple gathering with the time, location, and schedule for each session"></a>
</p>

The prototype shows **Copy title** and **Export calendar file**. In WeChat, the corresponding actions are **Share** and **Add to phone calendar**.

### Review and back up your records

Open **Profile** to review your practice statistics. **Favorites and History** lets you revisit articles, scriptures, and events. Before switching devices, export a backup code from **Backup and Settings** and store it somewhere safe. When you restore a backup, the app validates the code and shows a summary. It replaces your local records only after you confirm.

<p align="center">
  <a href="readme-assets/v0.2.1/profile.png"><img src="readme-assets/v0.2.1/profile.png" width="31%" alt="Profile showing the current check-in streak, total days, meditation minutes, and wooden fish taps"></a>
  <a href="readme-assets/v0.2.1/records.png"><img src="readme-assets/v0.2.1/records.png" width="31%" alt="Favorites grouped by article, scripture, and temple event"></a>
  <a href="readme-assets/v0.2.1/settings.png"><img src="readme-assets/v0.2.1/settings.png" width="31%" alt="Backup code export and restore controls above the display and practice preferences"></a>
</p>

## Run locally

1. Open WeChat DevTools, select **Import Project** (导入项目), and choose the repository root.
2. Enter a Mini Program AppID you have permission to use.
3. Select **Compile** (编译). The app opens at `pages/home/index`.

The project uses JavaScript, WXML, and WXSS and requires no backend server. Once the built-in texts and sounds have loaded, you can read, listen, and use the practice tools offline. Test saving posters to the photo album, adding calendar events, and sharing in WeChat on a physical device.

### Run tests

From the repository root, use Node.js to run the core logic and data reliability tests.

```bash
node --test tests/*.test.js
```

See the [development guide](AGENTS.md) (in Chinese) for project conventions. [Screenshots](readme-assets/v0.2.1/) are organized by version. The maintainer keeps the full requirements, interactive prototypes, and review notes in a local `docs/` directory.
