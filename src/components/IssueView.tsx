import type { Issue } from '../data';
import { currentMonthKey, formatMonthLabel } from '../utils';
import { IssueContent } from './IssueContent';

interface IssueViewProps {
  issue: Issue;
  onOpenRelease: (releaseId: string) => void;
  onOpenArtist: (artistId: string) => void;
}

export function IssueView({ issue, onOpenRelease, onOpenArtist }: IssueViewProps) {
  const artistCount = new Set(issue.releases.map((release) => release.artistId)).size;
  const categoryCount = new Set(issue.releases.map((release) => release.category)).size;
  const currentMonth = currentMonthKey();
  const isFallback = currentMonth > issue.month;

  return (
    <div className="view issue-view">
      {isFallback && (
        <section className="empty-month-banner" aria-labelledby="empty-month-title">
          <p className="eyebrow">
            {formatMonthLabel(currentMonth)} · NO RELEASES COLLECTED YET
          </p>
          <h2 id="empty-month-title" className="empty-month-banner__title">
            本月暂无收录新歌，先看上一期。
          </h2>
          <p className="empty-month-banner__body">
            {formatMonthLabel(currentMonth)}还没有已收录的新发行；下面先展示{' '}
            {formatMonthLabel(issue.month)}的 {issue.releases.length} 条新作。一有新歌，就会补到本月。
          </p>
        </section>
      )}

      <header className="page-intro">
        <div className="page-intro__copy">
          <p className="eyebrow">
            {isFallback ? 'LAST ISSUE' : 'NEW RELEASES'} / {issue.month.replace('-', '.')} / NO.{' '}
            {String(issue.number).padStart(3, '0')}
          </p>
          <h1>{isFallback ? '最近一期新歌' : '本期新歌'}</h1>
        </div>
        <dl className="issue-facts" aria-label="这一期数据">
          <div>
            <dt>作品</dt>
            <dd>{issue.releases.length}</dd>
          </div>
          <div>
            <dt>音乐人</dt>
            <dd>{artistCount}</dd>
          </div>
          <div>
            <dt>分类</dt>
            <dd>{categoryCount}</dd>
          </div>
        </dl>
      </header>

      <IssueContent issue={issue} onOpenRelease={onOpenRelease} onOpenArtist={onOpenArtist} />
    </div>
  );
}
