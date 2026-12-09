import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Layers, Network } from 'lucide-react';
import { HiveMindPage } from './HiveMindPage';
import { TopicManagerPage } from './TopicManagerPage';

type TopicsHubView = 'hivemind' | 'directory';

/**
 * Unified Topics Space:
 * Combines the visual `shortest_path()` Hive Mind constellation map with the
 * searchable All Topics directory (1-click status updates & status filters).
 */
export const UnifiedTopicsHubPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialView: TopicsHubView =
    searchParams.get('view') === 'directory' ||
    (Boolean(searchParams.get('status')) && searchParams.get('view') !== 'hivemind')
      ? 'directory'
      : 'hivemind';
  const [view, setView] = useState<TopicsHubView>(initialView);

  useEffect(() => {
    const paramView = searchParams.get('view');
    if (paramView === 'hivemind' || paramView === 'directory') {
      setView(paramView);
    } else if (searchParams.get('topicId') && !paramView) {
      setView('directory');
    }
  }, [searchParams]);

  const switchView = (next: TopicsHubView) => {
    setView(next);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('view', next);
    setSearchParams(nextParams, { replace: true });
  };

  return (
    <div className="stack-lg">
      <div className="flex-between flex-wrap" style={{ paddingBottom: 4 }}>
        <div className="tabs-bar">
          <button
            type="button"
            className={`tab-btn ${view === 'hivemind' ? 'active' : ''}`}
            onClick={() => switchView('hivemind')}
          >
            <Network size={14} /> Hive Mind Constellation
          </button>
          <button
            type="button"
            className={`tab-btn ${view === 'directory' ? 'active' : ''}`}
            onClick={() => switchView('directory')}
          >
            <Layers size={14} /> All Topics & Status Filter
          </button>
        </div>
        <span style={{ fontSize: 12.5, color: 'var(--muted)' }}>
          {view === 'hivemind'
            ? 'Click any topic milestone along the constellation to open it directly.'
            : 'Update topic status in 1 click (Mastered, Have Problems, Needs Practice) and filter anytime.'}
        </span>
      </div>

      {view === 'hivemind' ? (
        <HiveMindPage embedded onSwitchToDirectory={() => switchView('directory')} />
      ) : (
        <TopicManagerPage />
      )}
    </div>
  );
};
