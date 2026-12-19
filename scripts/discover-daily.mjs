#!/usr/bin/env node

/**
 * Daily release updater — strict mode.
 *
 * Sources:
 * - NetEase Cloud Music new albums (ZH, EA, JP)
 * - QQ Music new albums (mainland, HK/TW, Western, Japanese)
 *
 * T-1 releases by artists already in the site use deterministic rules. New
 * artists must first pass every deterministic check and have direct links on
 * all three platforms; only then are they sent to the configured LLM for
 * category / style classification. If no AI is configured, new artists are
 * skipped as before.
 *
 * Accepted releases are written to src/data/auto-releases.json and newly
 * classified artists to src/data/auto-artists.json. Manually curated files
 * under src/data/issues/ and src/data/artists.ts are never modified.
 */

import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import * as OpenCC from 'opencc-js';

const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const ISSUES_DIR = path.join(ROOT, 'src/data/issues');
const ARTISTS_FILE = path.join(ROOT, 'src/data/artists.ts');
const TOKENS_FILE = path.join(ROOT, 'src/data/tokens.ts');
const AUTO_RELEASES_FILE = path.join(ROOT, 'src/data/auto-releases.json');
const AUTO_ARTISTS_FILE = path.join(ROOT, 'src/data/auto-artists.json');
const REPORTS_DIR = path.join(ROOT, 'reports/daily');
const SHANGHAI_TIME_ZONE = 'Asia/Shanghai';
const USER_AGENT = 'ReleaseDayDailyDiscovery/1.0';

const AREAS = [
  { code: 'ZH', label: '华语' },
  { code: 'EA', label: '欧美' },
  { code: 'JP', label: '日语' },
];

const QQ_AREAS = [
  { id: 1, code: 'ZH', label: '内地' },
  { id: 2, code: 'ZH', label: '港台' },
  { id: 3, code: 'EA', label: '欧美' },
  { id: 5, code: 'JP', label: '日本' },
];

const APPLE_STOREFRONTS = [
  { storefront: 'us', code: 'EA' },
  { storefront: 'gb', code: 'EA' },
  { storefront: 'jp', code: 'JP' },
  { storefront: 'cn', code: 'ZH' },
  { storefront: 'hk', code: 'ZH' },
  { storefront: 'tw', code: 'ZH' },
];

const APPLE_NEW_ROOM_SECTIONS = new Set([
  'New This Week',
  'Recent Releases',
  'Only on Apple Music',
  '本周新发行',
  '新近发布',
  '本週新發行',
  '近期推出',
  'Apple Music 独家',
  'Apple Music 獨家',
]);

const APPLE_SOURCE_PRIORITY = {
  ZH: { cn: 40, hk: 30, tw: 20, us: 10, gb: 10, jp: 10 },
  EA: { us: 40, gb: 30, cn: 20, hk: 10, tw: 10, jp: 10 },
  JP: { jp: 40, us: 20, gb: 20, cn: 10, hk: 10, tw: 10 },
};

const CATEGORY_AREA = {
  band: 'ZH',
  'mandarin-male': 'ZH',
  'mandarin-female': 'ZH',
  'cantonese-male': 'ZH',
  'cantonese-female': 'ZH',
  'western-band': 'EA',
  'western-solo': 'EA',
  'japanese-band': 'JP',
  'japanese-solo': 'JP',
};

const TYPE_RANK = { 专辑: 3, EP: 2, 单曲: 1 };
const PLATFORM_LABELS = {
  netease: '网易云音乐',
  qq: 'QQ 音乐',
  apple: 'Apple Music',
};

const AI_CATEGORY_DESCRIPTIONS = {
  band: '华语乐队（以乐队名义发布，通常演唱华语或粤语）',
  'mandarin-male': '华语男歌手 · 国语',
  'mandarin-female': '华语女歌手 · 国语',
  'cantonese-male': '华语男歌手 · 粤语',
  'cantonese-female': '华语女歌手 · 粤语',
  'western-band': '欧美乐队（英语乐队）',
  'western-solo': '欧美音乐人（英语个人音乐人）',
  'japanese-band': '日语乐队（日语乐队）',
  'japanese-solo': '日语音乐人（日语个人音乐人）',
};

const AI_STYLE_LABELS = {
  pop: '流行',
  rock: '摇滚',
  'hip-hop': '嘻哈',
  rnb: 'R&B / 灵魂',
  folk: '民谣',
  electronic: '电子',
  jazz: '爵士',
  instrumental: '器乐',
  experimental: '实验 / 另类',
  retro: '复古 / 迪斯科',
  groove: '放克 / 雷鬼',
  world: '世界 / 民族',
  metal: '金属',
};

const AI_CATEGORY_IDS = new Set(Object.keys(AI_CATEGORY_DESCRIPTIONS));
const AI_STYLE_IDS = new Set(Object.keys(AI_STYLE_LABELS));
const PALETTE_NAMES = [
  'ember',
  'forest',
  'sand',
  'ink',
  'sky',
  'mustard',
  'blue',
  'lilac',
  'cream',
  'clay',
  'rose',
  'lime',
];
const MOTIF_NAMES = ['rings', 'stripes', 'waves', 'grid', 'sun', 'blocks', 'type', 'arch'];

const AI_SYSTEM_PROMPT = [
  '你是「首发日」音乐月账的编辑助手，只负责给新音乐人做站点分类，不创造事实。',
  '站点分类 category 只能选一个：',
  ...Object.entries(AI_CATEGORY_DESCRIPTIONS).map(([id, label]) => `- ${id}: ${label}`),
  '站点风格 styles 只能选 1-3 个，ID 如下：',
  ...Object.entries(AI_STYLE_LABELS).map(([id, label]) => `- ${id}: ${label}`),
  '判定规则：',
  '1. 欧美分类只用于英语作品，日语分类只用于日语作品；华语个人歌手按国语/粤语和性别细分。华语乐队统一用 band。',
  '2. sourceAreas 是平台上架区域，只作参考；以艺人名、作品名、曲目和语言判断为主。',
  '3. 无法确认时选更保守的分类和更少的风格，不要编造。',
  '4. shortName 是站内使用的短名，中文优先，2-12 个字符；不要与 artist 差异过大。',
  '5. tags 是 1-4 个中文短标签。',
  '6. bio 是 40-80 字内的中文编辑简介，只描述能从给定信息确认的身份和风格，不编造经历、奖项、城市或厂牌。',
  '只返回合法 JSON，格式：{"category":"分类ID","styles":["风格ID"],"shortName":"短名","tags":["标签"],"bio":"简介"}',
].join('\n');

const QQ_PAGE_SIZE = 40;
const QQ_MAX_PAGES = 20;

const QQ_DELAY_MS = numberFromEnv('QQ_DELAY_MS', 350);
const APPLE_DELAY_MS = numberFromEnv('APPLE_DELAY_MS', 3000);
const APPLE_API_DELAY_MS = numberFromEnv('APPLE_API_DELAY_MS', 1000);
const NETEASE_DETAIL_DELAY_MS = numberFromEnv('NETEASE_DETAIL_DELAY_MS', 1200);
const NETEASE_SEARCH_DELAY_MS = numberFromEnv('NETEASE_SEARCH_DELAY_MS', 1000);
const REQUEST_TIMEOUT_MS = numberFromEnv('REQUEST_TIMEOUT_MS', 15000);

const AI_API_KEY = process.env.AI_API_KEY || process.env.DEEPSEEK_API_KEY || '';
const AI_BASE_URL = (process.env.AI_BASE_URL || 'https://api.deepseek.com').replace(/\/+$/, '');
const AI_ENDPOINT = AI_BASE_URL.endsWith('/chat/completions')
  ? AI_BASE_URL
  : `${AI_BASE_URL}/chat/completions`;
const AI_MODEL = process.env.AI_MODEL || 'deepseek-flash';
const AI_ENABLED = Boolean(AI_API_KEY);
const AI_MAX_ATTEMPTS = numberFromEnv('AI_MAX_ATTEMPTS', 2);
const AI_MAX_TOKENS = numberFromEnv('AI_MAX_TOKENS', 400);
const AI_MAX_CALLS = numberFromEnv('AI_MAX_CALLS', 0);
const NEW_ARTIST_MIN_SOURCE_PLATFORMS = Math.max(
  1,
  Math.floor(numberFromEnv('NEW_ARTIST_MIN_SOURCE_PLATFORMS', 2)),
);

const AI_PRICING = {
  'deepseek-flash': {
    peak: { cacheHit: 0.006, cacheMiss: 0.3, output: 1.2 },
    offPeak: { cacheHit: 0.003, cacheMiss: 0.15, output: 0.6 },
  },
  'deepseek-v4-pro': {
    peak: { cacheHit: 0.044, cacheMiss: 1.32, output: 3.96 },
    offPeak: { cacheHit: 0.022, cacheMiss: 0.66, output: 1.98 },
  },
};

const KEYWORD_EXCLUSIONS = [
  { label: '现场', pattern: /\b(?:live|concert)\b|现场|演唱會|演唱會/i },
  { label: '翻唱', pattern: /\bcover\b|翻唱/i },
  { label: '混音', pattern: /\bremix\b|混音/i },
  {
    label: '豪华版 / 再版',
    pattern: /\b(?:deluxe|expanded|reissue|remaster(?:ed)?|edition)\b|豪华版|豪華版|再版|重制/i,
  },
  { label: '原声带', pattern: /\b(?:soundtrack|original score|ost)\b|原声|原聲/i },
  { label: '精选合集', pattern: /\b(?:compilation|greatest hits|best of)\b|精选|精選/i },
  { label: '伴奏', pattern: /\b(?:karaoke|backing track)\b|伴奏/i },
  { label: 'AI 生成', pattern: /\bAI[- ]?(?:generated|music|songs?)\b|AI生成/i },
  { label: '重制版本', pattern: /\b(?:sped up|slowed|nightcore)\b/i },
];

const toSimplified = OpenCC.Converter({ from: 't', to: 'cn' });

