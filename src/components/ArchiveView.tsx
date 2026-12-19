import { useState } from 'react';
import type { Issue } from '../data';
import { formatMonthLabel } from '../utils';
import { IssueContent } from './IssueContent';

interface ArchiveViewProps {
  issues: Issue[];
  onOpenRelease: (releaseId: string) => void;
  onOpenArtist: (artistId: string) => void;
}

export function ArchiveView({ issues, onOpenRelease, onOpenArtist }: ArchiveViewProps) {
  const [selectedMonth, setSelectedMonth] = useState(issues[0]?.month ?? '');
  const selected = issues.find((issue) => issue.month === selectedMonth) ?? issues[0];

  return (
    <div className="view archive-view">
      <header className="page-intro">
        <div className="page-intro__copy">
          <p className="eyebrow">ARCHIVE / PREVIOUS ISSUES</p>
          <h1>往期</h1>
        </div>
        <div className="band-count">
          <strong>{issues.length}</strong>
          <span>/ 期</span>
        </div>
      </header>

      {issues.length === 0 || !selected ? (
        <div className="empty-state empty-state--lined">
          <p className="eyebrow">NO ARCHIVE YET</p>
          <h2>还没有往期</h2>
          <p>新一期有新内容后，这一期会自动移到这里。</p>
        </div>
      ) : (
        <>
          <div className="month-switch" role="group" aria-label="选择往期月份">
            {issues.map((issue) => (
              <button
                key={issue.month}
                type="button"
                className={`month-switch__btn${
                  issue.month === selected.month ? ' month-switch__btn--active' : ''
                }`}
                onClick={() => setSelectedMonth(issue.month)}
                aria-pressed={issue.month === selected.month}
              >
                <span>{formatMonthLabel(issue.month)}</span>
                <small>NO. {String(issue.number).padStart(3, '0')} · {issue.releases.length} 条</small>
              </button>
            ))}
          </div>

          <section className="archive-issue" aria-label={formatMonthLabel(selected.month)}>
            <IssueContent
              key={selected.month}
              issue={selected}
              onOpenRelease={onOpenRelease}
              onOpenArtist={onOpenArtist}
            />
          </section>
        </>
      )}
    </div>
  );
}
