import type { Category, CategoryId, PaletteName, Platform, PlatformId, Style, StyleId } from './types';

export const SITE = {
  name: 'Release Day Music',
  tagline: '华语 + 欧美 + 日语新歌月账',
};

export const CATEGORY_ORDER: CategoryId[] = [
  'band',
  'mandarin-male',
  'mandarin-female',
  'cantonese-male',
  'cantonese-female',
  'western-band',
  'western-solo',
  'japanese-band',
  'japanese-solo',
];

const CATEGORIES: Category[] = [
  { id: 'band', label: '华语乐队' },
  { id: 'mandarin-male', label: '华语男歌手 · 国语' },
  { id: 'mandarin-female', label: '华语女歌手 · 国语' },
  { id: 'cantonese-male', label: '华语男歌手 · 粤语' },
  { id: 'cantonese-female', label: '华语女歌手 · 粤语' },
  { id: 'western-band', label: '欧美乐队' },
  { id: 'western-solo', label: '欧美音乐人' },
  { id: 'japanese-band', label: '日语乐队' },
  { id: 'japanese-solo', label: '日语音乐人' },
];

export const CATEGORY_BY_ID = Object.fromEntries(
  CATEGORIES.map((category) => [category.id, category]),
) as Record<CategoryId, Category>;

export const STYLE_ORDER: StyleId[] = [
  'pop',
  'rock',
  'hip-hop',
  'rnb',
  'folk',
  'electronic',
  'jazz',
  'instrumental',
  'experimental',
  'retro',
  'groove',
  'world',
  'metal',
];

const STYLES: Style[] = [
  { id: 'pop', label: '流行' },
  { id: 'rock', label: '摇滚' },
  { id: 'hip-hop', label: '嘻哈' },
  { id: 'rnb', label: 'R&B / 灵魂' },
  { id: 'folk', label: '民谣' },
  { id: 'electronic', label: '电子' },
  { id: 'jazz', label: '爵士' },
  { id: 'instrumental', label: '器乐' },
  { id: 'experimental', label: '实验 / 另类' },
  { id: 'retro', label: '复古 / 迪斯科' },
  { id: 'groove', label: '放克 / 雷鬼' },
  { id: 'world', label: '世界 / 民族' },
  { id: 'metal', label: '金属' },
];

export const STYLE_BY_ID = Object.fromEntries(
  STYLES.map((style) => [style.id, style]),
) as Record<StyleId, Style>;

export const PLATFORMS: Platform[] = [
  { id: 'netease', name: '网易云音乐', short: '网易云', glyph: '云' },
  { id: 'qq', name: 'QQ 音乐', short: 'QQ 音乐', glyph: 'Q' },
  { id: 'apple', name: 'Apple Music', short: 'Apple Music', glyph: 'A' },
];

export const PLATFORM_BY_ID = Object.fromEntries(
  PLATFORMS.map((platform) => [platform.id, platform]),
) as Record<PlatformId, Platform>;

export const PALETTES: Record<PaletteName, { bg: string; ink: string; accent: string; deep: string }> = {
  ember: { bg: '#e4492d', ink: '#f3eee3', accent: '#f0c64b', deep: '#17140f' },
  forest: { bg: '#254f3d', ink: '#f3eee3', accent: '#f0c64b', deep: '#17140f' },
  sand: { bg: '#d8c39a', ink: '#17140f', accent: '#e4492d', deep: '#254f3d' },
  ink: { bg: '#17140f', ink: '#f3eee3', accent: '#e4492d', deep: '#f0c64b' },
  sky: { bg: '#a8c4bd', ink: '#17140f', accent: '#e4492d', deep: '#f3eee3' },
  mustard: { bg: '#e4bc4a', ink: '#17140f', accent: '#254f3d', deep: '#f3eee3' },
  blue: { bg: '#3e5b7d', ink: '#f3eee3', accent: '#f0c64b', deep: '#17140f' },
  lilac: { bg: '#b8afcb', ink: '#17140f', accent: '#e4492d', deep: '#f3eee3' },
  cream: { bg: '#e9e0cf', ink: '#17140f', accent: '#254f3d', deep: '#e4492d' },
  clay: { bg: '#b9775c', ink: '#f3eee3', accent: '#f3eee3', deep: '#17140f' },
  rose: { bg: '#e6a9a0', ink: '#17140f', accent: '#254f3d', deep: '#f3eee3' },
  lime: { bg: '#c6d16b', ink: '#17140f', accent: '#e4492d', deep: '#254f3d' },
};

/** NetEase album IDs for official app-link bridges, where a page was verified. */
export const NETEASE_ALBUM_IDS: Record<string, string> = {
  'weiband-water2': '394247633',
  'dogpoop-bitten': '404612957',
  'swamp-time': '404750187',
  'littlewizard-iv': '396624167',
  'xiangxiang-better': '402953538',
  'upside-down': '403166300',
  'quadrant-quadrant': '400804204',
  'permanent-trio': '410192950',
  'mimikbanka-single': '410811339',
  'cheers-clove': '408135164',
  'howan-human': '412188602',
  'turtles-spring': '394415190',
  'rurutheband-brad': '413101758',
  'yesi-soul': '404091981',
  'caijianyou-happy': '393525280',
  'fiona-every-piece': '392396362',
  'xishaosheng-mortal': '393711689',
  'mc-cheung-embrace': '392935321',
  'vincy-alive': '391297144',
  'constance-like': '394261110',
  'wogui-restart': '397459204',
  'moxi-stars': '397223761',
  'hebe-where': '399723430',
  'lawa-side-effects': '397736501',
  'gareth-pale-pink': '399718055',
  'joey-sunshine': '399193124',
  'luzhuo-all-in-all': '404306444',
  'senhuai-drift': '404281916',
  'tsui-new-man': '404307077',
  'zeng-ai-lian': '405375189',
  'tang-adult': '403876596',
  'zhou-loving-u': '408288739',
  'luhan-evening-wind': '411568068',
  'xilin-no-one': '409244175',
  'liu-mingxiang-talk': '409279303',
  'vincy-beside': '406509150',
  'faye-shi-ming': '415044138',
  'xu-jialing-metaphor': '413468783',
  'gigi-still-lightness': '412185901',
};