function numberFromEnv(name, fallback) {
  if (process.env[name] === undefined || process.env[name] === '') return fallback;
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value >= 0 ? value : fallback;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function createPacer(delayMs) {
  let lastCall = 0;
  return async () => {
    const wait = lastCall + delayMs - Date.now();
    if (wait > 0) await sleep(wait);
    lastCall = Date.now();
  };
}

function dateInShanghai(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: SHANGHAI_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const part = (type) => parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

function previousDate(isoDate) {
  const [year, month, day] = isoDate.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

function validDate(isoDate) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return false;
  const [year, month, day] = isoDate.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.toISOString().slice(0, 10) === isoDate;
}

function parseArgs(argv) {
  let dateArg = '';
  let dryRun = false;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--help' || arg === '-h') {
      console.log(`用法：node scripts/discover-daily.mjs [--date=YYYY-MM-DD] [--dry-run]

默认处理北京时间 T-1。只自动收录站内已有音乐人的高置信新作；
结果写入 src/data/auto-releases.json，并生成 reports/daily/ 下的报告。`);
      process.exit(0);
    }
    if (arg === '--dry-run') {
      dryRun = true;
      continue;
    }
    if (arg.startsWith('--date=')) {
      dateArg = arg.slice('--date='.length);
      continue;
    }
    if (arg === '--date') {
      dateArg = argv[index + 1] ?? '';
      index += 1;
      continue;
    }
    throw new Error(`未知参数：${arg}`);
  }

  const rawDate = dateArg || process.env.TARGET_DATE || '';
  const targetDate = rawDate || previousDate(dateInShanghai());
  if (!validDate(targetDate)) {
    throw new Error(`无效日期：${targetDate}（应为 YYYY-MM-DD）`);
  }

  return { targetDate, dryRun };
}

function normalizeText(value) {
  return toSimplified(String(value ?? ''))
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

function comparableTitle(value) {
  return normalizeText(value).replace(/(single|ep|album)$/, '');
}

function cleanText(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

function uniqueStrings(values) {
  return [...new Set(values.map((value) => String(value ?? '').trim()).filter(Boolean))];
}

function setOutput(key, value) {
  if (!process.env.GITHUB_OUTPUT) return;
  fs.appendFileSync(process.env.GITHUB_OUTPUT, `${key}=${value}\n`);
}

function appendSummary(markdown) {
  if (!process.env.GITHUB_STEP_SUMMARY) return;
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${markdown}\n`);
}

const qqPacer = createPacer(QQ_DELAY_MS);
const applePacer = createPacer(APPLE_DELAY_MS);
const appleApiPacer = createPacer(APPLE_API_DELAY_MS);
const neteaseDetailPacer = createPacer(NETEASE_DETAIL_DELAY_MS);
const neteaseSearchPacer = createPacer(NETEASE_SEARCH_DELAY_MS);

async function fetchJson(
  url,
  {
    label = url,
    headers = {},
    retries = 2,
    timeoutMs = REQUEST_TIMEOUT_MS,
    method = 'GET',
    body,
  } = {},
) {
  let lastError;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        method,
        headers: {
          'User-Agent': USER_AGENT,
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
          ...headers,
        },
        body:
          body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
        signal: controller.signal,
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = await response.json();
      clearTimeout(timer);
      return data;
    } catch (error) {
      clearTimeout(timer);
      lastError = error;
      const status = Number(String(error?.message ?? '').match(/HTTP (\d+)/)?.[1] ?? 0);
      if (status >= 400 && status < 500 && status !== 429) break;
      if (attempt < retries) await sleep(1000 * (attempt + 1));
    }
  }

  throw new Error(`请求失败（${label}）：${lastError?.message ?? lastError}`);
}

async function fetchText(
  url,
  { label = url, headers = {}, retries = 2, timeoutMs = REQUEST_TIMEOUT_MS } = {},
) {
  let lastError;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT, ...headers },
        signal: controller.signal,
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const text = await response.text();
      clearTimeout(timer);
      return text;
    } catch (error) {
      clearTimeout(timer);
      lastError = error;
      const status = Number(String(error?.message ?? '').match(/HTTP (\d+)/)?.[1] ?? 0);
      if (status >= 400 && status < 500 && status !== 429) break;
      if (attempt < retries) await sleep(1000 * (attempt + 1));
    }
  }

  throw new Error(`请求失败（${label}）：${lastError?.message ?? lastError}`);
}

let appleMusicTokenPromise = null;

function decodeJwtPayload(token) {
  try {
    const payload = token.split('.')[1];
    return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

async function fetchAppleMusicWebTokenInner() {
  const page = await fetchText('https://music.apple.com/cn/new', {
    label: 'Apple Music 新发现页面',
    timeoutMs: 30000,
    headers: { 'Accept-Language': 'zh-CN,zh;q=0.9' },
  });
  const scriptPaths = [...page.matchAll(/<script[^>]*src="([^"]+)"/g)].map((match) => match[1]);
  const assetPath =
    scriptPaths.find((value) => value.includes('/assets/index')) ??
    scriptPaths.find((value) => value.endsWith('.js'));
  if (!assetPath) {
    throw new Error('未找到 Apple Music 页面脚本');
  }

  const jsUrl = new URL(assetPath, 'https://music.apple.com').toString();
  const script = await fetchText(jsUrl, {
    label: 'Apple Music 页面脚本',
    timeoutMs: 30000,
  });
  const tokens = [
    ...new Set(script.match(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g) ?? []),
  ];
  const candidates = tokens
    .map((token) => ({ token, payload: decodeJwtPayload(token) }))
    .filter(
      ({ payload }) =>
        payload &&
        payload.iss === 'AMPWebPlay' &&
        typeof payload.exp === 'number' &&
        payload.exp * 1000 > Date.now() + 60_000,
    )
    .sort((a, b) => b.payload.exp - a.payload.exp);

  if (candidates.length === 0) {
    throw new Error('Apple Music 页面中未找到可用的 Web token');
  }
  return candidates[0].token;
}

async function getAppleMusicWebToken(force = false) {
  if (process.env.APPLE_MUSIC_WEB_TOKEN) return process.env.APPLE_MUSIC_WEB_TOKEN;
  if (!appleMusicTokenPromise || force) {
    appleMusicTokenPromise = fetchAppleMusicWebTokenInner();
  }
  try {
    return await appleMusicTokenPromise;
  } catch (error) {
    appleMusicTokenPromise = null;
    throw error;
  }
}

async function appleApiJson(pathname, { label = pathname, retries = 1 } = {}) {
  let token = await getAppleMusicWebToken();
  for (let attempt = 0; attempt < 2; attempt += 1) {
    await appleApiPacer();
    try {
      return await fetchJson(`https://amp-api-edge.music.apple.com${pathname}`, {
        label,
        retries,
        timeoutMs: 30000,
        headers: {
          Authorization: `Bearer ${token}`,
          Origin: 'https://music.apple.com',
          Referer: 'https://music.apple.com/',
          'Accept-Language': 'en-US,en;q=0.9',
        },
      });
    } catch (error) {
      if (attempt === 0 && /HTTP (401|403)/.test(error instanceof Error ? error.message : '')) {
        token = await getAppleMusicWebToken(true);
        continue;
      }
      throw error;
    }
  }
  throw new Error(`Apple Music API 请求失败：${label}`);
}

function readAutoFile() {
  if (!fs.existsSync(AUTO_RELEASES_FILE)) {
    return { version: 1, releases: [] };
  }
  const parsed = JSON.parse(fs.readFileSync(AUTO_RELEASES_FILE, 'utf8'));
  if (!parsed || !Array.isArray(parsed.releases)) {
    throw new Error(`${path.relative(ROOT, AUTO_RELEASES_FILE)} 格式异常`);
  }
  return parsed;
}

function readAutoArtistsFile() {
  if (!fs.existsSync(AUTO_ARTISTS_FILE)) {
    return { version: 1, artists: [] };
  }
  const parsed = JSON.parse(fs.readFileSync(AUTO_ARTISTS_FILE, 'utf8'));
  if (!parsed || !Array.isArray(parsed.artists)) {
    throw new Error(`${path.relative(ROOT, AUTO_ARTISTS_FILE)} 格式异常`);
  }
  return parsed;
}

function extractNeteaseAlbumId(url) {
  const value = String(url ?? '');
  if (!value.includes('/album')) return null;
  return value.match(/[?&]id=(\d+)/)?.[1] ?? null;
}

function extractQqAlbumKey(url) {
  const value = String(url ?? '');
  return value.match(/albumDetail\/([A-Za-z0-9]+)/)?.[1] ?? null;
}

function parseReleaseTitle(block) {
  const titleMatch = block.match(
    /\n      title: (?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")/,
  );
  return titleMatch ? (titleMatch[1] ?? titleMatch[2]).replace(/\\(['"])/g, '$1') : '';
}

function parseArtistDirectory() {
  const source = fs.readFileSync(ARTISTS_FILE, 'utf8');
  const artists = [];
  const artistsByAlias = new Map();

  for (const match of source.matchAll(
    /id: '([^']+)',\s*\n\s*name: '([^']+)',\s*\n\s*shortName: '([^']+)'/g,
  )) {
    const [, id, name, shortName] = match;
    const artist = {
      id,
      name,
      names: uniqueStrings([name, shortName]),
    };
    artists.push(artist);
    for (const alias of artist.names) {
      const key = normalizeText(alias);
      if (!key) continue;
      const list = artistsByAlias.get(key) ?? [];
      list.push(artist);
      artistsByAlias.set(key, list);
    }
  }

  for (const artist of readAutoArtistsFile().artists) {
    const id = cleanText(artist?.id);
    const name = cleanText(artist?.name);
    const shortName = cleanText(artist?.shortName);
    if (!id || !name) continue;
    const entry = {
      id,
      name,
      shortName,
      names: uniqueStrings([name, shortName]),
      isAuto: true,
    };
    artists.push(entry);
    for (const alias of entry.names) {
      const key = normalizeText(alias);
      if (!key) continue;
      const list = artistsByAlias.get(key) ?? [];
      list.push(entry);
      artistsByAlias.set(key, list);
    }
  }

  return { artists, artistsByAlias };
}

function readNeteaseAlbumIdMap() {
  const source = fs.readFileSync(TOKENS_FILE, 'utf8');
  const start = source.indexOf('export const NETEASE_ALBUM_IDS');
  if (start < 0) return new Map();
  const open = source.indexOf('{', start);
  const close = source.indexOf('\n};', open);
  const block = source.slice(open, close);
  const result = new Map();
  for (const match of block.matchAll(/'([^']+)': '(\d+)'/g)) {
    result.set(match[1], match[2]);
  }
  return result;
}

function loadManualReleases(neteaseIdMap) {
  const releases = [];

  for (const fileName of fs.readdirSync(ISSUES_DIR).filter((name) => name.endsWith('.ts')).sort()) {
    const source = fs.readFileSync(path.join(ISSUES_DIR, fileName), 'utf8');
    for (const match of source.matchAll(/\n    \{\n([\s\S]*?)\n    \},/g)) {
      const block = match[1];
      const id = block.match(/^      id: '([^']+)',/m)?.[1];
      const artistId = block.match(/^      artistId: '([^']+)',/m)?.[1];
      const title = parseReleaseTitle(block);
      const category = block.match(/^      category: '([^']+)',/m)?.[1];
      const date = block.match(/^      date: '([^']+)',/m)?.[1];
      const styleMatch = block.match(/^      styles: \[([^\]]*)\],/m);
      const styles = styleMatch
        ? [...styleMatch[1].matchAll(/'([^']+)'/g)].map((item) => item[1])
        : [];
      if (!id || !artistId || !title || !category || !date) continue;

      const neteaseUrl = block.match(/\n\s+netease: '([^']+)'/)?.[1] ?? '';
      const qqUrl = block.match(/\n\s+qq: '([^']+)'/)?.[1] ?? '';
      releases.push({
        id,
        artistId,
        title,
        titleKey: normalizeText(title),
        type: block.match(/^      type: '([^']+)',/m)?.[1] ?? '',
        date,
        category,
        styles,
        neteaseAlbumId: neteaseIdMap.get(id) ?? extractNeteaseAlbumId(neteaseUrl),
        qqAlbumKey: extractQqAlbumKey(qqUrl),
      });
    }
  }

  return releases;
}

