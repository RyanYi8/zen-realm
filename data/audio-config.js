/**
 * 听音配置：6 轨内置自然与静心音效、3 个预设、定时选项及长音频扩展位（未启用时隐藏）
 */

const MAX_ACTIVE_TRACKS = 4;

const AUDIO_TRACKS = [
  {
    id: 'rain',
    name: '檐下细雨',
    defaultVol: 65,
    src: '/assets/audio/rain.m4a',
    icon: '/assets/images/ico-track-rain.png'
  },
  {
    id: 'stream',
    name: '林间溪流',
    defaultVol: 45,
    src: '/assets/audio/stream.m4a',
    icon: '/assets/images/ico-track-stream.png'
  },
  {
    id: 'wind',
    name: '松风竹韵',
    defaultVol: 40,
    src: '/assets/audio/wind.m4a',
    icon: '/assets/images/ico-track-wind.png'
  },
  {
    id: 'bell',
    name: '古寺远钟',
    defaultVol: 40,
    src: '/assets/audio/bell.m4a',
    icon: '/assets/images/ico-track-bell.png'
  },
  {
    id: 'bowl',
    name: '颂钵余韵',
    defaultVol: 50,
    src: '/assets/audio/bowl.m4a',
    icon: '/assets/images/ico-track-bowl.png'
  },
  {
    id: 'insect',
    name: '夜间虫鸣',
    defaultVol: 30,
    src: '/assets/audio/insect.m4a',
    icon: '/assets/images/ico-track-insect.png'
  }
];

const SFX_SOURCES = {
  muyu: '/assets/audio/muyu.m4a',
  chime: '/assets/audio/chime.m4a'
};

const AUDIO_PRESETS = [
  { id: 'read', name: '雨夜读书', tracks: { rain: 65, bell: 40 } },
  { id: 'sit', name: '山林静坐', tracks: { stream: 55, wind: 45, bowl: 40 } },
  { id: 'morning', name: '晨钟清心', tracks: { bell: 55, wind: 30 } }
];

const TIMER_OPTIONS = [0, 15, 30, 45, 60];

/**
 * 预留外部长音频链接扩展位（PRD 3.2：启用前隐藏用户端入口）
 */
const LONG_AUDIO_EXTENSION = {
  enabled: false,
  url: '',
  title: ''
};

function getTrackById(id) {
  return AUDIO_TRACKS.find((t) => t.id === id) || null;
}

module.exports = {
  MAX_ACTIVE_TRACKS,
  AUDIO_TRACKS,
  SFX_SOURCES,
  AUDIO_PRESETS,
  TIMER_OPTIONS,
  LONG_AUDIO_EXTENSION,
  getTrackById
};
