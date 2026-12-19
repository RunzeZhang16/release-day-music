import { useEffect, useRef } from 'react';
import {
  ARTIST_BY_ID,
  ISSUE_BY_MONTH,
  PLATFORMS,
  RELEASE_BY_ID,
  SITE,
  releasesOfArtist,
  stylesOfArtist,
} from '../data';
import type { DetailTarget } from '../types';
import {
  availablePlatformIds,
  artistRoleLabel,
  artistSubjectLabel,
  categoryLabel,
  directPlatformUrl,
  formatMonthLabel,
  isMobileDevice,
  monthKeyOf,
  releaseMetaDate,
  sortReleasedDesc,
  styleLabel,
} from '../utils';
import { ArtistGlyph, CoverArt } from './CoverArt';
import { Icon } from './Icon';
import { ReleaseRow } from './ReleaseRow';
import { TrackList } from './TrackList';
import { TypeBadge } from './TypeBadge';

interface DetailSheetProps {
  detail: DetailTarget;
  onClose: () => void;
  onOpenRelease: (releaseId: string) => void;
  onOpenArtist: (artistId: string) => void;
}

export function DetailSheet({
  detail,
  onClose,
  onOpenRelease,
  onOpenArtist,
}: DetailSheetProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const sheetScrollRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const open = detail !== null;
  const detailKey = detail ? `${detail.type}:${detail.id}` : '';

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;
      previousFocusRef.current?.focus?.();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    sheetScrollRef.current?.scrollTo({ top: 0 });
  }, [detailKey, open]);

  useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!detail) return null;

  const closeButton = (
    <button
      type="button"
      ref={closeButtonRef}
      className="icon-btn icon-btn--round sheet__close"
      onClick={onClose}
      aria-label="关闭详情"
      title="关闭"
    >
      <Icon name="x" size={18} />
    </button>
  );

  if (detail.type === 'artist') {
    const artist = ARTIST_BY_ID.get(detail.id);
    if (!artist) return null;

    const artistReleases = sortReleasedDesc(releasesOfArtist(artist.id));
    const artistStyles = stylesOfArtist(artist.id, artistReleases);
    const latest = artistReleases[0];

    return (
      <div
        className="sheet-backdrop"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) onClose();
        }}
      >
        <section
          className="sheet sheet--band"
          role="dialog"
          aria-modal="true"
          aria-labelledby="detail-title"
        >
          <div className="sheet__bar">
            <span className="eyebrow">ARTIST FILE / 收录作品</span>
            {closeButton}
          </div>

          <div className="sheet__scroll" ref={sheetScrollRef}>
            <header className="band-sheet__header">
              <div className="cover-frame band-sheet__cover">
                {latest ? (
                  <CoverArt artist={artist} label={`${artist.name} 的示意视觉`} />
                ) : (
                  <ArtistGlyph artist={artist} large />
                )}
              </div>
              <div className="band-sheet__copy">
                <p className="band-sheet__kicker">
                  {artist.city ?? SITE.tagline} / {artistRoleLabel(artist)}
                </p>
                <h2 id="detail-title" className="detail-title">
                  {artist.name}
                </h2>
                <div className="tag-row">
                  {artistStyles.map((style) => (
                    <span key={style} className="tag">
                      {styleLabel(style)}
                    </span>
                  ))}
                </div>
                <p className="detail-note">{artist.bio}</p>
              </div>
            </header>

            <section className="detail-section" aria-labelledby="artist-releases-title">
              <div className="section-minihead">
                <div>
                  <p className="eyebrow">IN THIS ACCOUNT</p>
                  <h3 id="artist-releases-title" className="section-title">
                    收录作品
                    <span className="count-badge">{artistReleases.length}</span>
                  </h3>
                </div>
              </div>

              {artistReleases.length === 0 ? (
                <p className="panel__empty">这张月账里还没有这位音乐人的新作。</p>
              ) : (
                <div className="band-sheet__releases">
                  {artistReleases.map((release) => (
                    <ReleaseRow
                      key={release.id}
                      release={release}
                      artist={artist}
                      onOpenRelease={onOpenRelease}
                      dense
                    />
                  ))}
                </div>
              )}
            </section>

            <p className="fineprint">
              音乐人资料来自公开页面和发行信息；正式版本将由音乐人本人认领和修正。
            </p>
          </div>
        </section>
      </div>
    );
  }

  const release = RELEASE_BY_ID.get(detail.id);
  if (!release) return null;
  const artist = ARTIST_BY_ID.get(release.artistId);
  if (!artist) return null;

  const issueMonth = monthKeyOf(release.date);
  const issue = ISSUE_BY_MONTH.get(issueMonth);
  const mobile = isMobileDevice();
  const platformIds = availablePlatformIds(release);

  return (
    <div
      className="sheet-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="sheet sheet--release"
        role="dialog"
        aria-modal="true"
        aria-labelledby="detail-title"
      >
        <div className="sheet__bar">
          <span className="eyebrow">
            RELEASE FILE / {formatMonthLabel(issueMonth)}
            {issue ? ` / NO. ${String(issue.number).padStart(3, '0')}` : ''}
          </span>
          {closeButton}
        </div>

        <div className="sheet__scroll" ref={sheetScrollRef}>
          <div className="release-detail__top">
            <div className="cover-frame release-detail__cover">
              <CoverArt artist={artist} label={`${artist.name}《${release.title}》示意封面`} />
            </div>

            <div className="release-detail__copy">
              <div className="release-detail__meta">
                <TypeBadge type={release.type} large />
                <span>{releaseMetaDate(release)}</span>
                <span>/</span>
                <span>{categoryLabel(release.category)}</span>
              </div>

              <p className="eyebrow release-detail__eyebrow">ARTIST</p>
              <button
                type="button"
                className="artist-link artist-link--hero"
                onClick={() => onOpenArtist(artist.id)}
              >
                <span>{artist.name}</span>
                {artist.city && <span className="artist-link__city">{artist.city}</span>}
              </button>

              <h2 id="detail-title" className="detail-title">
                {release.title}
              </h2>

              <div className="tag-row">
                {release.styles.map((style) => (
                  <span key={style} className="tag">
                    {styleLabel(style)}
                  </span>
                ))}
              </div>

              <p className="detail-note">{release.editorNote}</p>

              <div className="detail-actions">
                <button type="button" className="btn" onClick={() => onOpenArtist(artist.id)}>
                  查看{artistSubjectLabel(artist)}
                </button>
              </div>
            </div>
          </div>

          {release.type !== '单曲' && release.tracks && release.tracks.length > 0 && (
            <section className="detail-section detail-tracklist" aria-label="曲目">
              <TrackList tracks={release.tracks} note={release.tracklistNote} />
            </section>
          )}

          <section className="detail-section" aria-labelledby="platforms-title">
            <div className="section-minihead">
              <div>
                <p className="eyebrow">LISTEN</p>
                <h3 id="platforms-title" className="section-title">
                  去哪里听
                </h3>
              </div>
            </div>
            {platformIds.length > 0 ? (
              <div className="platform-links">
                {PLATFORMS.filter((item) => platformIds.includes(item.id)).map((item) => {
                  const href = directPlatformUrl(release, item.id, mobile);
                  if (!href) return null;
                  return (
                    <a
                      key={item.id}
                      className="platform-link"
                      href={href}
                      target={mobile ? undefined : '_blank'}
                      rel={mobile ? undefined : 'noopener noreferrer'}
                    >
                      <span className="platform-link__glyph" aria-hidden="true">
                        {item.glyph}
                      </span>
                      <span className="platform-link__name">{item.name}</span>
                      <Icon name="arrowUpRight" size={15} />
                    </a>
                  );
                })}
              </div>
            ) : (
              <p className="fineprint">暂未找到 QQ 音乐、网易云音乐或 Apple Music 的直达页面。</p>
            )}
            <p className="fineprint">
              只展示有官方直达页面的平台；本页不内置音频。
            </p>
            {mobile && platformIds.includes('netease') && (
              <p className="fineprint">
                打不开 App？{' '}
                <a
                  className="inline-link"
                  href={directPlatformUrl(release, 'netease')}
                >
                  用网易云网页版打开
                </a>
              </p>
            )}
          </section>

          <div className="detail-columns">
            <section className="detail-section detail-band-card" aria-labelledby="detail-artist-title">
              <div className="section-minihead">
                <div>
                  <p className="eyebrow">THE {artist.kind === 'band' ? 'BAND' : 'ARTIST'}</p>
                  <h3 id="detail-artist-title" className="section-title">
                    关于{artistSubjectLabel(artist)}
                  </h3>
                </div>
              </div>
              <div className="detail-band-card__row">
                <ArtistGlyph artist={artist} />
                <div>
                  <button type="button" className="artist-link" onClick={() => onOpenArtist(artist.id)}>
                    {artist.name}
                  </button>
                  <p>{artist.bio}</p>
                </div>
              </div>
            </section>

            <section className="detail-section detail-source" aria-labelledby="source-title">
              <div className="section-minihead">
                <div>
                  <p className="eyebrow">SOURCE</p>
                  <h3 id="source-title" className="section-title">
                    来源
                  </h3>
                </div>
              </div>
              <a
                className="source-link"
                href={release.source.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Icon name="source" size={17} />
                <span>{release.source.label}</span>
                <Icon name="arrowUpRight" size={14} />
              </a>
              <p className="fineprint">
                发行信息与日期以官方为准。本期数据截至{' '}
                {(issue?.dataDate ?? issueMonth).replace(/-/g, '.')}。
              </p>
            </section>
          </div>
        </div>
      </section>
    </div>
  );
}