function loadAutoReleases(rawReleases) {
  const releases = [];

  for (const raw of rawReleases) {
    const id = String(raw?.id ?? '');
    const artistId = String(raw?.artistId ?? '');
    const title = cleanText(raw?.title);
    const date = String(raw?.date ?? '');
    const category = String(raw?.category ?? '');
    if (!id || !artistId || !title || !date || !category) {
      throw new Error(`自动收录数据条目缺少必要字段：${id || '(unknown)'}`);
    }
    releases.push({
      id,
      artistId,
      title,
      titleKey: normalizeText(title),
      type: String(raw.type ?? ''),
      date,
      category,
      styles: Array.isArray(raw.styles) ? raw.styles.map(String) : [],
      neteaseAlbumId: extractNeteaseAlbumId(raw?.links?.netease),
      qqAlbumKey: extractQqAlbumKey(raw?.links?.qq),
    });
  }

  return releases;
}

function loadSiteData() {
  const { artists, artistsByAlias } = parseArtistDirectory();
  const manualNeteaseIds = readNeteaseAlbumIdMap();
  const manualReleases = loadManualReleases(manualNeteaseIds);
  const autoFile = readAutoFile();
  const autoReleases = loadAutoReleases(autoFile.releases);
  const allReleases = [...manualReleases, ...autoReleases];

  const releaseKeys = new Set();
  const neteaseAlbumIds = new Set(manualNeteaseIds.values());
  const qqAlbumKeys = new Set();

  for (const release of allReleases) {
    releaseKeys.add(`${release.artistId}|${release.titleKey}`);
    if (release.neteaseAlbumId) neteaseAlbumIds.add(release.neteaseAlbumId);
    if (release.qqAlbumKey) qqAlbumKeys.add(release.qqAlbumKey);
  }

  const artistProfiles = new Map();

  for (const artist of artists) {
    const releases = (artist.isAuto ? allReleases : manualReleases).filter(
      (release) => release.artistId === artist.id,
    );
    const categories = new Set(releases.map((release) => release.category).filter(Boolean));
    const latest = [...releases].sort((a, b) => b.date.localeCompare(a.date))[0];
    artistProfiles.set(artist.id, {
      ...artist,
      categories: [...categories],
      category: categories.size === 1 ? [...categories][0] : null,
      styles: latest?.styles ?? [],
      latestReleaseDate: latest?.date ?? '',
    });
  }

  return {
    artistsByAlias,
    artistProfiles,
    autoReleases,
    autoFile,
    releaseKeys,
    neteaseAlbumIds,
    qqAlbumKeys,
  };
}

function findKnownArtist(artistName, site) {
  const matches = site.artistsByAlias.get(normalizeText(artistName)) ?? [];
  if (matches.length === 0) return { status: 'unknown' };
  if (matches.length > 1) return { status: 'ambiguous' };
  return {
    status: 'known',
    artist: site.artistProfiles.get(matches[0].id),
  };
}

async function fetchNeteaseNewAlbums(area) {
  const url = `https://music.163.com/api/album/new?area=${area}&limit=500&offset=0`;
  const data = await fetchJson(url, {
    label: `网易云新碟 ${area}`,
    retries: 2,
    timeoutMs: 20000,
    headers: { Referer: 'https://music.163.com/' },
  });
  if (!data || !Array.isArray(data.albums)) {
    throw new Error(`网易云新碟 ${area} 返回格式异常`);
  }
  return data.albums;
}

async function fetchQqNewAlbumPage(area, start) {
  await qqPacer();
  const data = await fetchJson('https://u.y.qq.com/cgi-bin/musicu.fcg', {
    method: 'POST',
    label: `QQ 新碟 ${area} start=${start}`,
    retries: 2,
    headers: { Referer: 'https://y.qq.com/' },
    body: {
      comm: { ct: 24, cv: 0 },
      req_0: {
        module: 'newalbum.NewAlbumServer',
        method: 'get_new_album_info',
        param: { area, sin: 0, start, num: QQ_PAGE_SIZE },
      },
    },
  });
  if (Number(data?.code) !== 0) {
    throw new Error(`QQ 新碟 ${area} 全局返回异常（${data?.code}）`);
  }
  const result = data?.req_0;
  if (Number(result?.code) !== 0 || !Array.isArray(result?.data?.albums)) {
    throw new Error(`QQ 新碟 ${area} 返回格式异常（${result?.code}）`);
  }
  return {
    albums: result.data.albums,
    total: Number(result.data.total) || 0,
  };
}

async function fetchQqNewAlbumsForDate(area, targetDate) {
  const hits = [];
  let start = 0;

  for (let page = 0; page < QQ_MAX_PAGES; page += 1) {
    const { albums, total } = await fetchQqNewAlbumPage(area, start);
    if (albums.length === 0) break;

    for (const album of albums) {
      if (cleanText(album.release_time) === targetDate) hits.push(album);
    }

    const lastDate = cleanText(albums[albums.length - 1]?.release_time);
    start += albums.length;
    if (albums.length < QQ_PAGE_SIZE) break;
    if (lastDate && lastDate < targetDate) break;
    if (total && start >= total) break;
  }

  return hits;
}

async function fetchAppleEditorialGrouping(storefront) {
  const params = new URLSearchParams({
    name: 'music',
    tabs: 'nonsubscriber',
    platform: 'web',
    l: 'en-US',
    limit: '25',
    'include[albums]': 'artists',
    'fields[albums]':
      'artistName,name,releaseDate,url,trackCount,isSingle,isCompilation,isPrerelease,recordLabel,artwork',
    'fields[artists]': 'name,url',
  });
  return appleApiJson(`/v1/editorial/${storefront}/groupings?${params.toString()}`, {
    label: `Apple Music 新发现页面 ${storefront}`,
  });
}

async function fetchAppleEditorialRoom(storefront, roomId) {
  const params = new URLSearchParams({
    platform: 'web',
    l: 'en-US',
    'include[albums]': 'artists',
  });
  return appleApiJson(`/v1/editorial/${storefront}/rooms/${roomId}?${params.toString()}`, {
    label: `Apple Music 新发行列表 ${storefront}/${roomId}`,
  });
}

function collectAppleAlbumItems(items, targetDate, seen) {
  const hits = [];
  if (!Array.isArray(items)) return hits;
  for (const item of items) {
    if (item?.type !== 'albums' || !item.id) continue;
    const attrs = item.attributes ?? {};
    if (attrs.releaseDate !== targetDate) continue;
    if (attrs.isPrerelease || attrs.isCompilation) continue;
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    hits.push(item);
  }
  return hits;
}

function collectAppleRoomIds(grouping) {
  const tab = grouping?.data?.[0]?.relationships?.tabs?.data?.[0];
  const children = tab?.relationships?.children?.data;
  if (!Array.isArray(children)) {
    throw new Error('Apple Music 新发现页面返回格式异常');
  }
  const roomIds = [];
  for (const child of children) {
    if (!APPLE_NEW_ROOM_SECTIONS.has(cleanText(child?.attributes?.name))) continue;
    const rooms = child?.relationships?.room?.data;
    if (!Array.isArray(rooms)) continue;
    for (const room of rooms) {
      if (room?.id) roomIds.push(String(room.id));
    }
  }
  return uniqueStrings(roomIds);
}

function collectAppleAlbumHits(grouping, targetDate, seen = new Set()) {
  const tab = grouping?.data?.[0]?.relationships?.tabs?.data?.[0];
  const children = tab?.relationships?.children?.data;
  if (!Array.isArray(children)) {
    throw new Error('Apple Music 新发现页面返回格式异常');
  }

  const hits = [];
  for (const child of children) {
    const items = child?.relationships?.contents?.data;
    hits.push(...collectAppleAlbumItems(items, targetDate, seen));
  }
  return hits;
}

function collectAppleRoomAlbumHits(room, targetDate, seen = new Set()) {
  const items = room?.data?.[0]?.relationships?.contents?.data;
  if (!Array.isArray(items)) {
    throw new Error('Apple Music 新发行列表返回格式异常');
  }
  return collectAppleAlbumItems(items, targetDate, seen);
}

function parseAppleCollection(attrs) {
  const raw = cleanText(attrs?.name);
  const suffix = raw.match(/\s+-\s+(Single|EP)$/i);
  const title = suffix ? raw.slice(0, suffix.index).trim() : raw;
  let type = null;
  if (suffix && /^EP$/i.test(suffix[1])) type = 'EP';
  else if (suffix && /^Single$/i.test(suffix[1])) type = '单曲';
  else if (attrs?.isSingle) type = '单曲';
  else if (title) type = '专辑';
  return { title, type };
}

function appleArtistNames(item) {
  const entries = item?.relationships?.artists?.data;
  let names = Array.isArray(entries)
    ? uniqueStrings(entries.map((entry) => entry?.attributes?.name))
    : [];
  if (names.length === 0) {
    const fallback = cleanText(item?.attributes?.artistName);
    names = fallback ? uniqueStrings(fallback.split(/\s*(?:,|&)\s*/).map(cleanText)) : [];
  }
  return names;
}

function makeAppleCandidate(item, storefront, area) {
  const attrs = item.attributes ?? {};
  const { title, type } = parseAppleCollection(attrs);
  const names = appleArtistNames(item);
  const albumId = String(item.id);
  return {
    sources: {
      apple: {
        storefront: storefront.storefront,
        albumId,
        url: cleanText(attrs.url) || `https://music.apple.com/${storefront.storefront}/album/${albumId}`,
        title,
        typeRaw: type,
      },
    },
    area: area.code,
    areaLabel: area.label,
    areas: [area.code],
    title,
    titleKey: normalizeText(title),
    artist: names[0] ?? cleanText(attrs.artistName),
    artistKeys: names.map((name) => normalizeText(name)).filter(Boolean),
    typeRaw: type,
    releaseDate: cleanText(attrs.releaseDate),
    company: cleanText(attrs.recordLabel),
    flags: [],
  };
}

