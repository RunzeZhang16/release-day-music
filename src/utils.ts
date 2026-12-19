import type { Artist, CategoryId, PlatformId, Release, StyleId } from './data';
import {
  CATEGORY_BY_ID,
  NETEASE_ALBUM_IDS,
  PLATFORMS,
  STYLE_BY_ID,
} from './data';

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

function parseISODate(iso: string): Date {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function formatDateDot(iso: string): string {
  return iso.replace(/-/g, '.');
}

function formatMonthDay(iso: string): string {
  const [, month, day] = iso.split('-');
  return `${Number(month)} 月 ${Number(day)} 日`;
}

function weekdayLabel(iso: string): string {
  return WEEKDAYS[parseISODate(iso).getDay()];
}

export function formatMonthLabel(monthKey: string): string {
  const [year, month] = monthKey.split('-');
  return `${year} 年 ${Number(month)} 月`;
}

export function monthKeyOf(iso: string): string {
  return iso.slice(0, 7);
}

/** Calendar month in Beijing time (YYYY-MM), independent of the visitor's timezone. */
export function currentMonthKey(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
  }).format(now);
}

export function releaseMetaDate(release: Release): string {
  return `${formatMonthDay(release.date)} · ${weekdayLabel(release.date)}`;
}

export function categoryLabel(categoryId: CategoryId): string {
  return CATEGORY_BY_ID[categoryId].label;
}

export function styleLabel(styleId: StyleId): string {
  return STYLE_BY_ID[styleId].label;
}

export function sortReleasedDesc(releases: Release[]): Release[] {
  return [...releases].sort((a, b) => b.date.localeCompare(a.date));
}

export function isMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  const touchMac = /Macintosh/i.test(ua) && navigator.maxTouchPoints > 1;
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua) || touchMac;
}

function neteaseAlbumWebUrl(albumId: string): string {
  return `https://music.163.com/#/album?id=${albumId}`;
}

/**
 * NetEase's official app-link bridge. The scheme is handled by the official
 * NetEase Cloud Music app, and the bridge page supplies the download/fallback
 * experience when the app is unavailable.
 */
function neteaseAlbumAppLink(albumId: string): string {
  return `https://music.163.com/m/applink/?scheme=${encodeURIComponent(`orpheus://album/${albumId}`)}`;
}

/**
 * Only returns official direct links; there is deliberately no platform-search
 * fallback here.
 */
export function directPlatformUrl(
  release: Release,
  platformId: PlatformId,
  mobile = false,
): string | undefined {
  if (platformId === 'netease') {
    const albumId = NETEASE_ALBUM_IDS[release.id];
    if (albumId) {
      return mobile ? neteaseAlbumAppLink(albumId) : neteaseAlbumWebUrl(albumId);
    }
  }
  return release.links?.[platformId];
}

export function availablePlatformIds(release: Release): PlatformId[] {
  return PLATFORMS.filter((platform) => Boolean(directPlatformUrl(release, platform.id))).map(
    (platform) => platform.id,
  );
}

export function getLatestReleaseForArtist(releases: Release[], artistId: string): Release | undefined {
  return sortReleasedDesc(releases.filter((release) => release.artistId === artistId))[0];
}

export function artistReleaseSummary(release: Release | undefined, issueMonth?: string): string {
  if (!release) return '暂无收录';
  const month = issueMonth ? ` · ${formatMonthLabel(issueMonth)}` : '';
  return `${release.title} · ${formatDateDot(release.date)}${month}`;
}

export function artistRoleLabel(artist: Artist): string {
  if (artist.kind === 'band') return '乐队';
  if (artist.gender === 'female') return '女歌手';
  if (artist.gender === 'male') return '男歌手';
  return '音乐人';
}

export function artistSubjectLabel(artist: Artist): string {
  if (artist.kind === 'band') return '乐队';
  return artist.gender === 'nonbinary' ? '音乐人' : '歌手';
}
