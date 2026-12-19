import fs from 'node:fs';
import path from 'node:path';

const issueDir = path.resolve('src/data/issues');
const autoFile = path.resolve('src/data/auto-releases.json');
const autoArtistsFile = path.resolve('src/data/auto-artists.json');
const artistsSource = fs.readFileSync('src/data/artists.ts', 'utf8');
const tokensSource = fs.readFileSync('src/data/tokens.ts', 'utf8');

const foreignCategories = new Set([
  'western-band',
  'western-solo',
  'japanese-band',
  'japanese-solo',
]);
const platforms = ['netease', 'qq', 'apple'];
const validTypes = new Set(['单曲', 'EP', '专辑']);
const validStyles = readArraySet(tokensSource, 'STYLE_ORDER');
const validCategories = readArraySet(tokensSource, 'CATEGORY_ORDER');
const manualArtistIds = new Set(
  [...artistsSource.matchAll(/id: '([^']+)'/g)].map((match) => match[1]),
);
const artistIds = new Set(manualArtistIds);
const autoArtistIds = new Set();
const neteaseAlbumIds = readNeteaseAlbumIds(tokensSource);
const validPalettes = new Set([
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
]);
const validMotifs = new Set(['rings', 'stripes', 'waves', 'grid', 'sun', 'blocks', 'type', 'arch']);

const counts = new Map();
const problems = [];
const seenIds = new Set();
let releases = 0;
let manualReleases = 0;
let autoReleases = 0;
let foreignReleases = 0;
let autoArtists = 0;

function readArraySet(source, name) {
  const start = source.indexOf(`export const ${name}`);
  if (start < 0) return new Set();
  const open = source.indexOf('[', start);
  const close = source.indexOf('];', open);
  if (open < 0 || close < 0) return new Set();
  return new Set(
    [...source.slice(open, close).matchAll(/'([^']+)'/g)].map((match) => match[1]),
  );
}

function readNeteaseAlbumIds(source) {
  const start = source.indexOf('export const NETEASE_ALBUM_IDS');
  if (start < 0) return new Map();
  const open = source.indexOf('{', start);
  const close = source.indexOf('\n};', open);
  const map = new Map();
  for (const match of source.slice(open, close).matchAll(/'([^']+)': '(\d+)'/g)) {
    map.set(match[1], match[2]);
  }
  return map;
}

function loadAutoArtists() {
  if (!fs.existsSync(autoArtistsFile)) return;
  const parsed = JSON.parse(fs.readFileSync(autoArtistsFile, 'utf8'));
  if (!parsed || !Array.isArray(parsed.artists)) {
    problems.push('自动音乐人: auto-artists.json 格式异常');
    return;
  }
  const knownNames = new Map();
  for (const artist of parsed.artists) {
    const id = String(artist?.id ?? '');
    const name = String(artist?.name ?? '');
    const shortName = String(artist?.shortName ?? '');
    const label = `自动音乐人 ${id || '(unknown)'}`;
    autoArtists += 1;
    if (!id) problems.push(`${label}: 缺少 id`);
    else if (manualArtistIds.has(id) || artistIds.has(id)) {
      problems.push(`${label}: 音乐人 id 重复`);
    } else {
      artistIds.add(id);
      autoArtistIds.add(id);
    }
    if (!name) problems.push(`${label}: 缺少 name`);
    if (!shortName) problems.push(`${label}: 缺少 shortName`);
    if (!name) continue;
    for (const alias of [name, shortName]) {
      const key = alias.trim().toLowerCase();
      if (!key) continue;
      const previous = knownNames.get(key);
      if (previous && previous !== id) {
        problems.push(`${label}: 与 ${previous} 的音乐人名称重复`);
      }
      knownNames.set(key, id);
    }
    if (!['band', 'solo'].includes(artist?.kind)) {
      problems.push(`${label}: kind 无效（${artist?.kind ?? '空'}）`);
    }
    if (artist?.gender && !['male', 'female', 'nonbinary'].includes(artist.gender)) {
      problems.push(`${label}: gender 无效（${artist.gender}）`);
    }
    if (!Array.isArray(artist?.tags) || artist.tags.length === 0) {
      problems.push(`${label}: 缺少 tags`);
    }
    if (!artist?.bio) problems.push(`${label}: 缺少 bio`);
    if (!artist?.mark) problems.push(`${label}: 缺少 mark`);
    if (!validPalettes.has(artist?.palette)) {
      problems.push(`${label}: palette 无效（${artist?.palette ?? '空'}）`);
    }
    if (!validMotifs.has(artist?.motif)) {
      problems.push(`${label}: motif 无效（${artist?.motif ?? '空'}）`);
    }
  }
}

loadAutoArtists();

