import { SITE } from '../data';
import type { Tab } from '../types';
import { Icon, type IconName } from './Icon';

const NAV_ITEMS: Array<{ id: Tab; label: string; en: string; icon: IconName }> = [
  { id: 'feed', label: '新歌', en: 'NEW', icon: 'feed' },
  { id: 'artists', label: '华语独立音乐人卡片', en: 'ARTISTS', icon: 'bands' },
  { id: 'archive', label: '往期', en: 'ARCHIVE', icon: 'archive' },
];

interface HeaderProps {
  activeTab: Tab;
  onTabChange: (tab: Tab) => void;
}

export function Header({ activeTab, onTabChange }: HeaderProps) {
  return (
    <header className="site-header">
      <div className="masthead">
        <button type="button" className="brand" onClick={() => onTabChange('feed')}>
          <span className="brand__seal" aria-hidden="true">
            {SITE.name.slice(0, 1)}
          </span>
          <span className="brand__words">
            <span className="brand__name">{SITE.name}</span>
          </span>
        </button>

        <nav className="desktop-nav" aria-label="主导航">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`nav-item${activeTab === item.id ? ' nav-item--active' : ''}`}
              onClick={() => onTabChange(item.id)}
              aria-current={activeTab === item.id ? 'page' : undefined}
            >
              <span className="nav-item__label">{item.label}</span>
              <span className="nav-item__en">{item.en}</span>
            </button>
          ))}
        </nav>
      </div>
    </header>
  );
}

interface BottomNavProps {
  activeTab: Tab;
  onTabChange: (tab: Tab) => void;
}

export function BottomNav({ activeTab, onTabChange }: BottomNavProps) {
  return (
    <nav className="bottom-nav" aria-label="底部主导航">
      {NAV_ITEMS.map((item) => (
        <button
          key={item.id}
          type="button"
          className={`bottom-nav__item${activeTab === item.id ? ' bottom-nav__item--active' : ''}`}
          onClick={() => onTabChange(item.id)}
          aria-current={activeTab === item.id ? 'page' : undefined}
        >
          <Icon name={item.icon} size={21} />
          <span>{item.label}</span>
        </button>
      ))}
    </nav>
  );
}
