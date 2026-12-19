import type { Artist, CategoryId, Issue, PlatformId, Release, StyleId } from './types';
import { ARTISTS as MANUAL_ARTISTS } from './artists';
import autoArtistsData from './auto-artists.json';
import { CATEGORY_ORDER, STYLE_ORDER } from './tokens';
import { issue as issue2026_08 } from './issues/2026-08';
import { issue as issue2026_09 } from './issues/2026-09';
import { issue as issue2026_10 } from './issues/2026-10';
import { issue as issue2026_11 } from './issues/2026-11';
import { issue as issue2026_12 } from './issues/2026-12';
import autoReleasesData from './auto-releases.json';
import { TRACKLISTS } from './tracklists';

export type {
  Artist,
  ArtistKind,
  Category,
  CategoryId,
  Gender,
  Issue,
  MotifName,
  PaletteName,
  Platform,
  PlatformId,
  Release,
  ReleaseType,
  SourceLink,
  Style,
  StyleId,
} from './types';

export {
  CATEGORY_BY_ID,
  CATEGORY_ORDER,
  NETEASE_ALBUM_IDS,
  PALETTES,
  PLATFORMS,
  PLATFORM_BY_ID,
  SITE,
  STYLE_BY_ID,
  STYLE_ORDER,
} from './tokens';

const ISSUE_SOURCES: Issue[] = [
  issue2026_08,
  issue2026_09,
  issue2026_10,
  issue2026_11,
  issue2026_12,
];

interface AutoReleasesFile {
  version: number;
  releases: Release[];
}

interface AutoArtistsFile {
  version: number;
  artists: Artist[];
}

const AUTO_ARTISTS = (autoArtistsData as unknown as AutoArtistsFile).artists;
const ARTISTS: Artist[] = [...MANUAL_ARTISTS, ...AUTO_ARTISTS];

const AUTO_RELEASES = (autoReleasesData as unknown as AutoReleasesFile).releases;

function withTracklist(release: Release): Release {
  const tracklist = TRACKLISTS[release.id];
  return tracklist
    ? { ...release, tracks: tracklist.tracks, tracklistNote: tracklist.note }
    : release;
}

/**
 * Attach tracklists and merge the generated daily releases into the monthly
 * issue list. The editorial issues stay the source of truth for their months;
 * auto-only months get the next issue number in chronological order.
 */
function buildIssues(): Issue[] {
  const issueByMonth = new Map<string, Issue>();

  for (const issue of ISSUE_SOURCES) {
    issueByMonth.set(issue.month, {
      ...issue,
      releases: issue.releases.map(withTracklist),
    });
  }

  for (const release of AUTO_RELEASES) {
    const month = release.date.slice(0, 7);
    let issue = issueByMonth.get(month);
    if (!issue) {
      issue = { month, number: 0, dataDate: release.date, releases: [] };
      issueByMonth.set(month, issue);
    }
    issue.releases.push(withTracklist(release));
    if (release.date > issue.dataDate) issue.dataDate = release.date;
  }

  const issues = [...issueByMonth.values()].sort((a, b) => a.month.localeCompare(b.month));
  let nextNumber = Math.max(...ISSUE_SOURCES.map((issue) => issue.number)) + 1;

  for (const issue of issues) {
    if (issue.number === 0) issue.number = nextNumber;
    if (issue.number === nextNumber) nextNumber += 1;
    issue.releases.sort((a, b) => b.date.localeCompare(a.date));
  }

  return issues;
}

const ISSUES: Issue[] = buildIssues();

export const CURRENT_ISSUE: Issue = ISSUES[ISSUES.length - 1];
export const ARCHIVE_ISSUES: Issue[] = ISSUES.slice(0, -1).reverse();
export const ISSUE_BY_MONTH = new Map(ISSUES.map((issue) => [issue.month, issue]));

export const RELEASES: Release[] = ISSUES.flatMap((issue) => issue.releases).sort((a, b) =>
  b.date.localeCompare(a.date),
);

export const ARTIST_BY_ID = new Map(ARTISTS.map((artist) => [artist.id, artist]));
export const RELEASE_BY_ID = new Map(RELEASES.map((release) => [release.id, release]));

