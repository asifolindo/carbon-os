import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { RefreshCw, Target } from 'lucide-react';
import { PracticeCenterPage } from './PracticeCenterPage';
import { RevisionCenterPage } from './RevisionCenterPage';

type ReviewMode = 'revisions' | 'practice';

/**
 * Unified Review & Recall Space:
 * Combines Spaced Repetition Due Queue and Active Practice / Flashcards / Quizzes
 * into one single daily memory & self-assessment workspace.
 */
export const UnifiedReviewPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialMode = searchParams.get('mode') === 'practice' || searchParams.get('topicId') ? 'practice' : 'revisions';
  const [mode, setMode] = useState<ReviewMode>(initialMode);

  useEffect(() => {
    if (searchParams.get('mode') === 'practice') setMode('practice');
    else if (searchParams.get('mode') === 'revisions') setMode('revisions');
  }, [searchParams]);

  const switchMode = (next: ReviewMode) => {
    setMode(next);
    setSearchParams({ mode: next }, { replace: true });
  };

  return (
    <div className="stack-lg">
      <div className="flex-between flex-wrap">
        <div className="tabs-bar">
          <button
            type="button"
            className={`tab-btn ${mode === 'revisions' ? 'active' : ''}`}
            onClick={() => switchMode('revisions')}
          >
            <RefreshCw size={14} /> Due Spaced Recalls
          </button>
          <button
            type="button"
            className={`tab-btn ${mode === 'practice' ? 'active' : ''}`}
            onClick={() => switchMode('practice')}
          >
            <Target size={14} /> Practice, Quizzes & Flashcards
          </button>
        </div>
        <span style={{ fontSize: 12.5, color: 'var(--muted)' }}>
          {mode === 'revisions'
            ? 'Clear overdue and due-today recalls to lock knowledge into long-term memory.'
            : 'Test active understanding with flashcards, quizzes, scenarios, and coding drills.'}
        </span>
      </div>

      {mode === 'revisions' ? <RevisionCenterPage /> : <PracticeCenterPage />}
    </div>
  );
};
