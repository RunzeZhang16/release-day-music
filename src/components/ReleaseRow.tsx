import type { Artist, Release } from '../data';
import { releaseMetaDate } from '../utils';
import { CoverArt, CoverButton } from './CoverArt';
import { PlatformButtons } from './PlatformButtons';
import { TypeBadge } from './TypeBadge';

interface ReleaseRowProps {
  release: Release;
  artist: Artist;
  onOpenRelease: (id: string) => void;
  dense?: boolean;
}

export function ReleaseRow({
  release,
  artist,
  onOpenRelease,
  dense = false,
}: ReleaseRowProps) {
  return (
    <div className={`release-row${dense ? ' release-row--dense' : ''}`}>
      <CoverButton
        className="release-row__cover"
        label={`查看 ${artist.name}《${release.title}》详情`}
        onClick={() => onOpenRelease(release.id)}
      >
        <CoverArt artist={artist} compact label={`${artist.name}《${release.title}》示意封面`} />
      </CoverButton>

      <div className="release-row__body">
        <p className="release-row__meta">
          <TypeBadge type={release.type} />
          <span>{releaseMetaDate(release)}</span>
        </p>
        <button
          type="button"
          className="release-row__title"
          onClick={() => onOpenRelease(release.id)}
        >
          {release.title}
        </button>
      </div>

      <div className="release-row__actions">
        <PlatformButtons release={release} showEmpty={false} />
      </div>
    </div>
  );
}
