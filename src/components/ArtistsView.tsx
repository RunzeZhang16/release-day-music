import { useMemo, useState, type FormEvent } from 'react';
import type { Artist, Release, StyleId } from '../data';
import {
  STYLE_BY_ID,
  STYLE_ORDER,
  stylesOfArtist,
} from '../data';
import {
  artistReleaseSummary,
  artistRoleLabel,
  getLatestReleaseForArtist,
} from '../utils';
import { ArtistGlyph, CoverArt, CoverButton } from './CoverArt';
import { Icon } from './Icon';
import { TypeBadge } from './TypeBadge';

interface ArtistsViewProps {
  artists: Artist[];
  releases: Release[];
  onOpenArtist: (artistId: string) => void;
}

export function ArtistsView({ artists, releases, onOpenArtist }: ArtistsViewProps) {
  const [query, setQuery] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeStyle, setActiveStyle] = useState<StyleId | null>(null);

  const availableStyles = useMemo(() => {
    const counts = new Map<StyleId, number>();
    for (const artist of artists) {
      for (const style of stylesOfArtist(artist.id, releases)) {
        counts.set(style, (counts.get(style) ?? 0) + 1);
      }
    }
    return STYLE_ORDER.filter((style) => counts.has(style)).map((style) => ({
      style,
      count: counts.get(style) ?? 0,
    }));
  }, [artists, releases]);

  const filtered = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return artists.filter((artist) => {
      const matchesQuery =
        !q ||
        [
          artist.name,
          artist.shortName,
          artistRoleLabel(artist),
          artist.city ?? '',
          ...stylesOfArtist(artist.id, releases).map((style) => STYLE_BY_ID[style].label),
          ...artist.tags,
          artist.bio,
        ]
          .join(' ')
          .toLowerCase()
          .includes(q);
      const matchesStyle =
        !activeStyle || stylesOfArtist(artist.id, releases).includes(activeStyle);
      return matchesQuery && matchesStyle;
    });
  }, [artists, releases, searchQuery, activeStyle]);

  const hasFilters = Boolean(searchQuery) || Boolean(activeStyle);

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSearchQuery(query.trim());
  }

  return (
    <div className="view artists-view">
      <header className="page-intro">
        <div className="page-intro__copy">
          <p className="eyebrow">ARTISTS / 华语独立音乐人卡片</p>
          <h1>华语独立音乐人卡片</h1>
          <p className="lede">
            这张月账里的华语音乐人按厂牌与发行信息标记为独立 / 自主发行；本页只展示截至当前已在本站月账中收录过至少一首作品的音乐人。
          </p>
        </div>
        <div className="band-count">
          <strong>{filtered.length}</strong>
          <span>/ {artists.length} 位</span>
        </div>
      </header>

      <section className="definition-card" aria-labelledby="independent-definition-title">
        <div className="definition-card__head">
          <p className="eyebrow">WHAT IS AN INDEPENDENT MUSICIAN</p>
          <h2 id="independent-definition-title">什么是独立音乐人</h2>
        </div>
        <div className="definition-card__body">
          <p>
            「独立」通常有两层意思：行业意义上，独立于索尼、环球、华纳等主要厂牌，自主发行或签约独立厂牌；创作意义上，保持创作主导权和个人风格。签约独立厂牌不等于不独立，签了主要厂牌也不必然没有独立精神。
          </p>
        </div>
      </section>

      <div className="band-controls">
        <form className="search-box" role="search" onSubmit={handleSearchSubmit}>
          <Icon name="search" size={17} />
          <label className="visually-hidden" htmlFor="artist-search">
            搜索音乐人、城市或风格
          </label>
          <input
            id="artist-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜音乐人、城市或风格"
          />
          <button type="submit" className="search-box__submit" aria-label="搜索">
            搜索
          </button>
        </form>
        <div className="tag-filter" role="group" aria-label="按风格筛选">
          <button
            type="button"
            className={`filter-chip${activeStyle === null ? ' filter-chip--active' : ''}`}
            onClick={() => setActiveStyle(null)}
            aria-pressed={activeStyle === null}
          >
            全部
          </button>
          {availableStyles.map(({ style, count }) => (
            <button
              key={style}
              type="button"
              className={`filter-chip${activeStyle === style ? ' filter-chip--active' : ''}`}
              onClick={() => setActiveStyle(activeStyle === style ? null : style)}
              aria-pressed={activeStyle === style}
            >
              {STYLE_BY_ID[style].label}
              <span className="filter-chip__count">{count}</span>
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="empty-state empty-state--lined">
          <p className="eyebrow">NO MATCH</p>
          <h2>没有找到这位音乐人</h2>
          <p>换个关键词，或者把风格筛选清掉再看看。</p>
          {hasFilters && (
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => {
                setQuery('');
                setSearchQuery('');
                setActiveStyle(null);
              }}
            >
              清除筛选
            </button>
          )}
        </div>
      ) : (
        <div className="band-grid">
          {filtered.map((artist) => {
            const latest = getLatestReleaseForArtist(releases, artist.id);
            const count = releases.filter((release) => release.artistId === artist.id).length;
            const artistStyles = stylesOfArtist(artist.id, releases);

            return (
              <article key={artist.id} className="band-card">
                <CoverButton
                  className="band-card__cover"
                  label={`查看 ${artist.name} 的音乐人页`}
                  onClick={() => onOpenArtist(artist.id)}
                >
                  {latest ? (
                    <CoverArt artist={artist} compact label={`${artist.name} 的示意视觉`} />
                  ) : (
                    <span className="band-card__glyph">
                      <ArtistGlyph artist={artist} large />
                    </span>
                  )}
                </CoverButton>

                <div className="band-card__body">
                  <div className="band-card__top">
                    <div>
                      <h2 className="band-card__name">
                        <button type="button" onClick={() => onOpenArtist(artist.id)}>
                          {artist.name}
                        </button>
                      </h2>
                      <p className="band-card__meta">
                        <span className="band-card__role">{artistRoleLabel(artist)}</span>
                        <span>{artist.city ?? '未标注城市'}</span>
                        {artistStyles.map((style) => (
                          <span key={style} className="tag tag--tiny">
                            {STYLE_BY_ID[style].label}
                          </span>
                        ))}
                      </p>
                    </div>
                    <span className="tag tag--tiny">{count} 条收录</span>
                  </div>

                  <p className="band-card__bio">{artist.bio}</p>

                  <p className="band-card__latest">
                    <span>最新</span>
                    {latest && <TypeBadge type={latest.type} />}
                    {artistReleaseSummary(latest)}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
