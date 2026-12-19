import { useMemo, useState } from 'react';
import type { CategoryId, Issue, StyleId } from '../data';
import {
  ARTIST_BY_ID,
  CATEGORY_ORDER,
  CATEGORY_BY_ID,
  groupReleasesByCategory,
  STYLE_BY_ID,
  STYLE_ORDER,
} from '../data';
import { ReleaseCard } from './ReleaseCard';
import { Icon } from './Icon';

interface IssueContentProps {
  issue: Issue;
  onOpenRelease: (releaseId: string) => void;
  onOpenArtist: (artistId: string) => void;
}

type CategoryFilter = CategoryId | 'all';
type StyleFilter = StyleId | 'all';

export function IssueContent({ issue, onOpenRelease, onOpenArtist }: IssueContentProps) {
  const [filter, setFilter] = useState<CategoryFilter>('all');
  const [styleFilter, setStyleFilter] = useState<StyleFilter>('all');

  const availableCategories = useMemo(
    () =>
      CATEGORY_ORDER.map((category) => ({
        category,
        count: issue.releases.filter((release) => release.category === category).length,
      })).filter((item) => item.count > 0),
    [issue],
  );

  const filtered = useMemo(
    () =>
      issue.releases.filter((release) => {
        const matchesCategory = filter === 'all' || release.category === filter;
        const matchesStyle = styleFilter === 'all' || release.styles.includes(styleFilter);
        return matchesCategory && matchesStyle;
      }),
    [issue, filter, styleFilter],
  );

  const availableStyles = useMemo(
    () =>
      STYLE_ORDER.map((style) => ({
        style,
        count: issue.releases.filter((release) => release.styles.includes(style)).length,
      })).filter((item) => item.count > 0),
    [issue],
  );

  const groups = useMemo(() => groupReleasesByCategory(filtered), [filtered]);

  return (
    <div className="issue-content">
      <div className="feed-toolbar">
        <div className="category-filter" role="group" aria-label="按分类筛选">
          <button
            type="button"
            className={`filter-chip${filter === 'all' ? ' filter-chip--active' : ''}`}
            onClick={() => setFilter('all')}
            aria-pressed={filter === 'all'}
          >
            全部
            <span className="filter-chip__count">{issue.releases.length}</span>
          </button>
          {availableCategories.map(({ category, count }) => (
            <button
              key={category}
              type="button"
              className={`filter-chip${filter === category ? ' filter-chip--active' : ''}`}
              onClick={() => setFilter(category)}
              aria-pressed={filter === category}
            >
              {CATEGORY_BY_ID[category].label}
              <span className="filter-chip__count">{count}</span>
            </button>
          ))}
        </div>
        <span className="feed-order">
          <Icon name="feed" size={14} />
          按发行日期倒序
        </span>
      </div>

      <div className="style-filter" role="group" aria-label="按风格筛选">
        <span className="style-filter__label">风格</span>
        <div className="style-filter__chips">
          <button
            type="button"
            className={`filter-chip${styleFilter === 'all' ? ' filter-chip--active' : ''}`}
            onClick={() => setStyleFilter('all')}
            aria-pressed={styleFilter === 'all'}
          >
            全部
            <span className="filter-chip__count">{issue.releases.length}</span>
          </button>
          {availableStyles.map(({ style, count }) => (
            <button
              key={style}
              type="button"
              className={`filter-chip${styleFilter === style ? ' filter-chip--active' : ''}`}
              onClick={() => setStyleFilter(styleFilter === style ? 'all' : style)}
              aria-pressed={styleFilter === style}
            >
              {STYLE_BY_ID[style].label}
              <span className="filter-chip__count">{count}</span>
            </button>
          ))}
        </div>
      </div>

      <p className="filter-note">
        华语按语言而非地区划分：国语、粤语等都属于华语；台湾、香港、新马及海外华语歌手按作品主要语言归入。乐队单列，不按语言拆分。
        欧美分类只收英语作品，日语分类只收日语作品；两者均只收 QQ 音乐、网易云音乐、Apple Music 三处有音源的作品。平台入口只显示核对到的官方直达页，没有音源的平台不显示。
      </p>

      {groups.length === 0 ? (
        <div className="empty-state empty-state--lined">
          <p className="eyebrow">NO RELEASES</p>
          <h2>这个筛选组合本期还没有收录</h2>
          <p>换一个分类或风格看看。</p>
        </div>
      ) : (
        groups.map((group) => (
          <section
            key={group.category}
            className="month-group"
            aria-labelledby={`${issue.month}-${group.category}`}
          >
            <div className="month-head">
              <h2 id={`${issue.month}-${group.category}`}>
                {CATEGORY_BY_ID[group.category].label}
              </h2>
              <span>{group.items.length} 条</span>
            </div>
            <div className="release-list">
              {group.items.map((release) => {
                const artist = ARTIST_BY_ID.get(release.artistId);
                if (!artist) return null;
                return (
                  <ReleaseCard
                    key={release.id}
                    release={release}
                    artist={artist}
                    onOpenRelease={onOpenRelease}
                    onOpenArtist={onOpenArtist}
                  />
                );
              })}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
