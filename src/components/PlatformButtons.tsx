import type { Release } from '../data';
import { PLATFORM_BY_ID } from '../data';
import { availablePlatformIds, directPlatformUrl, isMobileDevice } from '../utils';
import { Icon } from './Icon';

interface PlatformButtonsProps {
  release: Release;
  showEmpty?: boolean;
}

export function PlatformButtons({ release, showEmpty = true }: PlatformButtonsProps) {
  const mobile = isMobileDevice();
  const platforms = availablePlatformIds(release);

  if (platforms.length === 0) {
    return showEmpty ? <span className="platform-empty">暂无平台直达</span> : null;
  }

  return (
    <div className="platform-buttons" role="group" aria-label={`${release.title} 的收听平台`}>
      {platforms.map((platformId) => {
        const platform = PLATFORM_BY_ID[platformId];
        const href = directPlatformUrl(release, platformId, mobile);
        if (!href) return null;
        return (
          <a
            key={platformId}
            className="btn btn--small platform-button"
            href={href}
            target={mobile ? undefined : '_blank'}
            rel={mobile ? undefined : 'noopener noreferrer'}
            aria-label={`去${platform.name}听：${release.title}`}
          >
            <span className="platform-button__glyph" aria-hidden="true">
              {platform.glyph}
            </span>
            {platform.short}
            <Icon name="arrowUpRight" size={14} />
          </a>
        );
      })}
    </div>
  );
}
