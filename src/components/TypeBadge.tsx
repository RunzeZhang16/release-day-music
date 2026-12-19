import type { ReleaseType } from '../data';

const TYPE_CLASS: Record<ReleaseType, string> = {
  专辑: 'album',
  EP: 'ep',
  单曲: 'single',
};

interface TypeBadgeProps {
  type: ReleaseType;
  large?: boolean;
}

export function TypeBadge({ type, large = false }: TypeBadgeProps) {
  return (
    <span className={`type-badge type-badge--${TYPE_CLASS[type]}${large ? ' type-badge--large' : ''}`}>
      {type}
    </span>
  );
}
