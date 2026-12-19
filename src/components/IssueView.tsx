import type { Issue } from '../data';
import { currentMonthKey, formatMonthLabel } from '../utils';
import { IssueContent } from './IssueContent';

interface IssueViewProps {
  issue: Issue;
  previousIssue?: Issue;
  onOpenRelease: (releaseId: string) => void;
  onOpenArtist: (artistId: string) => void;
}

export function IssueView({
  issue,
  previousIssue,
  onOpenRelease,
  onOpenArtist,
}: IssueViewProps) {
  const artistCount = new Set(issue.releases.map((release) => release.artistId)).size;
  const categoryCount = new Set(issue.releases.map((release) => release.category)).size;
  const currentMonth = currentMonthKey();
  const isFallback = currentMonth > issue.month;
  const showPrevious = !isFallback && previousIssue && issue.releases.length <= 3;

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

      {showPrevious && previousIssue && (
        <section className="previous-issue" aria-labelledby="previous-issue-title">
          <div className="previous-issue__divider" role="separator" aria-label="上一期">
            <span className="previous-issue__divider-label">上一期</span>
            <span className="previous-issue__divider-rule" aria-hidden="true" />
            <span>PREVIOUS ISSUE</span>
          </div>

          <header className="previous-issue__header">
            <div>
              <p className="eyebrow">
                PREVIOUS ISSUE / {previousIssue.month.replace('-', '.')} / NO.{' '}
                {String(previousIssue.number).padStart(3, '0')}
              </p>
              <h2 id="previous-issue-title">{formatMonthLabel(previousIssue.month)}</h2>
              <p className="previous-issue__note">
                本期截至 {issue.dataDate.replace(/-/g, '.')} 仅收录 {issue.releases.length}{' '}
                条新作，下面继续展示上一期。
              </p>
            </div>
            <span className="previous-issue__count">{previousIssue.releases.length} 条</span>
          </header>

          <IssueContent
            key={previousIssue.month}
            issue={previousIssue}
            onOpenRelease={onOpenRelease}
            onOpenArtist={onOpenArtist}
          />
        </section>
      )}
    </div>
  );
}