function appleSourcePriority(source, area) {
  return APPLE_SOURCE_PRIORITY[area]?.[source?.storefront] ?? 0;
}

function makeNeteaseCandidate(album, area) {
  const names = uniqueStrings([
    album.artist?.name,
    ...(Array.isArray(album.artists) ? album.artists.map((item) => item?.name) : []),
  ]);
  const title = cleanText(album.name);
  const albumId = String(album.id);
  const url = `https://music.163.com/#/album?id=${albumId}`;
  return {
    sources: {
      netease: { albumId, url, title },
    },
    area: area.code,
    areaLabel: area.label,
    areas: [area.code],
    title,
    titleKey: normalizeText(title),
    artist: cleanText(album.artist?.name),
    artistKeys: names.map((name) => normalizeText(name)).filter(Boolean),
    typeRaw: String(album.type ?? ''),
    releaseDate: dateInShanghai(new Date(Number(album.publishTime))),
    company: cleanText(album.company),
    flags: [],
  };
}

function makeQqCandidate(album, area) {
  const singers = Array.isArray(album.singers) ? album.singers : [];
  const names = uniqueStrings(singers.map((singer) => singer?.name));
  const albumId = String(album.id ?? '');
  const albumMid = String(album.mid ?? '');
  const title = cleanText(album.name) || cleanText(album.trans_name);
  return {
    sources: {
      qq: {
        albumId,
        albumMid,
        url: `https://y.qq.com/n/ryqq_v2/albumDetail/${albumId || albumMid}`,
        title,
      },
    },
    area: area.code,
    areaLabel: area.label,
    areas: [area.code],
    title,
    titleKey: normalizeText(title),
    artist: cleanText(singers[0]?.name),
    artistKeys: names.map((name) => normalizeText(name)).filter(Boolean),
    typeRaw: null,
    releaseDate: cleanText(album.release_time),
    company: cleanText(album.company?.name),
    flags: [],
  };
}

function mergeCandidateInfo(target, incoming) {
  const nextSources = {
    ...target.sources,
    ...incoming.sources,
  };
  if (target.sources.apple && incoming.sources.apple) {
    nextSources.apple =
      appleSourcePriority(incoming.sources.apple, target.area) >
      appleSourcePriority(target.sources.apple, target.area)
        ? incoming.sources.apple
        : target.sources.apple;
  }
  target.sources = nextSources;
  target.areas = uniqueStrings([...target.areas, ...incoming.areas]);
  target.artistKeys = uniqueStrings([...target.artistKeys, ...incoming.artistKeys]);
  target.typeRaw = target.typeRaw || incoming.typeRaw;
  target.company = target.company || incoming.company;
  target.flags = uniqueStrings([...target.flags, ...incoming.flags]);

  const neteaseSource = target.sources.netease;
  if (neteaseSource?.title) {
    target.title = neteaseSource.title;
    target.titleKey = normalizeText(target.title);
  }
}

function prepareCandidate(candidate, site, candidateMap, skipped) {
  if (!candidate.titleKey || candidate.artistKeys.length === 0) {
    skipped.push({ candidate, reason: 'missing-title-or-artist' });
    return;
  }

  const known = findKnownArtist(candidate.artist, site);
  if (known.status === 'unknown') {
    const keywordLabels = KEYWORD_EXCLUSIONS.filter(({ pattern }) =>
      pattern.test(`${candidate.title} ${candidate.artist}`),
    ).map(({ label }) => label);
    if (keywordLabels.length > 0) {
      candidate.flags.push(...keywordLabels);
      skipped.push({ candidate, reason: `keyword-filtered:${keywordLabels.join('/')}` });
      return;
    }
    candidate.isNewArtist = true;
    candidate.artistId = null;
    const key = `new:${normalizeText(candidate.artist)}|${candidate.titleKey}`;
    const existing = candidateMap.get(key);
    if (existing) {
      mergeCandidateInfo(existing, candidate);
      return;
    }
    candidateMap.set(key, candidate);
    return;
  }
  if (known.status === 'ambiguous') {
    skipped.push({ candidate, reason: 'ambiguous-artist' });
    return;
  }

  const artist = known.artist;
  if (!artist.category) {
    skipped.push({ candidate, reason: 'category-ambiguous' });
    return;
  }

  const expectedArea = CATEGORY_AREA[artist.category];
  if (!expectedArea || !candidate.areas.includes(expectedArea)) {
    skipped.push({ candidate, reason: 'category-area-mismatch' });
    return;
  }

  const styles = artist.styles;
  if (styles.length === 0) {
    skipped.push({ candidate, reason: 'styles-missing' });
    return;
  }

  const keywordLabels = KEYWORD_EXCLUSIONS.filter(({ pattern }) =>
    pattern.test(`${candidate.title} ${candidate.artist}`),
  ).map(({ label }) => label);
  if (keywordLabels.length > 0) {
    candidate.flags.push(...keywordLabels);
    skipped.push({ candidate, reason: `keyword-filtered:${keywordLabels.join('/')}` });
    return;
  }

  if (site.releaseKeys.has(`${artist.id}|${candidate.titleKey}`)) {
    skipped.push({ candidate, reason: 'already-in-site' });
    return;
  }

  const neteaseSource = candidate.sources.netease;
  if (neteaseSource && site.neteaseAlbumIds.has(neteaseSource.albumId)) {
    skipped.push({ candidate, reason: 'already-in-site' });
    return;
  }

  const qqSource = candidate.sources.qq;
  if (
    qqSource &&
    ((qqSource.albumId && site.qqAlbumKeys.has(qqSource.albumId)) ||
      (qqSource.albumMid && site.qqAlbumKeys.has(qqSource.albumMid)))
  ) {
    skipped.push({ candidate, reason: 'already-in-site' });
    return;
  }

  candidate.artistId = artist.id;
  candidate.artistProfile = artist;
  candidate.category = artist.category;
  candidate.styles = styles;
  candidate.area = expectedArea;
  candidate.areaLabel = AREAS.find((area) => area.code === expectedArea)?.label ?? expectedArea;

  const key = `${artist.id}|${candidate.titleKey}`;
  const existing = candidateMap.get(key);
  if (existing) {
    mergeCandidateInfo(existing, candidate);
    return;
  }
  candidateMap.set(key, candidate);
}

function platformRecord(platform, status, extra = {}) {
  return { platform, status, ...extra };
}

function directNeteaseRecord(candidate) {
  const source = candidate.sources.netease;
  if (!source) return null;
  return platformRecord('netease', 'matched', {
    id: source.albumId,
    url: source.url,
    title: source.title,
  });
}

function directQqRecord(candidate) {
  const source = candidate.sources.qq;
  if (!source) return null;
  return platformRecord('qq', 'matched', {
    albumId: source.albumId,
    albumMid: source.albumMid,
    url: source.url,
    title: source.title,
    kind: 'album',
  });
}

function isForeign(candidate) {
  return candidate.area === 'EA' || candidate.area === 'JP';
}

function artistMatches(resultNames, candidateArtistKeys) {
  const resultKeys = resultNames.map(normalizeText).filter(Boolean);
  return candidateArtistKeys.some((candidateKey) =>
    resultKeys.some(
      (resultKey) =>
        resultKey === candidateKey ||
        resultKey.includes(candidateKey) ||
        (candidateKey.length >= 4 && candidateKey.includes(resultKey)),
    ),
  );
}

function qqSearchUrl(query) {
  return `https://y.qq.com/n/ryqq/search?w=${encodeURIComponent(query)}&t=song`;
}

function appleSearchUrl(query, region) {
  return `https://music.apple.com/${region}/search?term=${encodeURIComponent(query)}`;
}

async function searchQQSongs(candidate) {
  const query = `${candidate.artist} ${candidate.title}`.trim();
  const url =
    'https://c.y.qq.com/soso/fcgi-bin/client_search_cp?' +
    new URLSearchParams({ w: query, t: 'song', format: 'json', n: '10', p: '1' }).toString();
  await qqPacer();
  const data = await fetchJson(url, {
    label: `QQ 搜索 ${query}`,
    retries: 2,
    headers: { Referer: 'https://y.qq.com/' },
  });
  return {
    query,
    searchUrl: qqSearchUrl(query),
    songs: data?.data?.song?.list ?? [],
  };
}

async function checkQQ(candidate) {
  if (candidate.sources.qq) return directQqRecord(candidate);

  const query = `${candidate.artist} ${candidate.title}`.trim();
  try {
    const { searchUrl, songs } = await searchQQSongs(candidate);
    const titleKey = comparableTitle(candidate.title);
    const expectedSongTitle = candidate.typeRaw === 'Single' || candidate.typeRaw === '单曲';
    const match = songs.find((song) => {
      const songTitle = comparableTitle(song.songname);
      const albumTitle = comparableTitle(song.albumname);
      const titleMatch = expectedSongTitle
        ? songTitle === titleKey || albumTitle === titleKey
        : albumTitle === titleKey;
      if (!titleMatch) return false;

      const pubtime = Number(song.pubtime);
      if (Number.isFinite(pubtime) && pubtime > 0) {
        const qqDate = dateInShanghai(new Date(pubtime * 1000));
        if (qqDate !== candidate.releaseDate) return false;
      }

      const singerNames = Array.isArray(song.singer) ? song.singer.map((item) => item?.name) : [];
      return artistMatches(singerNames, candidate.artistKeys);
    });

    if (!match) {
      candidate.flags.push('QQ 未匹配');
      return platformRecord('qq', 'not-found', { searchUrl });
    }

    const directUrl = expectedSongTitle
      ? `https://y.qq.com/n/ryqq_v2/songDetail/${match.songmid}`
      : match.albumid
        ? `https://y.qq.com/n/ryqq_v2/albumDetail/${match.albumid}`
        : `https://y.qq.com/n/ryqq/albumDetail/${match.albummid}`;

    return platformRecord('qq', 'matched', {
      albumId: match.albumid ? String(match.albumid) : null,
      albumMid: match.albummid ?? null,
      kind: expectedSongTitle ? 'song' : 'album',
      title: expectedSongTitle ? match.songname : match.albumname,
      artist: (match.singer ?? []).map((item) => item?.name).filter(Boolean).join(' / '),
      url: directUrl,
      searchUrl,
    });
  } catch (error) {
    candidate.flags.push('QQ 核对失败');
    return platformRecord('qq', 'error', {
      message: error instanceof Error ? error.message : String(error),
      searchUrl: qqSearchUrl(query),
    });
  }
}

function appleRegion(area) {
  if (area === 'EA') return 'us';
  if (area === 'JP') return 'jp';
  return 'hk';
}

