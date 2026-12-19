import type { Artist, Release } from '../data';
import {
  categoryLabel,
  releaseMetaDate,
  styleLabel,
} from '../utils';
import { CoverArt, CoverButton } from './CoverArt';
import { PlatformButtons } from './PlatformButtons';
import { TrackList } from './TrackList';
import { TypeBadge } from './TypeBadge';

interface ReleaseCardProps {
  release: Release;
  artist: Artist;
  onOpenRelease: (releaseId: string) => void;
  onOpenArtist: (artistId: string) => void;
}

export function ReleaseCard({
  release,
  artist,
  onOpenRelease,
  onOpenArtist,
}: ReleaseCardProps) {
  const dateBox = release.date.slice(5).replace('-', '.');

  return (
    <article className="release-card">
      <CoverButton
        className="release-card__cover"
        label={`查看 ${artist.name}《${release.title}》详情`}
        onClick={() => onOpenRelease(release.id)}
      >
        <CoverArt artist={artist} compact label={`${artist.name}《${release.title}》示意封面`} />
        <span className="cover-frame__date" aria-hidden="true">
          {dateBox}
        </span>
      </CoverButton>

      <div className="release-card__body">
        <div className="release-card__meta">
          <TypeBadge type={release.type} />
          <span>{releaseMetaDate(release)}</span>
          <span className="category-tag">{categoryLabel(release.category)}</span>
        </div>

        <p className="release-card__artist">
          <span className="release-card__artist-label" aria-hidden="true">
            ARTIST
          </span>
          <button
            type="button"
            className="release-card__artist-name"
            onClick={() => onOpenArtist(artist.id)}
          >
            {artist.name}
          </button>
          {artist.city && <span className="release-card__city">{artist.city}</span>}
        </p>

        <h3 className="release-card__title">
          <button type="button" onClick={() => onOpenRelease(release.id)}>
            {release.title}
          </button>
        </h3>

        <div className="release-card__styles" aria-label="风格">
          {release.styles.map((style) => (
            <span key={style} className="tag tag--tiny">
              {styleLabel(style)}
            </span>
          ))}
        </div>

        <p className="release-card__note">{release.editorNote}</p>

        <div className="release-card__footer">
          <PlatformButtons release={release} />
          <span className="release-card__spacer" />
          <button
            type="button"
            className="btn btn--ghost btn--small"
            onClick={() => onOpenRelease(release.id)}
          >
            看详情
          </button>
        </div>

        {release.type !== '单曲' && release.tracks && release.tracks.length > 0 && (
          <TrackList
            tracks={release.tracks}
            note={release.tracklistNote}
            className="release-card__tracklist"
          />
        )}
      </div>
    </article>
  );
}