function recordRelease({
  source,
  id,
  artistId,
  title,
  type,
  date,
  category,
  styles,
  editorNote,
  linkPlatforms,
}) {
  releases += 1;
  if (source === 'manual') manualReleases += 1;
  else autoReleases += 1;

  const label = `${source === 'manual' ? '手动数据' : '自动数据'} ${id || '(unknown)'}`;

  if (!id) problems.push(`${label}: 缺少 id`);
  else if (seenIds.has(id)) problems.push(`${label}: 作品 id 重复`);
  else seenIds.add(id);

  if (!artistId || !artistIds.has(artistId)) problems.push(`${label}: 音乐人不存在（${artistId || '空'}）`);
  if (!title) problems.push(`${label}: 缺少标题`);
  if (!validTypes.has(type)) problems.push(`${label}: 类型无效（${type || '空'}）`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) problems.push(`${label}: 日期无效（${date || '空'}）`);
  if (!validCategories.has(category)) problems.push(`${label}: 分类无效（${category || '空'}）`);
  if (!editorNote) problems.push(`${label}: 缺少编辑短评`);
  if (!styles || styles.length === 0) problems.push(`${label}: 缺少风格标签`);
  for (const style of styles ?? []) {
    if (!validStyles.has(style)) problems.push(`${label}: 风格无效（${style}）`);
  }

  if (foreignCategories.has(category)) {
    foreignReleases += 1;
    for (const platform of platforms) {
      if (!linkPlatforms.has(platform)) {
        problems.push(`${label}: 外语作品缺少 ${platform} 直达音源`);
      }
    }
    for (const style of styles ?? []) {
      counts.set(style, (counts.get(style) ?? 0) + 1);
    }
  }
}

for (const file of fs.readdirSync(issueDir).filter((name) => name.endsWith('.ts')).sort()) {
  const source = fs.readFileSync(path.join(issueDir, file), 'utf8');
  for (const match of source.matchAll(/\n    \{\n([\s\S]*?)\n    \},/g)) {
    const block = match[1];
    const id = block.match(/^      id: '([^']+)',/m)?.[1] ?? '';
    const artistId = block.match(/^      artistId: '([^']+)',/m)?.[1] ?? '';
    const titleMatch = block.match(
      /\n      title: (?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")/,
    );
    const title = titleMatch ? (titleMatch[1] ?? titleMatch[2]).replace(/\\(['"])/g, '$1') : '';
    const type = block.match(/^      type: '([^']+)',/m)?.[1] ?? '';
    const date = block.match(/^      date: '([^']+)',/m)?.[1] ?? '';
    const category = block.match(/^      category: '([^']+)',/m)?.[1] ?? '';
    const styleMatch = block.match(/^      styles: \[([^\]]*)\],/m);
    const styles = styleMatch
      ? [...styleMatch[1].matchAll(/'([^']+)'/g)].map((item) => item[1])
      : [];
    const editorNoteMatch = block.match(
      /^      editorNote:\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")/m,
    );
    const editorNote = editorNoteMatch
      ? (editorNoteMatch[1] ?? editorNoteMatch[2]).replace(/\\(['"])/g, '$1')
      : '';
    const linkBlock = block.match(/\n      links: \{([\s\S]*?)\n      \},/)?.[1] ?? '';
    const linkPlatforms = new Set(
      [...linkBlock.matchAll(/\b(netease|qq|apple):/g)].map((item) => item[1]),
    );
    if (neteaseAlbumIds.has(id)) linkPlatforms.add('netease');

    recordRelease({
      source: 'manual',
      id,
      artistId,
      title,
      type,
      date,
      category,
      styles,
      editorNote,
      linkPlatforms,
    });
  }
}

if (fs.existsSync(autoFile)) {
  const parsed = JSON.parse(fs.readFileSync(autoFile, 'utf8'));
  if (!parsed || !Array.isArray(parsed.releases)) {
    problems.push('自动数据: auto-releases.json 格式异常');
  } else {
    for (const release of parsed.releases) {
      const links = release?.links ?? {};
      recordRelease({
        source: 'auto',
        id: String(release?.id ?? ''),
        artistId: String(release?.artistId ?? ''),
        title: String(release?.title ?? ''),
        type: String(release?.type ?? ''),
        date: String(release?.date ?? ''),
        category: String(release?.category ?? ''),
        styles: Array.isArray(release?.styles) ? release.styles : [],
        editorNote: String(release?.editorNote ?? ''),
        linkPlatforms: new Set(Object.keys(links).filter((key) => Boolean(links[key]))),
      });
    }
  }
}

const autoReleaseArtistIds = new Set();
if (fs.existsSync(autoFile)) {
  try {
    const parsed = JSON.parse(fs.readFileSync(autoFile, 'utf8'));
    for (const release of parsed?.releases ?? []) {
      if (release?.artistId) autoReleaseArtistIds.add(String(release.artistId));
    }
  } catch {
    // 格式异常已在上方记录
  }
}
for (const artistId of autoArtistIds) {
  if (!autoReleaseArtistIds.has(artistId)) {
    problems.push(`自动音乐人 ${artistId}: 没有对应的自动作品`);
  }
}

console.log(
  `数据检查：${releases} 条作品（手动 ${manualReleases} / 自动 ${autoReleases}），音乐人 手动 ${manualArtistIds.size} / 自动 ${autoArtists}，欧美 / 日语 ${foreignReleases} 条；外语风格用量 ${[
    ...counts.entries(),
  ]
    .map(([style, count]) => `${style}=${count}`)
    .join('、')}`,
);

if (problems.length > 0) {
  console.error(`\n数据检查失败：\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