async function searchApple(candidate, entity, region) {
  const query = `${candidate.artist} ${candidate.title}`.trim();
  const url =
    'https://itunes.apple.com/search?' +
    new URLSearchParams({
      term: query,
      entity,
      country: region,
      limit: '10',
    }).toString();
  await applePacer();
  const data = await fetchJson(url, {
    label: `Apple 搜索 ${query} (${region}/${entity})`,
    retries: 2,
  });
  return { query, searchUrl: appleSearchUrl(query, region), results: data?.results ?? [] };
}

function findAppleMatch(results, candidate, entity) {
  const titleKey = comparableTitle(candidate.title);
  return results.find((item) => {
    const candidateTitles =
      entity === 'song' ? [item.trackName, item.collectionName] : [item.collectionName];
    const titleMatch = candidateTitles.some(
      (value) => value && comparableTitle(value) === titleKey,
    );
    return titleMatch && artistMatches([item.artistName], candidate.artistKeys);
  });
}

async function lookupAppleCN(collectionId) {
  const url =
    'https://itunes.apple.com/lookup?' +
    new URLSearchParams({ id: String(collectionId), country: 'cn' }).toString();
  await applePacer();
  const data = await fetchJson(url, { label: `Apple 中国区 lookup ${collectionId}`, retries: 2 });
  return (data?.results ?? []).find((item) => item.wrapperType === 'collection');
}

async function checkAppleSource(candidate) {
  const source = candidate.sources.apple;
  try {
    if (source.storefront === 'cn') {
      return platformRecord('apple', 'matched-cn', {
        id: source.albumId,
        region: 'cn',
        title: source.title,
        artist: candidate.artist,
        url: source.url,
        storefront: source.storefront,
      });
    }

    const cnMatch = await lookupAppleCN(source.albumId);
    if (cnMatch) {
      return platformRecord('apple', 'matched-cn', {
        id: source.albumId,
        region: 'cn',
        title: cnMatch.collectionName,
        artist: cnMatch.artistName,
        url: cnMatch.collectionViewUrl,
        storefront: source.storefront,
        regionUrl: source.url,
      });
    }

    if (candidate.area === 'ZH' && (source.storefront === 'hk' || source.storefront === 'tw')) {
      return platformRecord('apple', 'matched-region', {
        id: source.albumId,
        region: source.storefront,
        title: source.title,
        artist: candidate.artist,
        url: source.url,
        storefront: source.storefront,
      });
    }

    candidate.flags.push('Apple Music 中国区未上架');
    return platformRecord('apple', 'region-only', {
      id: source.albumId,
      region: source.storefront,
      title: source.title,
      artist: candidate.artist,
      url: source.url,
      storefront: source.storefront,
    });
  } catch (error) {
    candidate.flags.push('Apple 核对失败');
    return platformRecord('apple', 'error', {
      message: error instanceof Error ? error.message : String(error),
      url: source.url,
    });
  }
}

async function checkApple(candidate) {
  if (candidate.sources.apple) return checkAppleSource(candidate);

  const region = appleRegion(candidate.area);
  const primaryEntity = candidate.type === '单曲' ? 'song' : 'album';
  try {
    let search = await searchApple(candidate, primaryEntity, region);
    let match = findAppleMatch(search.results, candidate, primaryEntity);

    if (!match) {
      const fallbackEntity = primaryEntity === 'song' ? 'album' : 'song';
      search = await searchApple(candidate, fallbackEntity, region);
      match = findAppleMatch(search.results, candidate, fallbackEntity);
    }

    if (!match) {
      candidate.flags.push('Apple 未匹配');
      return platformRecord('apple', 'not-found', { searchUrl: search.searchUrl });
    }

    const cnMatch = await lookupAppleCN(match.collectionId);
    if (cnMatch) {
      return platformRecord('apple', 'matched-cn', {
        region: 'cn',
        title: cnMatch.collectionName,
        artist: cnMatch.artistName,
        url: cnMatch.collectionViewUrl,
        searchUrl: appleSearchUrl(search.query, 'cn'),
        regionUrl: match.collectionViewUrl,
      });
    }

    candidate.flags.push('Apple Music 中国区未上架');
    return platformRecord(
      'apple',
      candidate.area === 'ZH' ? 'matched-region' : 'region-only',
      {
        region,
        title: match.collectionName,
        artist: match.artistName,
        url: match.collectionViewUrl,
        searchUrl: appleSearchUrl(search.query, 'cn'),
      },
    );
  } catch (error) {
    candidate.flags.push('Apple 核对失败');
    return platformRecord('apple', 'error', {
      message: error instanceof Error ? error.message : String(error),
      searchUrl: appleSearchUrl(`${candidate.artist} ${candidate.title}`.trim(), 'cn'),
    });
  }
}

function findNeteaseAlbumMatch(albums, candidate, targetDate) {
  const titleKey = comparableTitle(candidate.title);
  return albums.find((album) => {
    if (comparableTitle(album.name) !== titleKey) return false;
    const albumArtistNames = [
      album.artist?.name,
      ...(Array.isArray(album.artists) ? album.artists.map((item) => item?.name) : []),
    ];
    if (!artistMatches(albumArtistNames, candidate.artistKeys)) return false;
    const timestamp = Number(album.publishTime);
    return (
      Number.isFinite(timestamp) &&
      dateInShanghai(new Date(timestamp)) === targetDate
    );
  });
}

async function checkNetease(candidate, targetDate) {
  if (candidate.sources.netease) return directNeteaseRecord(candidate);

  const query = `${candidate.artist} ${candidate.title}`.trim();
  try {
    await neteaseSearchPacer();
    const url =
      'https://music.163.com/api/cloudsearch/pc?' +
      new URLSearchParams({ s: query, type: '10', limit: '20', offset: '0' }).toString();
    const data = await fetchJson(url, {
      label: `网易云专辑搜索 ${query}`,
      retries: 2,
      headers: { Referer: 'https://music.163.com/' },
    });
    if (Number(data?.code) !== 200) {
      throw new Error(`code=${data?.code ?? 'unknown'}`);
    }
    const album = findNeteaseAlbumMatch(data?.result?.albums ?? [], candidate, targetDate);
    if (!album) {
      candidate.flags.push('网易云未匹配');
      return platformRecord('netease', 'not-found');
    }
    return platformRecord('netease', 'matched', {
      id: String(album.id),
      url: `https://music.163.com/#/album?id=${album.id}`,
      title: cleanText(album.name),
    });
  } catch (error) {
    candidate.flags.push('网易云核对失败');
    return platformRecord('netease', 'error', {
      message: error instanceof Error ? error.message : String(error),
    });
  }
}

async function fetchNeteaseAlbumDetail(albumId) {
  const endpoints = [
    `https://music.163.com/api/v1/album/${albumId}`,
    `https://music.163.com/api/album/${albumId}`,
  ];
  let lastError;

  for (const url of endpoints) {
    await neteaseDetailPacer();
    try {
      const data = await fetchJson(url, {
        label: `网易云专辑详情 ${albumId}`,
        retries: 1,
        timeoutMs: 20000,
        headers: { Referer: 'https://music.163.com/' },
      });
      const album = data?.album;
      if (Number(data?.code) !== 200 || !album) {
        throw new Error(`code=${data?.code ?? 'unknown'}`);
      }
      const songs = Array.isArray(data.songs)
        ? data.songs
        : Array.isArray(album.songs)
          ? album.songs
          : [];
      return { album, songs };
    } catch (error) {
      lastError = error;
    }
  }

  throw new Error(`网易云专辑详情失败 ${albumId}：${lastError?.message ?? lastError}`);
}

async function fetchQqAlbumDetail(albumMid) {
  await qqPacer();
  const detailData = await fetchJson('https://u.y.qq.com/cgi-bin/musicu.fcg', {
    method: 'POST',
    label: `QQ 专辑详情 ${albumMid}`,
    retries: 2,
    headers: { Referer: 'https://y.qq.com/' },
    body: {
      comm: { ct: 24, cv: 0 },
      req_0: {
        module: 'music.musichallAlbum.AlbumInfoServer',
        method: 'GetAlbumDetail',
        param: { albumMId: albumMid },
      },
    },
  });
  const detail = detailData?.req_0?.data;
  if (Number(detailData?.code) !== 0 || Number(detailData?.req_0?.code) !== 0 || !detail?.basicInfo) {
    throw new Error(`QQ 专辑详情返回异常（${detailData?.req_0?.code ?? 'unknown'}）`);
  }

  await qqPacer();
  const legacyUrl =
    'https://c.y.qq.com/v8/fcg-bin/fcg_v8_album_info_cp.fcg?' +
    new URLSearchParams({ albummid: albumMid, format: 'json', outCharset: 'utf-8' }).toString();
  const legacyData = await fetchJson(legacyUrl, {
    label: `QQ 专辑曲目 ${albumMid}`,
    retries: 2,
    headers: { Referer: 'https://y.qq.com/' },
  });
  if (Number(legacyData?.code) !== 0 || !legacyData?.data) {
    throw new Error(`QQ 专辑曲目返回异常（${legacyData?.code ?? 'unknown'}）`);
  }

  const songs = Array.isArray(legacyData.data.list) ? legacyData.data.list : [];
  return {
    basicInfo: detail.basicInfo,
    company: cleanText(detail.company?.name ?? legacyData.data.company),
    songs,
    totalSongCount: Number(legacyData.data.total_song_num) || songs.length,
  };
}

async function fetchAppleAlbumDetail(storefront, albumId) {
  const params = new URLSearchParams({
    platform: 'web',
    l: 'en-US',
    include: 'tracks',
    'fields[albums]': 'name,artistName,releaseDate,trackCount,isSingle,isCompilation,recordLabel,url',
  });
  const data = await appleApiJson(
    `/v1/catalog/${storefront}/albums/${albumId}?${params.toString()}`,
    { label: `Apple Music 专辑详情 ${storefront}/${albumId}` },
  );
  const album = data?.data?.[0];
  if (!album) {
    throw new Error(`Apple Music 专辑详情返回异常 ${storefront}/${albumId}`);
  }
  const tracks = Array.isArray(album.relationships?.tracks?.data)
    ? album.relationships.tracks.data
    : [];
  return { album, tracks };
}

function mapReleaseType(value) {
  const normalized = cleanText(value).toLowerCase();
  if (normalized === 'single' || normalized === '单曲') return '单曲';
  if (normalized === 'ep') return 'EP';
  if (normalized === 'album' || normalized === '专辑') return '专辑';
  return null;
}

function mapQqAlbumType(value) {
  const normalized = cleanText(value).toLowerCase();
  if (normalized === 'single' || normalized === '单曲') return '单曲';
  if (normalized === 'ep') return 'EP';
  if (normalized === 'album' || normalized === '专辑' || normalized === '录音室专辑') return '专辑';
  return null;
}