const ARTISTS_WITH_RELEASES: Artist[] = ARTISTS.filter((artist) =>
  RELEASES.some((release) => release.artistId === artist.id),
).sort((a, b) => {
  const latestA = RELEASES.find((release) => release.artistId === a.id)?.date ?? '';
  const latestB = RELEASES.find((release) => release.artistId === b.id)?.date ?? '';
  return latestB.localeCompare(latestA) || a.name.localeCompare(b.name, 'zh-CN');
});

/**
 * v0.1 "独立" whitelist for the independent-musician card page.
 *
 * Primary criterion (2026 label / release information): self-released or on
 * an independent label, rather than a major label or a large commercial
 * music company. All 18 bands qualify. Solo artists are included only when
 * their 2026 release label is clearly independent; major-label artists and
 * artists with conflicting label information stay out of this page (their
 * releases remain in 新歌 / 往期).
 */
const INDEPENDENT_ARTIST_IDS = new Set<string>([
  // Bands
  'dogpoop',
  'swamp',
  'littlewizard',
  'xiangxiang',
  'upside',
  'quadrant',
  'permanenttrio',
  'mimikbanka',
  'cheers',
  'rurutheband',
  'howan',
  'turtles',
  'yesi',
  'wogui',
  'cosmos',
  'weiband',
  'zoodoor',
  'chairs',
  // Solo artists with independent labels / self-release
  'softlipa', // 任性的人
  'moxizhishi', // 爱章鱼 iJoy
  'fanfan', // Artist Be Yourself
  'senhuai', // StreetVoice
  'liu-mingxiang', // 光影岁月
  'lian-yazhe', // 时间机器
  'tsui-wai-yin', // Musechic
  'serrini', // Jengs Bunka / 自有厂牌
]);

export const INDEPENDENT_ARTISTS: Artist[] = ARTISTS_WITH_RELEASES.filter((artist) =>
  INDEPENDENT_ARTIST_IDS.has(artist.id),
);

/** 欧美 / 日语 releases share the same three-platform audio requirement. */
const FOREIGN_CATEGORY_IDS = new Set<CategoryId>([
  'western-band',
  'western-solo',
  'japanese-band',
  'japanese-solo',
]);

/**
 * Hard guard for foreign-language content:
 * - every 欧美 / 日语 release must have direct audio links on NetEase, QQ and Apple.
 * - there is no cap on the number of releases per style (removed in v0.6).
 */
function validateForeignContent(): void {
  const problems: string[] = [];

  for (const release of RELEASES) {
    if (release.styles.length === 0) {
      problems.push(`${release.id} 缺少风格标签`);
    }
    if (!FOREIGN_CATEGORY_IDS.has(release.category)) continue;

    for (const platform of ['netease', 'qq', 'apple'] as PlatformId[]) {
      if (!release.links?.[platform]) {
        problems.push(`${release.id} 缺少 ${platform} 直达音源`);
      }
    }
  }

  if (problems.length > 0) {
    throw new Error(`外语内容数据校验失败：\n${problems.join('\n')}`);
  }
}

validateForeignContent();

/** Styles of an artist, in the shared display order. */
export function stylesOfArtist(artistId: string, releases: Release[] = RELEASES): StyleId[] {
  const present = new Set<StyleId>();
  for (const release of releases) {
    if (release.artistId === artistId) {
      for (const style of release.styles) present.add(style);
    }
  }
  return STYLE_ORDER.filter((style) => present.has(style));
}

export function releasesOfArtist(artistId: string): Release[] {
  return RELEASES.filter((release) => release.artistId === artistId);
}

export function groupReleasesByCategory(
  releases: Release[],
): Array<{ category: CategoryId; items: Release[] }> {
  return CATEGORY_ORDER.map((category) => ({
    category,
    items: releases
      .filter((release) => release.category === category)
      .sort((a, b) => b.date.localeCompare(a.date)),
  })).filter((group) => group.items.length > 0);
}

if (import.meta.env.DEV) {
  (
    window as unknown as {
      __SHOUFARI_DATA__?: {
        artists: typeof ARTISTS;
        issues: Issue[];
        releases: Release[];
      };
    }
  ).__SHOUFARI_DATA__ = { artists: ARTISTS, issues: ISSUES, releases: RELEASES };
}
