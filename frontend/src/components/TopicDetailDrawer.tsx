import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Clock,
  Code2,
  ExternalLink,
  FolderKanban,
  HelpCircle,
  Network,
  Play,
  RefreshCw,
  Target,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import type { TopicDetailDto, TopicStatus } from '../types/api';
import { formatDateShort, formatMinutes, formatStatusLabel } from '../utils/formatters';
import { CodeBlockCard, MarkdownView, StatusBadge } from './ui/Primitives';

const ALL_STATUSES: TopicStatus[] = [
  'NotStarted',
  'Learning',
  'HaveProblems',
  'NeedsPractice',
  'RevisionDue',
  'Mastered',
];

export const TopicDetailDrawer: React.FC = () => {
  const { inspectedTopicId, setInspectedTopicId, openTimerDrawer, refreshCoreData, notify } = useApp();
  const navigate = useNavigate();
  const [detail, setDetail] = useState<TopicDetailDto | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'overview' | 'journal' | 'practice' | 'connections' | 'library'>('overview');
  const [overrideReason, setOverrideReason] = useState('');
  const [showManualPrompt, setShowManualPrompt] = useState(false);

  const loadDetail = async (id: number) => {
    setLoading(true);
    try {
      const data = await api.getTopicDetail(id);
      setDetail(data);
    } catch (err: any) {
      notify(err.message || 'Failed to load topic details', 'error');
      setInspectedTopicId(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (inspectedTopicId) {
      setActiveTab('overview');
      setShowManualPrompt(false);
      loadDetail(inspectedTopicId);
    } else {
      setDetail(null);
    }
  }, [inspectedTopicId]);

  if (!inspectedTopicId) return null;

  const handleStatusChange = async (nextStatus: TopicStatus, forceManual = false) => {
    if (!detail) return;
    try {
      await api.updateTopicStatus(detail.topic.id, nextStatus, forceManual, overrideReason || undefined);
      notify(`Updated ${detail.topic.name} to ${formatStatusLabel(nextStatus)}`);
      setShowManualPrompt(false);
      await Promise.all([loadDetail(detail.topic.id), refreshCoreData()]);
    } catch (err: any) {
      if (nextStatus === 'Mastered' && !forceManual) {
        setShowManualPrompt(true);
      }
      notify(err.message || 'Status change blocked', 'error');
    }
  };

  const handleScheduleRevision = async () => {
    if (!detail) return;
    try {
      await api.scheduleRevision(detail.topic.id, 1);
      notify(`Scheduled ${detail.topic.name} for spaced repetition revision.`);
      await Promise.all([loadDetail(detail.topic.id), refreshCoreData()]);
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Topic 360 Dossier"
      onClick={(e) => {
        if (e.target === e.currentTarget) setInspectedTopicId(null);
      }}
    >
      <div className="drawer-panel">
        {loading || !detail ? (
          <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>
            Loading unified topic dossier...
          </div>
        ) : (
          <div className="stack-lg">
            {/* Header */}
            <div className="flex-between" style={{ alignItems: 'flex-start' }}>
              <div>
                <div className="flex-row flex-wrap" style={{ marginBottom: 8 }}>
                  <span className="badge" style={{ borderColor: detail.topic.sectorColor, color: detail.topic.sectorColor }}>
                    {detail.topic.sectorName}
                  </span>
                  <span className="badge">{detail.topic.technologyName}</span>
                  {detail.topic.subjectModuleName && <span className="badge">{detail.topic.subjectModuleName}</span>}
                  <span className="badge">{detail.topic.difficulty}</span>
                  <StatusBadge status={detail.topic.status} manual={detail.topic.isManualStatusOverride} />
                </div>
                <h2 style={{ margin: 0, fontSize: 23, fontWeight: 800 }}>{detail.topic.name}</h2>
                <p style={{ margin: '6px 0 0', color: 'var(--text-muted)' }}>{detail.topic.description}</p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setInspectedTopicId(null)}
                aria-label="Close dossier"
              >
                <X size={19} />
              </button>
            </div>

            {/* Quick Cross-Module Actions */}
            <div className="flex-row flex-wrap">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  const tid = detail.topic.id;
                  setInspectedTopicId(null);
                  openTimerDrawer(tid);
                }}
              >
                <Play size={14} /> Start Focus Timer
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  const tid = detail.topic.id;
                  setInspectedTopicId(null);
                  navigate(`/notebook?topicId=${tid}&new=1`);
                }}
              >
                <BookOpen size={14} /> Write Journal Entry
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  const tid = detail.topic.id;
                  setInspectedTopicId(null);
                  navigate(`/review?mode=practice&topicId=${tid}`);
                }}
              >
                <Target size={14} /> Practice Concept
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  const tid = detail.topic.id;
                  setInspectedTopicId(null);
                  navigate(`/topics?view=hivemind&topicId=${tid}`);
                }}
              >
                <Network size={14} /> View in Hive Mind
              </button>
              {!detail.revisionSchedule && (
                <button type="button" className="btn btn-sm" onClick={handleScheduleRevision}>
                  <RefreshCw size={14} /> Add to Revision Queue
                </button>
              )}
            </div>

            {/* Status Switcher & Measured Evidence vs Manual Override */}
            <div className="glass-card" style={{ padding: 16 }}>
              <div className="flex-between flex-wrap" style={{ marginBottom: 10 }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 13.5 }}>Learning Status & Measured Evidence</div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                    Evidence Score: <strong>{detail.topic.evidence.evidenceScorePercent}%</strong> • Recommended:{' '}
                    <strong>{formatStatusLabel(detail.topic.evidence.recommendedStatus)}</strong>
                  </div>
                </div>
                <div className="flex-row flex-wrap">
                  {ALL_STATUSES.map((st) => (
                    <button
                      key={st}
                      type="button"
                      className={`btn btn-sm ${detail.topic.status === st ? 'btn-primary' : ''}`}
                      onClick={() => handleStatusChange(st, false)}
                    >
                      {formatStatusLabel(st)}
                    </button>
                  ))}
                </div>
              </div>

              {showManualPrompt && (
                <div
                  style={{
                    marginTop: 12,
                    padding: 12,
                    borderRadius: 12,
                    background: 'rgba(245, 158, 11, 0.12)',
                    border: '1px solid rgba(245, 158, 11, 0.35)',
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 6, color: 'var(--warning)' }}>
                    Measured Mastery Evidence Incomplete — Confirm Manual Override?
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginBottom: 8 }}>
                    Missing: {detail.topic.evidence.missingForMastery.join(' • ')}
                  </div>
                  <div className="flex-row">
                    <input
                      className="input"
                      placeholder="Reason for manual override (e.g., prior work experience)..."
                      value={overrideReason}
                      onChange={(e) => setOverrideReason(e.target.value)}
                    />
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() => handleStatusChange('Mastered', true)}
                    >
                      Override to Mastered
                    </button>
                  </div>
                </div>
              )}

              {/* 5 Evidence Pillars */}
              <div className="grid-3" style={{ marginTop: 12, gap: 8 }}>
                {[
                  { label: 'Study Time (≥15m)', ok: detail.topic.evidence.hasStudyEvidence },
                  { label: 'Own-Words Journal', ok: detail.topic.evidence.hasUnderstandingEvidence },
                  { label: 'Practice Passed', ok: detail.topic.evidence.hasPracticeEvidence },
                  { label: 'Spaced Recall', ok: detail.topic.evidence.hasRecallEvidence },
                  { label: 'Applied in Project', ok: detail.topic.evidence.hasAppliedEvidence },
                ].map((p) => (
                  <div
                    key={p.label}
                    className="flex-row"
                    style={{
                      fontSize: 12.5,
                      padding: '6px 10px',
                      borderRadius: 9,
                      background: p.ok ? 'rgba(93, 240, 168, 0.1)' : 'rgba(154, 166, 196, 0.06)',
                      color: p.ok ? 'var(--accent)' : 'var(--text-muted)',
                    }}
                  >
                    <CheckCircle2 size={14} />
                    <span>{p.label}</span>
                  </div>
                ))}
              </div>

              {detail.topic.evidence.gapWarnings.length > 0 && (
                <div style={{ marginTop: 10 }}>
                  {detail.topic.evidence.gapWarnings.map((w, idx) => (
                    <div
                      key={idx}
                      className="flex-row"
                      style={{ fontSize: 12.5, color: 'var(--warning)', marginTop: 4 }}
                    >
                      <AlertTriangle size={14} />
                      <span>{w}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Sub-tabs inside 360 Dossier */}
            <div className="tabs-bar">
              <button
                type="button"
                className={`tab-btn ${activeTab === 'overview' ? 'active' : ''}`}
                onClick={() => setActiveTab('overview')}
              >
                Overview & Projects ({detail.projects.length})
              </button>
              <button
                type="button"
                className={`tab-btn ${activeTab === 'journal' ? 'active' : ''}`}
                onClick={() => setActiveTab('journal')}
              >
                Journal ({detail.journalEntries.length})
              </button>
              <button
                type="button"
                className={`tab-btn ${activeTab === 'practice' ? 'active' : ''}`}
                onClick={() => setActiveTab('practice')}
              >
                Practice & Revision ({detail.practiceRecords.length + detail.revisionHistory.length})
              </button>
              <button
                type="button"
                className={`tab-btn ${activeTab === 'connections' ? 'active' : ''}`}
                onClick={() => setActiveTab('connections')}
              >
                Connections ({detail.incomingRelationships.length + detail.outgoingRelationships.length})
              </button>
              <button
                type="button"
                className={`tab-btn ${activeTab === 'library' ? 'active' : ''}`}
                onClick={() => setActiveTab('library')}
              >
                Library ({detail.resources.length + detail.codeSnippets.length + detail.doubts.length})
              </button>
            </div>

            {activeTab === 'overview' && (
              <div className="stack-md">
                <div className="grid-3">
                  <div className="glass-card" style={{ padding: 14 }}>
                    <div className="stat-label">Tracked Study</div>
                    <div className="stat-value" style={{ fontSize: 22 }}>
                      {formatMinutes(detail.topic.actualStudyMinutes)}
                    </div>
                    <div className="stat-meta">Est. {formatMinutes(detail.topic.estimatedMinutes)}</div>
                  </div>
                  <div className="glass-card" style={{ padding: 14 }}>
                    <div className="stat-label">Next Revision</div>
                    <div className="stat-value" style={{ fontSize: 18 }}>
                      {detail.revisionSchedule ? formatDateShort(detail.revisionSchedule.nextRevisionDueUtc) : 'Not scheduled'}
                    </div>
                    <div className="stat-meta">
                      {detail.revisionSchedule
                        ? `Interval: ${detail.revisionSchedule.currentIntervalDays}d`
                        : 'Click Add to Revision Queue above'}
                    </div>
                  </div>
                  <div className="glass-card" style={{ padding: 14 }}>
                    <div className="stat-label">Applied Projects</div>
                    <div className="stat-value" style={{ fontSize: 22 }}>
                      {detail.projects.length}
                    </div>
                    <div className="stat-meta">{detail.studySessions.length} logged study sessions</div>
                  </div>
                </div>

                <div>
                  <h3 className="section-title">
                    <FolderKanban size={16} /> Applied in Projects
                  </h3>
                  {detail.projects.length === 0 ? (
                    <div style={{ color: 'var(--text-subtle)', fontSize: 13 }}>
                      Not linked to any projects yet. Apply this concept in Projects & Coding Practice.
                    </div>
                  ) : (
                    <div className="stack-sm">
                      {detail.projects.map((p) => (
                        <div key={p.projectId} className="glass-card" style={{ padding: 14 }}>
                          <div className="flex-between">
                            <strong>{p.projectName}</strong>
                            <span className="badge">{p.applicationLevel}</span>
                          </div>
                          {p.skillsDemonstrated && (
                            <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>
                              {p.skillsDemonstrated}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h3 className="section-title">
                    <Clock size={16} /> Study History
                  </h3>
                  {detail.studySessions.length === 0 ? (
                    <div style={{ color: 'var(--text-subtle)', fontSize: 13 }}>No study sessions recorded yet.</div>
                  ) : (
                    <div className="stack-sm">
                      {detail.studySessions.map((s) => (
                        <div key={s.id} className="glass-card" style={{ padding: 12 }}>
                          <div className="flex-between">
                            <strong>
                              {formatMinutes(s.durationMinutes)} • {s.sessionType}
                            </strong>
                            <span style={{ fontSize: 12, color: 'var(--text-subtle)' }}>
                              {formatDateShort(s.startTimeUtc)} • Focus {s.focusRating}/5
                            </span>
                          </div>
                          {s.notes && (
                            <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>{s.notes}</div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'journal' && (
              <div className="stack-md">
                {detail.journalEntries.length === 0 ? (
                  <div style={{ color: 'var(--text-subtle)' }}>
                    No Knowledge Journal entries for this topic yet.
                  </div>
                ) : (
                  detail.journalEntries.map((j) => (
                    <div key={j.id} className="glass-card">
                      <div className="flex-between" style={{ marginBottom: 8 }}>
                        <strong>{j.title}</strong>
                        <span className="badge">
                          v{j.currentVersionNumber} • Self-eval {j.selfEvaluationRating}/5
                        </span>
                      </div>
                      <MarkdownView content={j.personalExplanation || j.freeformContent} />
                      {j.codeExamples && (
                        <div style={{ marginTop: 10 }}>
                          <MarkdownView content={j.codeExamples} />
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}

            {activeTab === 'practice' && (
              <div className="stack-md">
                <h3 className="section-title">Practice Attempts</h3>
                {detail.practiceRecords.length === 0 ? (
                  <div style={{ color: 'var(--text-subtle)' }}>No practice attempts recorded yet.</div>
                ) : (
                  detail.practiceRecords.map((pr) => (
                    <div key={pr.id} className="glass-card" style={{ padding: 14 }}>
                      <div className="flex-between">
                        <strong>
                          {pr.practiceType} • {pr.outcome}
                        </strong>
                        <span className="badge">
                          Self {pr.selfRating}/5
                          {pr.objectiveScorePercent != null ? ` • Score ${pr.objectiveScorePercent}%` : ''}
                        </span>
                      </div>
                      <div style={{ fontSize: 13, marginTop: 6 }}>{pr.questionOrTask}</div>
                      {pr.mistakes && (
                        <div style={{ fontSize: 12.5, color: 'var(--danger)', marginTop: 4 }}>
                          Mistakes: {pr.mistakes}
                        </div>
                      )}
                    </div>
                  ))
                )}

                <h3 className="section-title">Revision History</h3>
                {detail.revisionHistory.length === 0 ? (
                  <div style={{ color: 'var(--text-subtle)' }}>No revisions completed yet.</div>
                ) : (
                  detail.revisionHistory.map((rev) => (
                    <div key={rev.id} className="glass-card" style={{ padding: 12 }}>
                      <div className="flex-between">
                        <span>{rev.promptTypeUsed}</span>
                        <span className="badge">
                          Recall {rev.recallQuality}/5 • {rev.previousIntervalDays}d → {rev.newIntervalDays}d
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeTab === 'connections' && (
              <div className="stack-md">
                <h3 className="section-title">Incoming Prerequisites & Links</h3>
                {detail.incomingRelationships.length === 0 ? (
                  <div style={{ color: 'var(--text-subtle)' }}>No incoming connections.</div>
                ) : (
                  detail.incomingRelationships.map((r) => (
                    <div key={r.id} className="glass-card flex-between" style={{ padding: 12 }}>
                      <div>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => setInspectedTopicId(r.sourceTopicId)}
                        >
                          <strong>{r.sourceTopicName}</strong>
                        </button>{' '}
                        <span className="badge">{r.relationshipType}</span>{' '}
                        <span style={{ color: 'var(--text-muted)', fontSize: 12.5 }}>{r.label}</span>
                      </div>
                      {r.isCrossSector && <span className="badge">Cross-Sector</span>}
                    </div>
                  ))
                )}

                <h3 className="section-title">Outgoing Connections & Dependents</h3>
                {detail.outgoingRelationships.length === 0 ? (
                  <div style={{ color: 'var(--text-subtle)' }}>No outgoing connections.</div>
                ) : (
                  detail.outgoingRelationships.map((r) => (
                    <div key={r.id} className="glass-card flex-between" style={{ padding: 12 }}>
                      <div>
                        <span className="badge">{r.relationshipType}</span>{' '}
                        <span style={{ color: 'var(--text-muted)', fontSize: 12.5 }}>{r.label}</span> →{' '}
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => setInspectedTopicId(r.targetTopicId)}
                        >
                          <strong>{r.targetTopicName}</strong>
                        </button>
                      </div>
                      {r.isCrossSector && <span className="badge">Cross-Sector</span>}
                    </div>
                  ))
                )}
              </div>
            )}

            {activeTab === 'library' && (
              <div className="stack-md">
                <h3 className="section-title">
                  <ExternalLink size={15} /> Resources ({detail.resources.length})
                </h3>
                {detail.resources.map((res) => (
                  <div key={res.id} className="glass-card" style={{ padding: 12 }}>
                    <div className="flex-between">
                      <a href={res.urlOrReference} target="_blank" rel="noreferrer">
                        <strong>{res.title}</strong>
                      </a>
                      <span className="badge">{res.resourceType}</span>
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 4 }}>{res.description}</div>
                  </div>
                ))}

                <h3 className="section-title">
                  <Code2 size={15} /> Code Snippets ({detail.codeSnippets.length})
                </h3>
                {detail.codeSnippets.map((sn) => (
                  <div key={sn.id} className="stack-sm">
                    <div style={{ fontWeight: 700 }}>{sn.title}</div>
                    <CodeBlockCard code={sn.code} language={sn.language} />
                  </div>
                ))}

                <h3 className="section-title">
                  <HelpCircle size={15} /> Doubts ({detail.doubts.length})
                </h3>
                {detail.doubts.map((d) => (
                  <div key={d.id} className="glass-card" style={{ padding: 12 }}>
                    <div className="flex-between">
                      <strong>{d.question}</strong>
                      <span className="badge">{d.status}</span>
                    </div>
                    {d.finalExplanation && (
                      <div style={{ fontSize: 12.5, color: 'var(--accent)', marginTop: 6 }}>
                        Resolution: {d.finalExplanation}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