function buildEditorNote({ type, tracks, company, links, detailSource }) {
  const parts = [];
  parts.push(type === '单曲' ? '单曲' : `${type}，全 ${tracks.length} 首`);
  if (company) {
    const sourceLabel =
      detailSource === 'qq'
        ? 'QQ 音乐'
        : detailSource === 'apple'
          ? 'Apple Music'
          : '网易云音乐';
    parts.push(`${sourceLabel}标注发行：${company}`);
  }
  const platforms = Object.entries(PLATFORM_LABELS)
    .filter(([id]) => Boolean(links[id]))
    .map(([, label]) => label);
  if (platforms.length > 0) parts.push(`${platforms.join('、')} 可听`);
  return `${parts.join('；')}。`;
}

function linksForCandidate(candidate) {
  const links = {};
  if (candidate.netease?.status === 'matched') links.netease = candidate.netease.url;
  if (candidate.qq?.status === 'matched') links.qq = candidate.qq.url;
  if (candidate.apple?.status === 'matched-cn') {
    links.apple = candidate.apple.url;
  } else if (candidate.area === 'ZH' && candidate.apple?.status === 'matched-region') {
    links.apple = candidate.apple.url;
  }
  return links;
}

function buildMarkdownReport({
  targetDate,
  generatedAt,
  dryRun,
  sourceHitCounts,
  added,
  skipped,
  skippedByReason,
  aiSummary,
  aiLogPath,
}) {
  const lines = [];
  const totalHits = ['netease', 'qq', 'apple'].reduce(
    (sum, source) =>
      sum + Object.values(sourceHitCounts[source] ?? {}).reduce((part, count) => part + count, 0),
    0,
  );
  lines.push(`# 每日检索 · ${targetDate}`);
  lines.push('');
  lines.push(`- 生成时间：${generatedAt}`);
  lines.push('- 来源：网易云音乐新碟接口 + QQ 音乐新碟接口 + Apple Music 新发现页面');
  lines.push(`- 接口命中：${totalHits} 条（网易云 ${AREAS.map((area) => `${area.label} ${sourceHitCounts.netease[area.code] ?? 0}`).join(' / ')}；QQ ${AREAS.map((area) => `${area.label} ${sourceHitCounts.qq[area.code] ?? 0}`).join(' / ')}；Apple ${AREAS.map((area) => `${area.label} ${sourceHitCounts.apple[area.code] ?? 0}`).join(' / ')}）`);
  lines.push(`- 自动收录：${added.length} 条${dryRun ? '（dry-run，未写入）' : ''}`);
  lines.push(`- 跳过：${skipped.length} 条`);
  lines.push(
    `- AI 分类：${aiSummary.calls} 次调用（成功 ${aiSummary.successes} / 失败 ${aiSummary.failures}），${aiSummary.totalTokens} tokens，估算费用 $${aiSummary.estimatedCostUsd.toFixed(6)}`,
  );
  if (aiLogPath) lines.push(`- AI 调用日志：\`${aiLogPath}\``);
  lines.push('');
  lines.push('> 严格模式：站内已有音乐人按规则收录；新音乐人必须先有三平台直达链接，再通过 AI 分类后自动写入。');
  lines.push('');

  if (added.length > 0) {
    lines.push('## 本次自动收录');
    lines.push('');
    for (const release of added) {
      lines.push(`- ${release.artistId} — 《${release.title}》（${release.type}，${release.date}，${release.source.label}）`);
    }
    lines.push('');
  }

  if (skipped.length > 0) {
    lines.push('## 跳过统计');
    lines.push('');
    for (const [reason, count] of Object.entries(skippedByReason).sort((a, b) => b[1] - a[1])) {
      lines.push(`- ${reason}：${count}`);
    }
    lines.push('');
    lines.push('逐条原因见同名 JSON 报告。');
    lines.push('');
  }

  return lines.join('\n');
}

function skipEntry({ candidate, reason }) {
  return {
    title: candidate.title,
    artist: candidate.artist,
    area: candidate.area,
    type: candidate.type ?? candidate.typeRaw,
    sources: Object.keys(candidate.sources),
    reason,
  };
}

