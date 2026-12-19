import { useCallback, useEffect, useState } from 'react';
import {
  ARCHIVE_ISSUES,
  CURRENT_ISSUE,
  INDEPENDENT_ARTISTS,
  RELEASES,
  SITE,
} from './data';
import type { DetailTarget, Tab } from './types';
import { ArchiveView } from './components/ArchiveView';
import { ArtistsView } from './components/ArtistsView';
import { BottomNav, Header } from './components/Header';
import { DetailSheet } from './components/DetailSheet';
import { IssueView } from './components/IssueView';
import { currentMonthKey } from './utils';

const TAB_TITLES: Record<Tab, string> = {
  feed: '本期新歌',
  artists: '华语独立音乐人卡片',
  archive: '往期',
};

function App() {
  const [activeTab, setActiveTab] = useState<Tab>('feed');
  const [detail, setDetail] = useState<DetailTarget>(null);
  const feedTitle = currentMonthKey() > CURRENT_ISSUE.month ? '最近一期新歌' : '本期新歌';

  useEffect(() => {
    document.title = `${activeTab === 'feed' ? feedTitle : TAB_TITLES[activeTab]} · ${SITE.name}`;
  }, [activeTab, feedTitle]);

  const openRelease = useCallback((releaseId: string) => {
    setDetail({ type: 'release', id: releaseId });
  }, []);

  const openArtist = useCallback((artistId: string) => {
    setDetail({ type: 'artist', id: artistId });
  }, []);

  const closeDetail = useCallback(() => {
    setDetail(null);
  }, []);

  const openTab = useCallback((tab: Tab) => {
    setDetail(null);
    setActiveTab(tab);
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, []);

  return (
    <div className="app" id="top">
      <a className="skip-link" href="#main-content">
        跳到内容
      </a>

      <Header activeTab={activeTab} onTabChange={openTab} />

      <main id="main-content" className="page container" tabIndex={-1}>
        {activeTab === 'feed' && (
          <IssueView
            issue={CURRENT_ISSUE}
            previousIssue={ARCHIVE_ISSUES[0]}
            onOpenRelease={openRelease}
            onOpenArtist={openArtist}
          />
        )}

        {activeTab === 'artists' && (
          <ArtistsView
            artists={INDEPENDENT_ARTISTS}
            releases={RELEASES}
            onOpenArtist={openArtist}
          />
        )}

        {activeTab === 'archive' && (
          <ArchiveView
            issues={ARCHIVE_ISSUES}
            onOpenRelease={openRelease}
            onOpenArtist={openArtist}
          />
        )}
      </main>

      <BottomNav activeTab={activeTab} onTabChange={openTab} />

      <DetailSheet
        detail={detail}
        onClose={closeDetail}
        onOpenRelease={openRelease}
        onOpenArtist={openArtist}
      />
    </div>
  );
}

export default App;
