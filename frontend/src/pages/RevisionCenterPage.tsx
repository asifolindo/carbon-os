import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Eye,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import type { RevisionQueuePayload, RevisionScheduleDto } from '../types/api';
import { formatDateShort, formatDateTimeShort } from '../utils/formatters';
import { EmptyState, Modal, StatusBadge } from '../components/ui/Primitives';

const REVISION_PROMPTS = [
  'Explain the concept without notes',
  'Recall the important architectural details',
  'Identify edge cases or forgotten information',
  'Apply the concept to a practical full-stack scenario',
  'Write or sketch a quick code snippet from memory',
];

const RECALL_LABELS: Record<number, { title: string; effect: string }> = {
  1: { title: '1 — Forgot / Blackout', effect: 'Resets interval to step 1 (1d) & flags Needs Practice' },
  2: { title: '2 — Struggled Significantly', effect: 'Shortens interval earlier & flags Needs Practice' },
  3: { title: '3 — Good Recall with Effort', effect: 'Advances cautiously along configured interval ladder' },
  4: { title: '4 — Strong, Accurate Recall', effect: 'Advances cleanly to next spaced interval' },
  5: { title: '5 — Instant Mastery Recall', effect: 'Accelerates interval & contributes to Mastered status' },
};

export const RevisionCenterPage: React.FC = () => {
  const { topics, dataVersion, setInspectedTopicId, refreshCoreData, notify } = useApp();

  const [queue, setQueue] = useState<RevisionQueuePayload | null>(null);
  const [enrollTopicId, setEnrollTopicId] = useState<number | ''>('');

  // Guided Revision Session Modal
  const [activeRev, setActiveRev] = useState<RevisionScheduleDto | null>(null);
  const [promptUsed, setPromptUsed] = useState(REVISION_PROMPTS[0]);
  const [recallNotes, setRecallNotes] = useState('');
  const [forgottenDetails, setForgottenDetails] = useState('');
  const [recallQuality, setRecallQuality] = useState(4);
  const [durationMins, setDurationMins] = useState(10);
  const [hintRevealed, setHintRevealed] = useState(false);

  const loadQueue = async () => {
    try {
      const data = await api.getRevisionQueue();
      setQueue(data);
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  useEffect(() => {
    loadQueue();
  }, [dataVersion]);

  const scheduledTopicIds = new Set([
    ...(queue?.overdue.map((x) => x.topicId) || []),
    ...(queue?.dueToday.map((x) => x.topicId) || []),
    ...(queue?.upcoming.map((x) => x.topicId) || []),
  ]);

  const unscheduledTopics = topics.filter((t) => !scheduledTopicIds.has(t.id));

  const startRevisionSession = (item: RevisionScheduleDto) => {
    setActiveRev(item);
    setPromptUsed(REVISION_PROMPTS[0]);
    setRecallNotes('');
    setForgottenDetails('');
    setRecallQuality(4);
    setDurationMins(10);
    setHintRevealed(false);
  };

  const handleCompleteRevision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRev) return;
    try {
      const res = await api.completeRevision({
        topicId: activeRev.topicId,
        promptTypeUsed: promptUsed,
        recallNotes,
        forgottenDetails,
        recallQuality,
        durationMinutes: durationMins,
      });
      notify(
        `Revision complete! Next recall for ${res.topicName} scheduled in ${res.newIntervalDays} day(s).`
      );
      setActiveRev(null);
      await Promise.all([refreshCoreData(), loadQueue()]);
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const handleEnroll = async () => {
    if (enrollTopicId === '') return;
    try {
      await api.scheduleRevision(Number(enrollTopicId));
      setEnrollTopicId('');
      notify('Topic enrolled into Spaced Repetition schedule.');
      await Promise.all([refreshCoreData(), loadQueue()]);
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  if (!queue) {
    return <div className="glass-card">Loading spaced repetition engine...</div>;
  }

  const renderScheduleCard = (item: RevisionScheduleDto, highlight?: 'overdue' | 'today') => (
    <div
      key={item.id}
      className="glass-card flex-between flex-wrap"
      style={{
        padding: '15px 18px',
        borderColor:
          highlight === 'overdue'
            ? 'rgba(251, 113, 133, 0.42)'
            : highlight === 'today'
            ? 'rgba(192, 132, 252, 0.42)'
            : 'var(--border-glass)',
      }}
    >
      <div style={{ flex: 1, minWidth: 240 }}>
        <div className="flex-row flex-wrap" style={{ marginBottom: 4 }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ padding: 0, fontWeight: 800, fontSize: 15.5, color: 'var(--text-primary)' }}
            onClick={() => setInspectedTopicId(item.topicId)}
          >
            {item.topicName}
          </button>
          <span className="badge">{item.technologyName}</span>
          <StatusBadge status={item.topicStatus} />
        </div>
        <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
          Current Interval: <strong>{item.currentIntervalDays}d</strong> • Completed Revisions:{' '}
          <strong>{item.totalRevisionsCompleted}</strong> • Due:{' '}
          <strong>{formatDateShort(item.nextRevisionDueUtc)}</strong>
          {item.consecutiveStruggles > 0 && (
            <span style={{ color: 'var(--warning)', marginLeft: 8 }}>
              ({item.consecutiveStruggles} recent struggle)
            </span>
          )}
        </div>
      </div>
      <button type="button" className="btn btn-primary btn-sm" onClick={() => startRevisionSession(item)}>
        <RefreshCw size={14} /> Run Recall Session
      </button>
    </div>
  );

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">Revision & Retention Center</h1>
          <p className="page-subtitle">
            Adaptive spaced repetition queue. Configured ladder:{' '}
            <strong style={{ color: 'var(--accent)', fontFamily: 'var(--font-mono)' }}>
              {queue.configuredIntervalsDays.map((d) => `${d}d`).join(' → ')}
            </strong>{' '}
            (customizable in Settings).
          </p>
        </div>

        <div className="flex-row">
          <select
            className="select"
            style={{ width: 240 }}
            value={enrollTopicId}
            onChange={(e) => setEnrollTopicId(e.target.value ? Number(e.target.value) : '')}
          >
            <option value="">Enroll topic in revisions...</option>
            {unscheduledTopics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.technologyName})
              </option>
            ))}
          </select>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={enrollTopicId === ''}
            onClick={handleEnroll}
          >
            <Plus size={15} /> Schedule
          </button>
        </div>
      </div>

      {/* Summary Counters */}
      <div className="grid-4">
        <div className="glass-card">
          <div className="stat-label" style={{ color: 'var(--danger)' }}>
            Overdue
          </div>
          <div className="stat-value">{queue.overdue.length}</div>
          <div className="stat-meta">Highest retention decay priority</div>
        </div>
        <div className="glass-card">
          <div className="stat-label" style={{ color: '#c084fc' }}>
            Due Today
          </div>
          <div className="stat-value">{queue.dueToday.length}</div>
          <div className="stat-meta">Ready for active recall check</div>
        </div>
        <div className="glass-card">
          <div className="stat-label">Upcoming Scheduled</div>
          <div className="stat-value">{queue.upcoming.length}</div>
          <div className="stat-meta">Consolidating in long-term memory</div>
        </div>
        <div className="glass-card">
          <div className="stat-label">Completed Recalls</div>
          <div className="stat-value">{queue.history.length}</div>
          <div className="stat-meta">Historical recall reviews logged</div>
        </div>
      </div>

      {/* OVERDUE */}
      {queue.overdue.length > 0 && (
        <div className="stack-sm">
          <h2 className="section-title" style={{ color: 'var(--danger)', margin: 0 }}>
            <AlertCircle size={17} /> Overdue Revisions ({queue.overdue.length})
          </h2>
          {queue.overdue.map((item) => renderScheduleCard(item, 'overdue'))}
        </div>
      )}

      {/* DUE TODAY */}
      <div className="stack-sm">
        <h2 className="section-title" style={{ margin: 0 }}>
          <CheckCircle2 size={17} style={{ color: '#c084fc' }} /> Due Today ({queue.dueToday.length})
        </h2>
        {queue.dueToday.length === 0 ? (
          <EmptyState
            title="Zero revisions left due today"
            description="Your daily retention queue is clear! Enroll new topics or practice upcoming items early."
          />
        ) : (
          queue.dueToday.map((item) => renderScheduleCard(item, 'today'))
        )}
      </div>

      {/* UPCOMING & RECENT HISTORY */}
      <div className="grid-2">
        <div className="glass-card stack-md">
          <h3 className="section-title" style={{ margin: 0 }}>
            <Calendar size={16} /> Upcoming Schedule ({queue.upcoming.length})
          </h3>
          {queue.upcoming.length === 0 ? (
            <div style={{ color: 'var(--text-subtle)', fontSize: 13 }}>No upcoming revisions scheduled.</div>
          ) : (
            <div className="stack-sm">
              {queue.upcoming.map((item) => renderScheduleCard(item))}
            </div>
          )}
        </div>

        <div className="glass-card stack-md">
          <h3 className="section-title" style={{ margin: 0 }}>
            Recently Completed Revisions ({queue.history.length})
          </h3>
          {queue.history.length === 0 ? (
            <div style={{ color: 'var(--text-subtle)', fontSize: 13 }}>No completed revisions yet.</div>
          ) : (
            <div className="stack-sm">
              {queue.history.map((h) => (
                <div key={h.id} className="glass-card" style={{ padding: 12 }}>
                  <div className="flex-between">
                    <strong>{h.topicName}</strong>
                    <span className="badge">
                      Recall {h.recallQuality}/5 • {h.previousIntervalDays}d → {h.newIntervalDays}d
                    </span>
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 4 }}>
                    {h.promptTypeUsed} • {formatDateTimeShort(h.revisedAtUtc)}
                  </div>
                  {h.forgottenDetails && (
                    <div style={{ fontSize: 12, color: 'var(--warning)', marginTop: 3 }}>
                      Forgotten: {h.forgottenDetails}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* GUIDED REVISION WORKFLOW MODAL */}
      <Modal
        open={Boolean(activeRev)}
        wide
        title={`Guided Recall Session — ${activeRev?.topicName || ''}`}
        onClose={() => setActiveRev(null)}
      >
        {activeRev && (
          <form className="stack-md" onSubmit={handleCompleteRevision}>
            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">Active Recall Prompt</label>
                <select className="select" value={promptUsed} onChange={(e) => setPromptUsed(e.target.value)}>
                  {REVISION_PROMPTS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Time Spent (minutes)</label>
                <input
                  type="number"
                  className="input"
                  min={1}
                  max={120}
                  value={durationMins}
                  onChange={(e) => setDurationMins(Number(e.target.value))}
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Step 1: Write What You Recall Without Notes</label>
              <textarea
                className="textarea"
                rows={4}
                required
                placeholder="Retrieve the core mechanics, trade-offs, and syntax from memory first..."
                value={recallNotes}
                onChange={(e) => setRecallNotes(e.target.value)}
              />
            </div>

            <div>
              {!hintRevealed ? (
                <button type="button" className="btn btn-sm" onClick={() => setHintRevealed(true)}>
                  <Eye size={14} /> Step 2: Reveal Journal Key Takeaways to Verify Accuracy
                </button>
              ) : (
                <div
                  style={{
                    padding: 13,
                    borderRadius: 12,
                    background: 'rgba(93, 240, 168, 0.09)',
                    border: '1px solid var(--accent-border)',
                  }}
                >
                  <div className="stat-label" style={{ color: 'var(--accent)', marginBottom: 4 }}>
                    Saved Journal Takeaways
                  </div>
                  <div style={{ fontSize: 13.5 }}>
                    {activeRev.keyTakeawaysHint ||
                      'No Knowledge Journal entry written for this topic yet. Consider adding one after this session!'}
                  </div>
                </div>
              )}
            </div>

            <div className="form-group">
              <label className="form-label">Step 3: Note Any Forgotten Details or Nuances</label>
              <input
                className="input"
                placeholder="What slipped your mind, if anything?"
                value={forgottenDetails}
                onChange={(e) => setForgottenDetails(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Step 4: Rate Recall Quality (1–5) to Schedule Next Interval</label>
              <div className="stack-sm">
                {[1, 2, 3, 4, 5].map((q) => (
                  <label
                    key={q}
                    className={`glass-card flex-between ${recallQuality === q ? 'accent-glow' : ''}`}
                    style={{ padding: '10px 14px', cursor: 'pointer' }}
                  >
                    <span className="flex-row">
                      <input
                        type="radio"
                        name="recallQ"
                        checked={recallQuality === q}
                        onChange={() => setRecallQuality(q)}
                      />
                      <strong>{RECALL_LABELS[q].title}</strong>
                    </span>
                    <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{RECALL_LABELS[q].effect}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="flex-row" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="btn" onClick={() => setActiveRev(null)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                Complete Revision & Reschedule
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
