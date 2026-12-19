import type { ReactNode } from 'react';
import { useId } from 'react';
import type { Artist } from '../data';
import { PALETTES, SITE } from '../data';

interface CoverArtProps {
  artist: Artist;
  compact?: boolean;
  label?: string;
}

const SERIF =
  '"Songti SC", "STSong", "Noto Serif CJK SC", "Noto Serif SC", "Source Han Serif SC", Georgia, serif';
const MONO = '"SFMono-Regular", "JetBrains Mono", "Menlo", "Consolas", monospace';

export function CoverArt({ artist, compact = false, label }: CoverArtProps) {
  const palette = PALETTES[artist.palette];
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const patternId = `${uid}-pattern`;
  const { bg, ink, accent, deep } = palette;

  const mark =
    artist.motif === 'type' ? (
      <text
        x="200"
        y="318"
        textAnchor="middle"
        fontFamily={SERIF}
        fontSize="270"
        fontWeight="800"
        fill={accent}
        stroke={ink}
        strokeWidth="5"
        paintOrder="stroke"
      >
        {artist.mark}
      </text>
    ) : (
      <text
        x={artist.motif === 'grid' ? 200 : 28}
        y={artist.motif === 'grid' ? 315 : 322}
        textAnchor={artist.motif === 'grid' ? 'middle' : 'start'}
        fontFamily={SERIF}
        fontSize="160"
        fontWeight="800"
        fill={ink}
      >
        {artist.mark}
      </text>
    );

  const art = (() => {
    switch (artist.motif) {
      case 'rings':
        return (
          <g>
            <circle cx="286" cy="158" r="122" fill={accent} />
            <circle cx="286" cy="158" r="88" fill={bg} />
            <circle cx="286" cy="158" r="56" fill={deep} />
            <circle cx="286" cy="158" r="25" fill={accent} />
            <circle cx="72" cy="118" r="36" fill={deep} opacity="0.9" />
            <circle cx="372" cy="292" r="18" fill={accent} opacity="0.8" />
          </g>
        );
      case 'stripes':
        return (
          <g transform="rotate(-24 200 200)">
            <rect x="-160" y="92" width="720" height="58" fill={accent} />
            <rect x="-160" y="170" width="720" height="22" fill={deep} />
            <rect x="-160" y="215" width="720" height="88" fill={ink} opacity="0.88" />
            <rect x="-160" y="325" width="720" height="12" fill={deep} opacity="0.55" />
          </g>
        );
      case 'waves':
        return (
          <g fill="none" strokeLinecap="round">
            <path
              d="M-30 132 C 70 82, 120 176, 208 128 S 350 78, 440 128"
              stroke={accent}
              strokeWidth="34"
            />
            <path
              d="M-30 198 C 70 148, 120 242, 208 194 S 350 144, 440 194"
              stroke={deep}
              strokeWidth="16"
            />
            <path
              d="M-30 242 C 70 192, 120 286, 208 238 S 350 188, 440 238"
              stroke={ink}
              strokeWidth="8"
              opacity="0.5"
            />
          </g>
        );
      case 'grid':
        return (
          <g>
            <defs>
              <pattern
                id={patternId}
                width="26"
                height="26"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(8)"
              >
                <path d="M0 0H26M0 0V26" fill="none" stroke={ink} strokeWidth="1.2" opacity="0.4" />
              </pattern>
            </defs>
            <rect x="0" y="48" width="400" height="302" fill={`url(#${patternId})`} />
            <circle cx="282" cy="208" r="86" fill={accent} />
            <rect x="236" y="256" width="160" height="15" fill={deep} transform="rotate(-10 236 256)" />
          </g>
        );
      case 'sun':
        return (
          <g>
            <circle cx="284" cy="142" r="94" fill={accent} />
            <rect x="0" y="244" width="400" height="7" fill={deep} />
            <rect x="0" y="263" width="400" height="3" fill={deep} opacity="0.55" />
            <rect x="0" y="280" width="400" height="1" fill={deep} opacity="0.35" />
            <circle cx="90" cy="278" r="10" fill={ink} opacity="0.8" />
          </g>
        );
      case 'blocks':
        return (
          <g>
            <rect
              x="188"
              y="58"
              width="156"
              height="156"
              fill={accent}
              transform="rotate(12 266 136)"
            />
            <rect
              x="228"
              y="180"
              width="136"
              height="96"
              fill={deep}
              transform="rotate(-8 296 228)"
            />
            <rect x="42" y="102" width="88" height="88" fill={ink} opacity="0.9" />
            <circle cx="356" cy="72" r="20" fill={bg} />
          </g>
        );
      case 'type':
        return (
          <g>
            <rect x="0" y="60" width="400" height="5" fill={ink} opacity="0.55" />
            <rect x="0" y="292" width="400" height="2" fill={ink} opacity="0.45" />
            <circle cx="350" cy="90" r="26" fill={accent} opacity="0.9" />
          </g>
        );
      case 'arch':
        return (
          <g>
            <path d="M66 326V172a134 134 0 0 1 268 0v154Z" fill={accent} />
            <path d="M128 326V196a72 72 0 0 1 144 0v130Z" fill={bg} />
            <path d="M44 326h312" stroke={deep} strokeWidth="6" />
            <circle cx="338" cy="94" r="27" fill={deep} opacity="0.9" />
          </g>
        );
      default:
        return null;
    }
  })();

  return (
    <svg
      viewBox="0 0 400 400"
      role="img"
      aria-label={label ?? `${artist.name} 的示意封面`}
      style={{ display: 'block', width: '100%', height: '100%' }}
    >
      <rect width="400" height="400" fill={bg} />
      <rect x="0" y="0" width="400" height="400" fill="none" stroke={deep} strokeWidth="1.5" opacity="0.6" />
      {art}
      {mark}
      {!compact && (
        <>
          <line x1="20" x2="380" y1="352" y2="352" stroke={ink} strokeOpacity="0.4" />
          <text
            x="22"
            y="32"
            fontFamily={MONO}
            fontSize="13"
            fontWeight="700"
            letterSpacing="2"
            fill={ink}
          >
            {SITE.name.toUpperCase()}
          </text>
          <text
            x="378"
            y="32"
            textAnchor="end"
            fontFamily={MONO}
            fontSize="11"
            fill={ink}
            opacity="0.78"
          >
            NEW
          </text>
          <text
            x="22"
            y="379"
            fontFamily={MONO}
            fontSize="16"
            fontWeight="600"
            letterSpacing="0.5"
            fill={ink}
          >
            {artist.shortName}
          </text>
          <text
            x="378"
            y="379"
            textAnchor="end"
            fontFamily={MONO}
            fontSize="11"
            letterSpacing="1.3"
            fill={ink}
            opacity="0.8"
          >
            新歌月账
          </text>
        </>
      )}
    </svg>
  );
}

interface ArtistGlyphProps {
  artist: Artist;
  large?: boolean;
}

export function ArtistGlyph({ artist, large = false }: ArtistGlyphProps) {
  const palette = PALETTES[artist.palette];
  return (
    <span
      className={large ? 'band-glyph band-glyph--large' : 'band-glyph'}
      style={{ backgroundColor: palette.bg, color: palette.ink }}
      aria-hidden="true"
    >
      {artist.mark}
    </span>
  );
}

interface CoverButtonProps {
  label: string;
  onClick: () => void;
  className?: string;
  children: ReactNode;
}

/**
 * The cover is an image, so the interactive element is a transparent overlay
 * button. This keeps the accessible name short while keeping the artwork
 * (including its visible lettering) outside the button's text content.
 */
export function CoverButton({ label, onClick, className, children }: CoverButtonProps) {
  return (
    <div className={`cover-frame${className ? ` ${className}` : ''}`}>
      {children}
      <button type="button" className="cover-frame__hit" aria-label={label} onClick={onClick} />
    </div>
  );
}