async function getCandidateDetail(candidate) {
  let lastError;

  if (candidate.netease?.status === 'matched' && candidate.netease.id) {
    try {
      const detail = await fetchNeteaseAlbumDetail(candidate.netease.id);
      return { source: 'netease', ...detail };
    } catch (error) {
      lastError = error;
    }
  }

  if (candidate.qq?.status === 'matched' && candidate.qq.albumMid) {
    try {
      const detail = await fetchQqAlbumDetail(candidate.qq.albumMid);
      return { source: 'qq', ...detail };
    } catch (error) {
      lastError = error;
    }
  }

  const appleSource = candidate.sources.apple;
  if (appleSource) {
    try {
      const detail = await fetchAppleAlbumDetail(appleSource.storefront, appleSource.albumId);
      return { source: 'apple', ...detail };
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError ?? new Error('没有可用的专辑详情来源');
}

function detailView(detail) {
  if (detail.source === 'netease') {
    const { album } = detail;
    const timestamp = Number(album.publishTime);
    return {
      title: cleanText(album.name),
      date: Number.isFinite(timestamp) ? dateInShanghai(new Date(timestamp)) : '',
      rawType: album.type,
      type: mapReleaseType(album.type),
      songs: detail.songs,
      expectedTrackCount: Number(album.size),
      company: cleanText(album.company),
      songName: (song) => cleanText(song?.name),
    };
  }

  if (detail.source === 'apple') {
    const attrs = detail.album.attributes ?? {};
    const parsed = parseAppleCollection(attrs);
    return {
      title: parsed.title,
      date: cleanText(attrs.releaseDate),
      rawType: parsed.type,
      type: parsed.type,
      songs: detail.tracks,
      expectedTrackCount: Number(attrs.trackCount),
      company: cleanText(attrs.recordLabel),
      songName: (song) => cleanText(song?.attributes?.name),
    };
  }

  const { basicInfo } = detail;
  return {
    title: cleanText(basicInfo.albumName),
    date: cleanText(basicInfo.publishDate),
    rawType: basicInfo.albumType,
    type: mapQqAlbumType(basicInfo.albumType),
    songs: detail.songs,
    expectedTrackCount: detail.totalSongCount,
    company: detail.company,
    songName: (song) => cleanText(song?.songname),
  };
}

const aiCalls = [];

function isDeepSeekPeak(now = new Date()) {
  const day = now.getUTCDay();
  const hour = now.getUTCHours();
  return day >= 1 && day <= 5 && ((hour >= 1 && hour < 4) || (hour >= 6 && hour < 10));
}

function optionalEnvNumber(name) {
  if (process.env[name] === undefined || process.env[name] === '') return null;
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

function aiPricingFor(now = new Date()) {
  const custom = {
    cacheHit: optionalEnvNumber('AI_PRICE_CACHE_HIT_PER_M'),
    cacheMiss: optionalEnvNumber('AI_PRICE_CACHE_MISS_PER_M'),
    output: optionalEnvNumber('AI_PRICE_OUTPUT_PER_M'),
  };
  if (Object.values(custom).every((value) => value !== null)) {
    return { ...custom, currency: 'USD', period: 'custom', source: 'env' };
  }

  const table =
    AI_PRICING[AI_MODEL] ??
    (AI_MODEL === 'deepseek-chat' ? AI_PRICING['deepseek-flash'] : null);
  if (!table) return null;
  const period = isDeepSeekPeak(now) ? 'peak' : 'offPeak';
  return {
    ...table[period],
    currency: 'USD',
    period,
    source: 'deepseek-public-price',
  };
}

function toNonNegativeNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : 0;
}

function aiUsageFromResponse(usage, pricing) {
  const inputTokens = toNonNegativeNumber(usage?.prompt_tokens ?? usage?.input_tokens);
  const outputTokens = toNonNegativeNumber(usage?.completion_tokens ?? usage?.output_tokens);
  let cacheHitTokens = toNonNegativeNumber(
    usage?.prompt_cache_hit_tokens ?? usage?.prompt_tokens_details?.cached_tokens,
  );
  cacheHitTokens = Math.min(cacheHitTokens, inputTokens);
  let cacheMissTokens = toNonNegativeNumber(usage?.prompt_cache_miss_tokens);
  if (cacheMissTokens + cacheHitTokens < inputTokens) {
    cacheMissTokens = inputTokens - cacheHitTokens;
  }
  const totalTokens =
    toNonNegativeNumber(usage?.total_tokens) || inputTokens + outputTokens;
  const estimatedCostUsd = pricing
    ? (cacheHitTokens * pricing.cacheHit +
        cacheMissTokens * pricing.cacheMiss +
        outputTokens * pricing.output) /
      1_000_000
    : null;
  return {
    available: Boolean(usage),
    inputTokens,
    cacheHitTokens,
    cacheMissTokens,
    outputTokens,
    totalTokens,
    estimatedCostUsd,
  };
}

function parseAiJsonContent(content) {
  if (content && typeof content === 'object') return content;
  if (typeof content !== 'string') return null;
  const text = content.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function normalizeStringArray(value) {
  const list = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value.split(/[,，]/)
      : [];
  return uniqueStrings(list.map((item) => cleanText(item)).filter(Boolean));
}

function fitText(value, maxChars) {
  return [...cleanText(value)].slice(0, maxChars).join('').trim();
}

function validateAiClassification(raw, candidate) {
  const category = cleanText(raw?.category);
  if (!AI_CATEGORY_IDS.has(category)) {
    return { ok: false, error: `invalid-category:${category || 'empty'}` };
  }
  const styles = normalizeStringArray(raw?.styles)
    .filter((style) => AI_STYLE_IDS.has(style))
    .slice(0, 3);
  if (styles.length === 0) {
    return { ok: false, error: 'invalid-styles' };
  }
  const shortName = fitText(raw?.shortName || candidate.artist, 30) || candidate.artist;
  let tags = normalizeStringArray(raw?.tags).slice(0, 4);
  if (tags.length === 0) {
    tags = uniqueStrings(styles.map((style) => AI_STYLE_LABELS[style])).slice(0, 4);
  }
  const bio =
    fitText(raw?.bio, 160) ||
    `自动收录的${AI_CATEGORY_DESCRIPTIONS[category]}，风格：${styles
      .map((style) => AI_STYLE_LABELS[style])
      .join('、')}。`;
  return {
    ok: true,
    value: { category, styles, shortName, tags, bio },
  };
}

function buildAiCandidatePayload(candidate) {
  return {
    artist: candidate.artist,
    releaseTitle: candidate.title,
    releaseType: candidate.type,
    releaseDate: candidate.releaseDate,
    sourceAreas: candidate.areas,
    sourcePlatforms: Object.keys(candidate.sources),
    appleStorefront: candidate.sources.apple?.storefront ?? null,
    company: candidate.company || '',
    trackCount: candidate.tracks?.length ?? 0,
    tracks: (candidate.tracks ?? []).slice(0, 30),
  };
}

function categoryToArtistKind(category) {
  return ['band', 'western-band', 'japanese-band'].includes(category) ? 'band' : 'solo';
}

function categoryToGender(category) {
  if (['mandarin-male', 'cantonese-male'].includes(category)) return 'male';
  if (['mandarin-female', 'cantonese-female'].includes(category)) return 'female';
  return undefined;
}

function buildAutoArtistProfile(candidate, classification, site) {
  const hash = createHash('sha1').update(normalizeText(candidate.artist)).digest('hex');
  let id = `auto-${hash.slice(0, 12)}`;
  let collision = 1;
  while (site.artistProfiles.has(id)) {
    id = `auto-${hash.slice(0, 12)}-${collision}`;
    collision += 1;
  }
  let shortName = classification.shortName || candidate.artist;
  const existingAliases = site.artistsByAlias.get(normalizeText(shortName)) ?? [];
  if (existingAliases.length > 0) shortName = candidate.artist;
  const firstCharacter = [...shortName].find((char) => /[\p{L}\p{N}]/u.test(char)) ?? '新';
  const gender = categoryToGender(classification.category);
  const profile = {
    id,
    name: candidate.artist,
    shortName,
    kind: categoryToArtistKind(classification.category),
    ...(gender ? { gender } : {}),
    tags: classification.tags,
    bio: classification.bio,
    mark: firstCharacter,
    palette: PALETTE_NAMES[parseInt(hash.slice(0, 2), 16) % PALETTE_NAMES.length],
    motif: MOTIF_NAMES[parseInt(hash.slice(2, 4), 16) % MOTIF_NAMES.length],
  };
  return profile;
}

async function classifyNewArtist(candidate, targetDate) {
  const messages = [
    { role: 'system', content: AI_SYSTEM_PROMPT },
    { role: 'user', content: JSON.stringify(buildAiCandidatePayload(candidate)) },
  ];
  const body = {
    model: AI_MODEL,
    messages,
    response_format: { type: 'json_object' },
    max_tokens: AI_MAX_TOKENS,
    stream: false,
  };
  if (/deepseek/i.test(AI_MODEL) || /deepseek/i.test(AI_BASE_URL)) {
    body.thinking = { type: 'disabled' };
    body.temperature = 0.2;
  }

  const maxAttempts = Math.max(1, Math.floor(AI_MAX_ATTEMPTS));
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    if (AI_MAX_CALLS > 0 && aiCalls.length >= AI_MAX_CALLS) {
      return { ok: false, reason: 'ai-call-limit' };
    }

    const startedAt = Date.now();
    const callTime = new Date();
    const pricing = aiPricingFor(callTime);
    const record = {
      timestamp: callTime.toISOString(),
      targetDate,
      stage: 'new-artist-classification',
      artist: candidate.artist,
      releaseTitle: candidate.title,
      releaseType: candidate.type,
      attempt,
      model: AI_MODEL,
      endpointHost: new URL(AI_ENDPOINT).host,
      pricing,
      estimatedCostUsd: null,
      success: false,
    };
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30_000);

    try {
      const response = await fetch(AI_ENDPOINT, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${AI_API_KEY}`,
          'Content-Type': 'application/json',
          'User-Agent': USER_AGENT,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      clearTimeout(timer);
      const rawText = await response.text();
      let data = null;
      try {
        data = JSON.parse(rawText);
      } catch {
        data = null;
      }
      const usage = aiUsageFromResponse(data?.usage, pricing);
      record.httpStatus = response.status;
      record.durationMs = Date.now() - startedAt;
      record.requestId = data?.id ?? null;
      record.responseModel = data?.model ?? null;
      record.usageAvailable = usage.available;
      record.usage = {
        inputTokens: usage.inputTokens,
        cacheHitTokens: usage.cacheHitTokens,
        cacheMissTokens: usage.cacheMissTokens,
        outputTokens: usage.outputTokens,
        totalTokens: usage.totalTokens,
      };
      record.estimatedCostUsd = usage.estimatedCostUsd;

      if (!response.ok) {
        record.error = `HTTP ${response.status}: ${fitText(
          data?.error?.message ?? rawText,
          300,
        )}`;
        aiCalls.push(record);
        if (response.status >= 400 && response.status < 500 && response.status !== 429) break;
        if (attempt < maxAttempts) {
          await sleep(1000 * attempt);
          continue;
        }
        break;
      }

      const content = data?.choices?.[0]?.message?.content;
      const parsed = parseAiJsonContent(content);
      if (!parsed) {
        record.error = 'AI 返回内容不是合法 JSON';
        aiCalls.push(record);
        break;
      }
      const validated = validateAiClassification(parsed, candidate);
      if (!validated.ok) {
        record.error = validated.error;
        aiCalls.push(record);
        break;
      }
      record.success = true;
      record.classification = validated.value;
      aiCalls.push(record);
      return { ok: true, classification: validated.value };
    } catch (error) {
      clearTimeout(timer);
      record.durationMs = Date.now() - startedAt;
      record.error = fitText(error instanceof Error ? error.message : String(error), 300);
      record.usage = {
        inputTokens: 0,
        cacheHitTokens: 0,
        cacheMissTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
      };
      aiCalls.push(record);
      if (attempt < maxAttempts) {
        await sleep(1000 * attempt);
        continue;
      }
    }
  }

  return { ok: false, reason: 'ai-classification-failed' };
}

function summarizeAiCalls() {
  return {
    enabled: AI_ENABLED,
    model: AI_MODEL,
    calls: aiCalls.length,
    successes: aiCalls.filter((call) => call.success).length,
    failures: aiCalls.filter((call) => !call.success).length,
    inputTokens: aiCalls.reduce((sum, call) => sum + (call.usage?.inputTokens ?? 0), 0),
    cacheHitTokens: aiCalls.reduce((sum, call) => sum + (call.usage?.cacheHitTokens ?? 0), 0),
    cacheMissTokens: aiCalls.reduce((sum, call) => sum + (call.usage?.cacheMissTokens ?? 0), 0),
    outputTokens: aiCalls.reduce((sum, call) => sum + (call.usage?.outputTokens ?? 0), 0),
    totalTokens: aiCalls.reduce((sum, call) => sum + (call.usage?.totalTokens ?? 0), 0),
    estimatedCostUsd: aiCalls.reduce(
      (sum, call) => sum + (call.estimatedCostUsd ?? 0),
      0,
    ),
  };
}

async function main() {
  const { targetDate, dryRun } = parseArgs(process.argv.slice(2));
  if (!AI_ENABLED) {
    throw new Error(
      '未配置 DEEPSEEK_API_KEY 或 AI_API_KEY；当前版本要求新艺人经过 AI 分类，不再静默跳过。',
    );
  }
  const site = loadSiteData();
  const generatedAt = new Date().toISOString();
  const sourceHitCounts = {
    netease: { ZH: 0, EA: 0, JP: 0 },
    qq: { ZH: 0, EA: 0, JP: 0 },
    apple: { ZH: 0, EA: 0, JP: 0 },
  };
  const skipped = [];
  const candidateMap = new Map();

  for (const area of AREAS) {
    const albums = await fetchNeteaseNewAlbums(area.code);
    const hits = albums.filter((album) => {
      const timestamp = Number(album.publishTime);
      return Number.isFinite(timestamp) && dateInShanghai(new Date(timestamp)) === targetDate;
    });
    sourceHitCounts.netease[area.code] += hits.length;
    for (const album of hits) {
      prepareCandidate(makeNeteaseCandidate(album, area), site, candidateMap, skipped);
    }
  }

  for (const qqArea of QQ_AREAS) {
    const hits = await fetchQqNewAlbumsForDate(qqArea.id, targetDate);
    sourceHitCounts.qq[qqArea.code] += hits.length;
    const area = AREAS.find((item) => item.code === qqArea.code);
    if (!area) continue;
    for (const album of hits) {
      prepareCandidate(makeQqCandidate(album, area), site, candidateMap, skipped);
    }
  }

  for (const storefront of APPLE_STOREFRONTS) {
    const grouping = await fetchAppleEditorialGrouping(storefront.storefront);
    const appleSeen = new Set();
    const hits = collectAppleAlbumHits(grouping, targetDate, appleSeen);
    for (const roomId of collectAppleRoomIds(grouping)) {
      const room = await fetchAppleEditorialRoom(storefront.storefront, roomId);
      hits.push(...collectAppleRoomAlbumHits(room, targetDate, appleSeen));
    }
    sourceHitCounts.apple[storefront.code] += hits.length;
    const area = AREAS.find((item) => item.code === storefront.code);
    if (!area) continue;
    for (const item of hits) {
      prepareCandidate(makeAppleCandidate(item, storefront, area), site, candidateMap, skipped);
    }
  }

  const ready = [];

  for (const candidate of candidateMap.values()) {
    if (
      candidate.isNewArtist &&
      Object.keys(candidate.sources).length < NEW_ARTIST_MIN_SOURCE_PLATFORMS
    ) {
      skipped.push({ candidate, reason: 'new-artist-source-coverage' });
      continue;
    }

    candidate.netease = candidate.sources.netease
      ? directNeteaseRecord(candidate)
      : await checkNetease(candidate, targetDate);
    candidate.qq = candidate.sources.qq ? directQqRecord(candidate) : await checkQQ(candidate);

    if (
      candidate.artistId &&
      site.releaseKeys.has(`${candidate.artistId}|${candidate.titleKey}`)
    ) {
      skipped.push({ candidate, reason: 'already-in-site' });
      continue;
    }
    if (candidate.netease?.status === 'matched' && candidate.netease.id) {
      if (site.neteaseAlbumIds.has(candidate.netease.id)) {
        skipped.push({ candidate, reason: 'already-in-site' });
        continue;
      }
    }
    if (candidate.qq?.status === 'matched') {
      if (
        (candidate.qq.albumId && site.qqAlbumKeys.has(candidate.qq.albumId)) ||
        (candidate.qq.albumMid && site.qqAlbumKeys.has(candidate.qq.albumMid))
      ) {
        skipped.push({ candidate, reason: 'already-in-site' });
        continue;
      }
    }

    if (!candidate.isNewArtist && isForeign(candidate)) {
      if (candidate.netease?.status !== 'matched') {
        skipped.push({ candidate, reason: 'netease-missing' });
        continue;
      }
      if (candidate.qq?.status !== 'matched') {
        skipped.push({ candidate, reason: 'qq-missing' });
        continue;
      }
    }

    let detail;
    try {
      detail = await getCandidateDetail(candidate);
    } catch (error) {
      skipped.push({ candidate, reason: 'detail-failed' });
      continue;
    }

    const view = detailView(detail);
    if (normalizeText(view.title) !== candidate.titleKey) {
      skipped.push({ candidate, reason: 'title-mismatch' });
      continue;
    }
    if (view.date !== targetDate) {
      skipped.push({ candidate, reason: 'date-mismatch' });
      continue;
    }
    if (!view.type) {
      skipped.push({ candidate, reason: 'type-unsupported' });
      continue;
    }

    if (view.songs.length === 0) {
      skipped.push({ candidate, reason: 'tracklist-incomplete' });
      continue;
    }
    if (
      view.type !== '单曲' &&
      Number.isFinite(view.expectedTrackCount) &&
      view.expectedTrackCount > 0 &&
      view.songs.length < view.expectedTrackCount
    ) {
      skipped.push({ candidate, reason: 'tracklist-incomplete' });
      continue;
    }

    const tracks =
      view.type === '单曲'
        ? []
        : view.songs.map((song) => view.songName(song)).filter(Boolean);
    if (view.type !== '单曲' && tracks.length === 0) {
      skipped.push({ candidate, reason: 'tracklist-incomplete' });
      continue;
    }

    if (
      candidate.artistId &&
      site.releaseKeys.has(`${candidate.artistId}|${normalizeText(view.title)}`)
    ) {
      skipped.push({ candidate, reason: 'already-in-site' });
      continue;
    }

    candidate.title = view.title;
    candidate.titleKey = normalizeText(view.title);
    candidate.type = view.type;
    candidate.tracks = tracks;
    candidate.company = view.company || candidate.company;
    candidate.detailSource = detail.source;
    candidate.apple = await checkApple(candidate);

    if (candidate.isNewArtist) {
      if (candidate.netease?.status !== 'matched') {
        skipped.push({ candidate, reason: 'netease-missing' });
        continue;
      }
      if (candidate.qq?.status !== 'matched') {
        skipped.push({ candidate, reason: 'qq-missing' });
        continue;
      }
      if (candidate.apple?.status !== 'matched-cn') {
        skipped.push({ candidate, reason: 'apple-cn-missing' });
        continue;
      }
    } else if (isForeign(candidate)) {
      if (candidate.qq?.status !== 'matched') {
        skipped.push({ candidate, reason: 'qq-missing' });
        continue;
      }
      if (candidate.apple?.status !== 'matched-cn') {
        skipped.push({ candidate, reason: 'apple-cn-missing' });
        continue;
      }
    }

    const availableLinks = linksForCandidate(candidate);
    if (Object.keys(availableLinks).length === 0) {
      skipped.push({ candidate, reason: 'no-platform-link' });
      continue;
    }

    ready.push(candidate);
  }

  const selected = [];
  const groups = new Map();

  for (const candidate of ready) {
    const key = `${candidate.isNewArtist ? `new:${normalizeText(candidate.artist)}` : candidate.artistId}|${candidate.releaseDate}`;
    const list = groups.get(key) ?? [];
    list.push(candidate);
    groups.set(key, list);
  }

  for (const group of groups.values()) {
    const topRank = Math.max(...group.map((candidate) => TYPE_RANK[candidate.type] ?? 0));
    const top = group.filter((candidate) => (TYPE_RANK[candidate.type] ?? 0) === topRank);
    if (top.length !== 1) {
      for (const candidate of group) {
        skipped.push({ candidate, reason: 'same-day-ambiguous' });
      }
      continue;
    }

    const winner = top[0];
    selected.push(winner);
    for (const candidate of group) {
      if (candidate === winner) continue;
      skipped.push({ candidate, reason: 'same-day-lower-priority' });
    }
  }

  const resolvedSelected = [];
  const newAutoArtists = [];

  for (const candidate of selected) {
    if (candidate.isNewArtist) {
      const result = await classifyNewArtist(candidate, targetDate);
      if (!result.ok) {
        skipped.push({ candidate, reason: result.reason });
        continue;
      }
      const { classification } = result;
      candidate.category = classification.category;
      candidate.styles = classification.styles;
      candidate.area = CATEGORY_AREA[classification.category] ?? candidate.area;
      candidate.areaLabel =
        AREAS.find((area) => area.code === candidate.area)?.label ?? candidate.area;
      const profile = buildAutoArtistProfile(candidate, classification, site);
      candidate.artistId = profile.id;
      candidate.artistProfile = profile;
      newAutoArtists.push(profile);
      for (const alias of [profile.name, profile.shortName]) {
        const key = normalizeText(alias);
        if (!key) continue;
        const list = site.artistsByAlias.get(key) ?? [];
        list.push({
          id: profile.id,
          name: profile.name,
          names: [profile.name, profile.shortName],
          isAuto: true,
        });
        site.artistsByAlias.set(key, list);
      }
      site.artistProfiles.set(profile.id, {
        ...profile,
        category: candidate.category,
        styles: candidate.styles,
      });
    }
    resolvedSelected.push(candidate);
  }

  const added = resolvedSelected.map((candidate) => {
    const links = linksForCandidate(candidate);
    const neteaseId = candidate.netease?.status === 'matched' ? candidate.netease.id : null;
    const qqId = candidate.qq?.status === 'matched' ? candidate.qq.albumId : null;
    const appleId =
      candidate.apple?.status === 'matched'
        ? candidate.apple.id
        : candidate.sources.apple?.albumId;
    const source =
      candidate.detailSource === 'qq'
        ? {
            label: 'QQ 音乐 · 自动检索',
            url: candidate.qq.url,
          }
        : candidate.detailSource === 'apple'
          ? {
              label: 'Apple Music · 自动检索',
              url: candidate.apple.url,
            }
          : {
              label: '网易云音乐 · 自动检索',
              url: candidate.netease.url,
            };

    return {
      id: neteaseId ? `auto-${neteaseId}` : qqId ? `auto-qq-${qqId}` : `auto-apple-${appleId}`,
      artistId: candidate.artistId,
      title: candidate.title,
      type: candidate.type,
      date: candidate.releaseDate,
      category: candidate.category,
      styles: candidate.styles,
      editorNote: buildEditorNote({
        type: candidate.type,
        tracks: candidate.tracks,
        company: candidate.company,
        links,
        detailSource: candidate.detailSource,
      }),
      ...(candidate.type === '单曲' ? {} : { tracks: candidate.tracks }),
      source,
      links,
    };
  });

  if (added.length > 0) {
    const existingIds = new Set(site.autoFile.releases.map((release) => release.id));
    const nextReleases = [
      ...site.autoFile.releases,
      ...added.filter((release) => !existingIds.has(release.id)),
    ].sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title, 'zh-CN'));

    if (!dryRun) {
      fs.writeFileSync(
        AUTO_RELEASES_FILE,
        `${JSON.stringify({ version: 1, releases: nextReleases }, null, 2)}\n`,
      );
    }
  }

  if (newAutoArtists.length > 0) {
    const autoArtistsFile = readAutoArtistsFile();
    const existingIds = new Set(autoArtistsFile.artists.map((artist) => artist.id));
    const nextArtists = [
      ...autoArtistsFile.artists,
      ...newAutoArtists.filter((artist) => !existingIds.has(artist.id)),
    ];
    if (!dryRun) {
      fs.writeFileSync(
        AUTO_ARTISTS_FILE,
        `${JSON.stringify({ version: 1, artists: nextArtists }, null, 2)}\n`,
      );
    }
  }

  const skippedByReason = {};
  for (const entry of skipped) {
    skippedByReason[entry.reason] = (skippedByReason[entry.reason] ?? 0) + 1;
  }

  const aiSummary = summarizeAiCalls();
  const report = {
    date: targetDate,
    generatedAt,
    dryRun,
    source: 'NetEase new albums + QQ Music new albums + Apple Music New page',
    summary: {
      sourceHitCounts,
      added: added.length,
      skipped: skipped.length,
      skippedByReason,
      ai: aiSummary,
    },
    added,
    addedArtists: newAutoArtists,
    aiCalls,
    skipped: skipped.map(skipEntry),
  };

  fs.mkdirSync(REPORTS_DIR, { recursive: true });
  const reportBase = path.join(REPORTS_DIR, targetDate);
  const aiLogFilePath = path.join(REPORTS_DIR, `${targetDate}-ai-calls.jsonl`);
  const aiLogPath = aiCalls.length > 0 ? aiLogFilePath : null;
  if (aiLogPath) {
    fs.writeFileSync(
      aiLogPath,
      `${aiCalls.map((call) => JSON.stringify(call)).join('\n')}\n`,
    );
  } else if (fs.existsSync(aiLogFilePath)) {
    fs.unlinkSync(aiLogFilePath);
  }
  fs.writeFileSync(`${reportBase}.json`, `${JSON.stringify(report, null, 2)}\n`);
  fs.writeFileSync(
    `${reportBase}.md`,
    buildMarkdownReport({
      targetDate,
      generatedAt,
      dryRun,
      sourceHitCounts,
      added,
      skipped,
      skippedByReason,
      aiSummary,
      aiLogPath: aiLogPath ? path.relative(ROOT, aiLogPath) : null,
    }),
  );

  setOutput('date', targetDate);
  setOutput('added_count', String(added.length));
  if (dryRun) setOutput('dry_run', '1');
  appendSummary(
    `## 每日检索 · ${targetDate}\n\n- 自动收录：${added.length}${dryRun ? '（dry-run）' : ''}\n- 跳过：${skipped.length}\n- AI 调用：${aiSummary.calls}，${aiSummary.totalTokens} tokens，估算 $${aiSummary.estimatedCostUsd.toFixed(6)}\n- 报告：\`reports/daily/${targetDate}.json\`\n`,
  );

  console.log(`日期：${targetDate}`);
  console.log(
    `接口命中：网易云 ${JSON.stringify(sourceHitCounts.netease)}；QQ ${JSON.stringify(sourceHitCounts.qq)}；Apple ${JSON.stringify(sourceHitCounts.apple)}`,
  );
  console.log(`自动收录：${added.length}；跳过：${skipped.length}`);
  console.log(
    `AI 分类：${aiSummary.calls} 次调用，${aiSummary.totalTokens} tokens，估算 $${aiSummary.estimatedCostUsd.toFixed(6)}${aiLogPath ? `；日志 ${path.relative(ROOT, aiLogPath)}` : ''}`,
  );
  console.log(`报告：${path.relative(ROOT, reportBase)}.md / .json`);
  if (added.length > 0) {
    console.log(
      `自动收录：${added.map((release) => `${release.artistId}《${release.title}》（${release.source.label}）`).join('、')}`,
    );
  }
}

main().catch((error) => {
  console.error(`[daily-discovery] ${error instanceof Error ? error.stack ?? error.message : String(error)}`);
  process.exitCode = 1;
});
