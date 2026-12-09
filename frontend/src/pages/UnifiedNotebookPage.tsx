import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BookOpen, Library } from 'lucide-react';
import { KnowledgeJournalPage } from './KnowledgeJournalPage';
import { LibraryPage } from './LibraryPage';

type NotebookSection = 'journal' | 'vault';

/**
 * Unified Notebook Space:
 * Combines Own-Words Knowledge Journal with Code Snippets, Saved Resources, Doubts, and Changelog
 * so all personal notes and references live in one calm workspace.
 */
export const UnifiedNotebookPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const hasVaultTab = ['resources', 'snippets', 'doubts', 'changelog'].includes(
    searchParams.get('tab') || ''
  );
  const [section, setSection] = useState<NotebookSection>(hasVaultTab ? 'vault' : 'journal');

  useEffect(() => {
    const tab = searchParams.get('tab');
    if (tab && ['resources', 'snippets', 'doubts', 'changelog'].includes(tab)) {
      setSection('vault');
    } else if (searchParams.get('entryId') || searchParams.get('new')) {
      setSection('journal');
    }
  }, [searchParams]);

  const switchSection = (next: NotebookSection) => {
    setSection(next);
    if (next === 'journal') {
      setSearchParams({}, { replace: true });
    } else {
      setSearchParams({ tab: 'snippets' }, { replace: true });
    }
  };

  return (
    <div className="stack-lg">
      <div className="flex-between flex-wrap">
        <div className="tabs-bar">
          <button
            type="button"
            className={`tab-btn ${section === 'journal' ? 'active' : ''}`}
            onClick={() => switchSection('journal')}
          >
            <BookOpen size={14} /> Knowledge Journal
          </button>
          <button
            type="button"
            className={`tab-btn ${section === 'vault' ? 'active' : ''}`}
            onClick={() => switchSection('vault')}
          >
            <Library size={14} /> Snippets, Resources & Doubts
          </button>
        </div>
        <span style={{ fontSize: 12.5, color: 'var(--muted)' }}>
          {section === 'journal'
            ? 'Explain concepts in your own words with versioned snapshots.'
            : 'Reusable code snippets, saved documentation, open doubts, and activity log.'}
        </span>
      </div>

      {section === 'journal' ? <KnowledgeJournalPage /> : <LibraryPage />}
    </div>
  );
};
