import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FolderKanban,
  Network,
  Play,
  RefreshCw,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import type { AnalyticsOverviewDto, DashboardSummaryDto } from '../types/api';
import { formatMinutes } from '../utils/formatters';
import { Modal, StatusBadge } from '../components/ui/Primitives';

interface WidgetConfig {
  studyOverview: boolean;
  dailyActivity: boolean;
  learningProgress: boolean;
}

const DEFAULT_WIDGETS: WidgetConfig = {
  studyOverview: true,
  dailyActivity: true,
  learningProgress: true,
};

export const DashboardPage: React.FC = () => {
  const {
    settings,
    dataVersion,
    setInspectedTopicId,
    openTimerDrawer,
    refreshCoreData,
    applySettingsLocally,
    notify,
  } = useApp();
  const navigate = useNavigate();

  const [data, setData] = useState<DashboardSummaryDto | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsOverviewDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [trendRange, setTrendRange] = useState<'14d' | '12w' | '6m'>('14d');

  // Customize Home Modal
  const [configOpen, setConfigOpen] = useState(false);
  const [widgets, setWidgets] = useState<WidgetConfig>(DEFAULT_WIDGETS);

  useEffect(() => {
    if (settings?.dashboardWidgetsJson) {
      try {
        setWidgets({ ...DEFAULT_WIDGETS, ...JSON.parse(settings.dashboardWidgetsJson) });
      } catch {
        setWidgets(DEFAULT_WIDGETS);
      }
    }
  }, [settings]);

  const loadHome = async () => {
    setLoading(true);
    try {
      const [dash, ana] = await Promise.all([api.getDashboard(), api.getAnalytics()]);
      setData(dash);
      setAnalytics(ana);
    } catch (err: any) {
      notify(err.message || 'Failed to load Home workspace', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHome();
  }, [dataVersion]);

  const handleClearDemo = async () => {
    if (
      !window.confirm(
        'Remove all starter demonstration sessions, journal entries, practice attempts, and demo projects while keeping the 8-sector .NET Full-Stack curriculum?'
      )
    ) {
      return;
    }
    try {
      const res = await api.clearDemoData();
      notify(res.message);
      await refreshCoreData();
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const handleSaveWidgets = async (next: WidgetConfig) => {
    setWidgets(next);
    if (!settings) return;
    try {
      const updated = await api.updateSettings({
        ...settings,
        dashboardWidgetsJson: JSON.stringify(next),
      });
      applySettingsLocally(updated);
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  if (loading || !data || !analytics) {
    return (
      <div className="story-section" style={{ textAlign: 'center', color: 'var(--muted)' }}>
        Synchronizing learning workspace...
      </div>
    );
  }

  const dailyPct = Math.min(100, Math.round((data.todayStudyMinutes / Math.max(1, data.dailyTargetMinutes)) * 100));
  const weeklyPct = Math.min(100, Math.round((data.weeklyStudyMinutes / Math.max(1, data.weeklyTargetMinutes)) * 100));

  const rawTrendSeries =
    trendRange === '14d'
      ? data.last14DaysTrend.slice(-12)
      : trendRange === '12w'
      ? analytics.weeklyTrends12w
      : analytics.monthlyTrends6m;
  const maxTrendMins = Math.max(60, ...rawTrendSeries.map((d) => d.minutes));

  const topProject = data.activeProjects[0];
  const pendingTasks = topProject
    ? topProject.tasks.filter((t) => t.kanbanStatus !== 'Done').slice(0, 3)
    : [];

  return (
    <div>
      {/* =====================================================================
          STAGE 1: HERO + NEXT TOPIC & DAILY TELEMETRY RIBBON
         ===================================================================== */}
      <section className="ascend-hero">
        <div className="hero-center">
          <span className="eyebrow" data-reveal style={{ ['--rd' as any]: '40ms' }}>
            Personal Learning Operating System
          </span>

          <h1 className="hero-display" data-reveal style={{ ['--rd' as any]: '110ms' }}>
            Compound Mastery,
            <br />
            Not Just <em className="mint-em">Syntax</em>
          </h1>

          <p className="hero-lead" data-reveal style={{ ['--rd' as any]: '190ms' }}>
            {data.activeLearningPathName ? `${data.activeLearningPathName} · ` : ''}
            {data.masteredTopics} of {data.totalTopics} concepts mastered · {data.currentStreakDays}-day streak ·{' '}
            {data.appliedTopicsCount} applied in real code.
          </p>

          {/* Dedicated Open Mobile 3D Hourglass Showcase Window (hidden on desktop, gives unobstructed portrait view on phones) */}
          <div className="mobile-hourglass-stage" aria-hidden="true" />

          {/* Focused Next Topic Card + Primary Actions */}
          {data.recommendedNextTopic ? (
            <div
              className="glass-card accent-glow"
              data-reveal
              style={{
                ['--rd' as any]: '260ms',
                marginTop: 26,
                maxWidth: 640,
                marginInline: 'auto',
                padding: '18px 22px',
                textAlign: 'left',
              }}
            >
              <div className="flex-between flex-wrap" style={{ gap: 12 }}>
                <div style={{ flex: 1, minWidth: 220 }}>
                  <div className="flex-row flex-wrap" style={{ gap: 6, marginBottom: 6 }}>
                    <span className="stat-label" style={{ color: 'var(--accent)', margin: 0 }}>
                      Up Next
                    </span>
                    <span className="badge">{data.recommendedNextTopic.technologyName}</span>
                    <StatusBadge status={data.recommendedNextTopic.status} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setInspectedTopicId(data.recommendedNextTopic!.id)}
                    style={{
                      background: 'none',
                      border: 'none',
                      padding: 0,
                      color: 'var(--ink)',
                      fontSize: 19,
                      fontWeight: 800,
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    {data.recommendedNextTopic.name} →
                  </button>
                </div>

                <div className="flex-row flex-wrap" style={{ gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => openTimerDrawer(data.recommendedNextTopic!.id)}
                  >
                    <Play size={15} /> Start Focus <ArrowRight size={15} />
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => navigate('/topics?view=hivemind')}
                  >
                    <Network size={15} /> Hive Mind
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="hero-cta-row" data-reveal style={{ ['--rd' as any]: '260ms' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => openTimerDrawer()}
              >
                <Play size={16} /> Start Focus Session <ArrowRight size={16} />
              </button>
              <button type="button" className="btn" onClick={() => navigate('/topics?view=hivemind')}>
                <Network size={16} /> Explore Hive Mind
              </button>
            </div>
          )}
        </div>

        {/* 4-Column Daily Telemetry Ribbon */}
        {widgets.studyOverview && (
          <div className="hero-ribbon" data-reveal style={{ ['--rd' as any]: '360ms' }}>
            <div className="ribbon-cell">
              <div className="stat-label">Today's Study</div>
              <div className="stat-value" style={{ fontSize: 28 }}>
                {formatMinutes(data.todayStudyMinutes)}
              </div>
              <div className="progress-track" style={{ margin: '8px 0 6px' }}>
                <div className="progress-fill" style={{ width: `${dailyPct}%` }} />
              </div>
              <div className="stat-meta">
                {dailyPct}% of {formatMinutes(data.dailyTargetMinutes)} target
              </div>
            </div>

            <div className="ribbon-cell">
              <div className="stat-label">Weekly Volume</div>
              <div className="stat-value" style={{ fontSize: 28 }}>
                {formatMinutes(data.weeklyStudyMinutes)}
              </div>
              <div className="progress-track" style={{ margin: '8px 0 6px' }}>
                <div className="progress-fill" style={{ width: `${weeklyPct}%` }} />
              </div>
              <div className="stat-meta">
                {weeklyPct}% of {formatMinutes(data.weeklyTargetMinutes)} target
              </div>
            </div>

            <div className="ribbon-cell">
              <div className="stat-label">Study Streak</div>
              <div className="stat-value" style={{ fontSize: 28 }}>
                {data.currentStreakDays}d
              </div>
              <div className="stat-meta" style={{ marginTop: 14 }}>
                Best: {data.longestStreakDays}d · Total {formatMinutes(data.totalStudyMinutes)}
              </div>
            </div>

            <div
              className="ribbon-cell"
              style={{ cursor: 'pointer' }}
              onClick={() => navigate('/review?mode=revisions')}
            >
              <div className="stat-label">Due Reviews</div>
              <div className="stat-value" style={{ fontSize: 28 }}>
                {data.revisionDueCount} Due
              </div>
              <div className="stat-meta" style={{ marginTop: 14 }}>
                {data.overdueRevisionCount > 0
                  ? `${data.overdueRevisionCount} overdue recall check(s)`
                  : 'All recalls on schedule'}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* =====================================================================
          STAGE 2: TODAY'S ACTION QUEUE (3 Clean Focused Cards — Zero Clutter)
         ===================================================================== */}
      {widgets.dailyActivity && (
        <section className="story-section">
          <div className="story-head">
            <span className="eyebrow" data-reveal>
              Today's Action Queue
            </span>
            <h2 data-reveal style={{ ['--rd' as any]: '70ms' }}>
              Three clear priorities, zero noise
            </h2>
            <p data-reveal style={{ ['--rd' as any]: '140ms' }}>
              Clear due recalls, reinforce evidence-flagged weak spots, and ship your active project milestones.
            </p>
          </div>

          <div className="grid-3">
            {/* Queue 1: Due Spaced Recalls */}
            <div className="glass-card stack-md" data-reveal style={{ ['--rd' as any]: '0ms' }}>
              <div className="flex-between">
                <div className="flex-row" style={{ gap: 10 }}>
                  <div className="card-icon-box" style={{ marginBottom: 0 }}>
                    <RefreshCw size={19} />
                  </div>
                  <h3 style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>Due Recalls</h3>
                </div>
                <span className="badge">
                  {data.overdueRevisionCount > 0
                    ? `${data.overdueRevisionCount} Overdue`
                    : `${data.revisionDueCount} Due`}
                </span>
              </div>

              {data.upcomingRevisions.length === 0 ? (
                <p style={{ color: 'var(--muted)', fontSize: 13.8, margin: 0 }}>
                  All scheduled spaced-repetition reviews are clear.
                </p>
              ) : (
                <div className="stack-sm">
                  {data.upcomingRevisions.slice(0, 3).map((rev) => (
                    <div
                      key={rev.id}
                      className="flex-between"
                      style={{
                        padding: '9px 12px',
                        borderRadius: 11,
                        background: 'rgba(255,255,255,0.025)',
                        border: '1px solid var(--line)',
                        cursor: 'pointer',
                      }}
                      onClick={() => setInspectedTopicId(rev.topicId)}
                    >
                      <div>
                        <div style={{ fontWeight: 600, fontSize: 13.2 }}>{rev.topicName}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                          {rev.technologyName} · {rev.currentIntervalDays}d interval
                        </div>
                      </div>
                      <span
                        className="badge"
                        style={rev.isOverdue ? { color: 'var(--danger)' } : undefined}
                      >
                        {rev.isOverdue ? 'Overdue' : 'Due'}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <button
                type="button"
                className="btn btn-sm"
                style={{ alignSelf: 'flex-start', marginTop: 'auto' }}
                onClick={() => navigate('/review?mode=revisions')}
              >
                Open Review Queue →
              </button>
            </div>

            {/* Queue 2: Weak Spots & Gaps */}
            <div className="glass-card stack-md" data-reveal style={{ ['--rd' as any]: '90ms' }}>
              <div className="flex-between">
                <div className="flex-row" style={{ gap: 10 }}>
                  <div className="card-icon-box" style={{ marginBottom: 0 }}>
                    <AlertTriangle size={19} />
                  </div>
                  <h3 style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>Weak Spots</h3>
                </div>
                <span className="badge">{data.weakTopics.length} Flagged</span>
              </div>

              {data.weakTopics.length === 0 ? (
                <p style={{ color: 'var(--muted)', fontSize: 13.8, margin: 0 }}>
                  Zero struggling concepts detected from recent practice and recall scores.
                </p>
              ) : (
                <div className="stack-sm">
                  {data.weakTopics.slice(0, 3).map((wt) => (
                    <div
                      key={wt.topicId}
                      style={{
                        padding: '9px 12px',
                        borderRadius: 11,
                        background: 'rgba(245, 158, 11, 0.06)',
                        border: '1px solid rgba(245, 158, 11, 0.22)',
                        cursor: 'pointer',
                      }}
                      onClick={() => setInspectedTopicId(wt.topicId)}
                    >
                      <div style={{ fontWeight: 600, fontSize: 13.2 }}>{wt.topicName}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 2 }}>
                        {wt.reasons[0]}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <button
                type="button"
                className="btn btn-sm"
                style={{ alignSelf: 'flex-start', marginTop: 'auto' }}
                onClick={() => navigate('/review?mode=practice')}
              >
                Practice Weak Concepts →
              </button>
            </div>

            {/* Queue 3: Active Project Kanban */}
            <div className="glass-card stack-md" data-reveal style={{ ['--rd' as any]: '180ms' }}>
              <div className="flex-between">
                <div className="flex-row" style={{ gap: 10 }}>
                  <div className="card-icon-box" style={{ marginBottom: 0 }}>
                    <FolderKanban size={19} />
                  </div>
                  <h3 style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>Active Build</h3>
                </div>
                {topProject && <span className="badge">{topProject.progressPercent}%</span>}
              </div>

              {!topProject ? (
                <p style={{ color: 'var(--muted)', fontSize: 13.8, margin: 0 }}>
                  Start an implementation project to apply theoretical topics in real code.
                </p>
              ) : (
                <div className="stack-sm">
                  <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--ink)' }}>
                    {topProject.name}
                  </div>
                  {pendingTasks.length === 0 ? (
                    <div style={{ fontSize: 12.5, color: 'var(--accent)' }}>
                      <CheckCircle2 size={13} style={{ verticalAlign: 'middle', marginRight: 5 }} />
                      All Kanban tasks completed!
                    </div>
                  ) : (
                    pendingTasks.map((tk) => (
                      <div
                        key={tk.id}
                        className="flex-between"
                        style={{
                          padding: '8px 11px',
                          borderRadius: 10,
                          background: 'rgba(255,255,255,0.025)',
                          border: '1px solid var(--line)',
                          fontSize: 12.5,
                        }}
                      >
                        <span
                          style={{
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                            maxWidth: 210,
                          }}
                        >
                          {tk.title}
                        </span>
                        <span className="badge">{tk.kanbanStatus}</span>
                      </div>
                    ))
                  )}
                </div>
              )}

              <button
                type="button"
                className="btn btn-sm"
                style={{ alignSelf: 'flex-start', marginTop: 'auto' }}
                onClick={() =>
                  topProject ? navigate(`/projects?projectId=${topProject.id}`) : navigate('/projects')
                }
              >
                Open Kanban Board →
              </button>
            </div>
          </div>
        </section>
      )}

      {/* =====================================================================
          STAGE 3: SECTOR SNAPSHOT & QUICK LINK TO FULL DAILY / MONTHLY ANALYTICS
         ===================================================================== */}
      {widgets.learningProgress && (
        <section id="progress" className="story-section" style={{ paddingBottom: 60 }}>
          <div className="showcase-split">
            <div className="showcase-copy">
              <span className="eyebrow" data-reveal>
                Momentum & Architecture
              </span>
              <h2 data-reveal style={{ ['--rd' as any]: '70ms' }}>
                Sector Mastery & Daily Velocity
              </h2>
              <p
                data-reveal
                style={{
                  ['--rd' as any]: '140ms',
                  marginTop: 16,
                  color: 'var(--muted)',
                  fontSize: 16,
                  lineHeight: 1.65,
                }}
              >
                Track daily topics in descending time order, explore your Codeforces-style monthly consistency heatmap,
                and plan upcoming technologies in your Roadmap.
              </p>
              <div className="flex-row flex-wrap" data-reveal style={{ ['--rd' as any]: '210ms', marginTop: 26 }}>
                <button type="button" className="btn btn-primary" onClick={() => navigate('/analytics')}>
                  Open Daily & Monthly Analytics <ArrowRight size={15} />
                </button>
                <button type="button" className="btn" onClick={() => navigate('/roadmap')}>
                  Future Learning Roadmap
                </button>
              </div>
            </div>

            <div className="telemetry-panel" data-reveal>
              <div className="flex-between flex-wrap" style={{ gap: 8 }}>
                <span style={{ fontWeight: 700, fontSize: 15 }}>Recent Velocity & Sector Coverage</span>
                <div className="tabs-bar">
                  {(['14d', '12w', '6m'] as const).map((rng) => (
                    <button
                      key={rng}
                      type="button"
                      className={`tab-btn ${trendRange === rng ? 'active' : ''}`}
                      style={{ padding: '4px 10px', fontSize: 11.5 }}
                      onClick={() => setTrendRange(rng)}
                    >
                      {rng}
                    </button>
                  ))}
                </div>
              </div>

              <div className="telemetry-bars" aria-label="Study volume trend bars">
                {rawTrendSeries.map((pt, idx) => {
                  const heightPct =
                    pt.minutes === 0 ? 6 : Math.max(14, Math.round((pt.minutes / maxTrendMins) * 100));
                  return (
                    <div
                      key={pt.date}
                      className="telemetry-bar-col"
                      title={`${pt.date}: ${pt.minutes}m (${pt.sessionCount} sessions)`}
                    >
                      <div
                        className="telemetry-bar"
                        style={{
                          height: `${heightPct}%`,
                          opacity: pt.minutes === 0 ? 0.2 : 1,
                          animationDelay: `${idx * 55}ms`,
                        }}
                      />
                      <span style={{ fontSize: 9.5, color: 'var(--muted-2)', fontFamily: 'var(--font-mono)' }}>
                        {trendRange === '14d' ? pt.date.slice(8) : pt.date.slice(-2)}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="stack-sm">
                {data.sectorProgress.slice(0, 6).map((sec) => (
                  <div
                    key={sec.sectorId}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '165px 1fr 52px',
                      alignItems: 'center',
                      gap: 12,
                      fontSize: 12.8,
                    }}
                  >
                    <span
                      style={{
                        color: 'var(--muted)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {sec.sectorName}
                    </span>
                    <div className="progress-track">
                      <div
                        className="progress-fill"
                        style={{
                          width: `${Math.max(sec.completionPercent, sec.learningTopics > 0 ? 8 : 0)}%`,
                          background: `linear-gradient(90deg, ${sec.colorHex}aa, ${sec.colorHex})`,
                        }}
                      />
                    </div>
                    <span
                      style={{
                        textAlign: 'right',
                        fontFamily: 'var(--font-mono)',
                        fontSize: 11.5,
                        color: 'var(--ink)',
                      }}
                    >
                      {sec.masteredTopics}/{sec.totalTopics}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Clean Minimal Architectural Footer */}
          <footer
            className="flex-between flex-wrap"
            style={{
              marginTop: 64,
              paddingTop: 24,
              borderTop: '1px solid var(--line)',
              color: 'var(--muted-2)',
              fontSize: 12.5,
            }}
          >
            <div className="flex-row">
              <span className="brand-prism">▲</span>
              <strong style={{ color: 'var(--ink)', letterSpacing: '0.12em' }}>CARBON OS</strong>
              <span>— Personal Learning Operating System</span>
            </div>

            <div className="flex-row flex-wrap">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfigOpen(true)}>
                <SlidersHorizontal size={13} /> Customize Home
              </button>
              {data.hasDemoData && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={handleClearDemo}
                  title="Starter sample activity is loaded. Click to wipe sample records and start at 0m."
                >
                  <Trash2 size={13} /> Clear Demo Activity
                </button>
              )}
            </div>
          </footer>
        </section>
      )}

      {/* Customize Home Sections Modal */}
      <Modal open={configOpen} title="Customize Home Sections" onClose={() => setConfigOpen(false)}>
        <div className="stack-md">
          {(
            [
              ['studyOverview', 'Daily Telemetry Ribbon (Today, Weekly, Streak, Due Reviews)'],
              ['dailyActivity', "Today's Action Queue (Due Recalls, Weak Spots, Active Build)"],
              ['learningProgress', '26-Week Heatmap, Sector Velocity & Learning Goals'],
            ] as [keyof WidgetConfig, string][]
          ).map(([key, label]) => (
            <label
              key={key}
              className="glass-card flex-between"
              style={{ padding: '14px 18px', cursor: 'pointer' }}
            >
              <span>{label}</span>
              <input
                type="checkbox"
                checked={widgets[key]}
                onChange={(e) => handleSaveWidgets({ ...widgets, [key]: e.target.checked })}
              />
            </label>
          ))}
        </div>
      </Modal>
    </div>
  );
};
