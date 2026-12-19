interface TrackListProps {
  tracks: string[];
  note?: string;
  className?: string;
}

/**
 * A native disclosure for album / EP tracklists. Track names are plain text:
 * the module deliberately contains no links.
 */
export function TrackList({ tracks, note, className }: TrackListProps) {
  if (!tracks.length) return null;

  return (
    <details className={`tracklist${className ? ` ${className}` : ''}`}>
      <summary className="tracklist__summary">
        <span className="tracklist__label">曲目</span>
        <span className="tracklist__count">{tracks.length} 首</span>
      </summary>
      <ol className="tracklist__items">
        {tracks.map((track, index) => (
          <li key={`${index}-${track}`}>
            <span className="tracklist__index" aria-hidden="true">
              {String(index + 1).padStart(2, '0')}
            </span>
            <span className="tracklist__name">{track}</span>
          </li>
        ))}
      </ol>
      {note && <p className="tracklist__note">{note}</p>}
    </details>
  );
}
