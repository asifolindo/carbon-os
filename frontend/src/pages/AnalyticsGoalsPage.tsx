import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  Award,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  Play,
  Plus,
  Sparkles,
  Target,
  Trash2,
  Zap,
} from 'lucide-react';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import type {
  AnalyticsOverviewDto,
  DailyAnalyticsBreakdownDto,
  GoalCategory,
  HeatmapDayDto,
  TopicStatus,
} from '../types/api';
import { formatDateShort, formatMinutes } from '../utils/formatters';
import { Modal, StatusBadge } from '../components/ui/Primitives';

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const FULL_MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function todayLocalIso(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

export const AnalyticsGoalsPage: React.FC = () => {
  const { dataVersion, setInspectedTopicId, openTimerDrawer, refreshCoreData, notify } = useApp();

  const [data, setData] = useState<AnalyticsOverviewDto | null>(null);
  const [selectedDate, setSelectedDate] = useState<string>(() => todayLocalIso());
  const [dailyData, setDailyData] = useState<DailyAnalyticsBreakdownDto | null>(null);
  const [loadingDaily, setLoadingDaily] = useState(false);

  // Codeforces Heatmap Mode: 'codeforces' (12-month week-column matrix) vs 'month' (focused monthly grid)
  const [heatmapView, setHeatmapView] = useState<'codeforces' | 'month'>('codeforces');
  const [focusedMonth, setFocusedMonth] = useState<{ year: number; month: number }>(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });

  const [trendRange, setTrendRange] = useState<'30d' | '12w' | '6m'>('30d');

  // Create Learning Goal Modal
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [goalTitle, setGoalTitle] = useState('');
  const [goalDesc, setGoalDesc] = useState('');
  const [goalCat, setGoalCat] = useState<GoalCategory>('WeeklyStudyMinutes');
  const [goalTarget, setGoalTarget] = useState(720);
  const [goalUnit, setGoalUnit] = useState('minutes');
  const [goalDeadline, setGoalDeadline] = useState('');

  const loadAnalytics = useCallback(async () => {
    try {
      const res = await api.getAnalytics();
      setData(res);
    } catch (err: any) {
      notify(err.message || 'Failed to load analytics', 'error');
    }
  }, [notify]);

  const loadDaily = useCallback(
    async (isoDate: string) => {
      setLoadingDaily(true);
      try {
        const res = await api.getDailyAnalytics(isoDate);
        setDailyData(res);
      } catch (err: any) {
        notify(err.message || 'Failed to load daily topic breakdown', 'error');
      } finally {
        setLoadingDaily(false);
      }
    },
    [notify]
  );

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics, dataVersion]);

  useEffect(() => {
    loadDaily(selectedDate);
  }, [loadDaily, selectedDate, dataVersion]);

  const heatmapByDate = useMemo(() => {
    const map = new Map<string, HeatmapDayDto>();
    data?.activityHeatmap.forEach((d) => map.set(d.date, d));
    return map;
  }, [data]);

  // Build Codeforces-style week columns + month header offsets across the 53-week matrix
  const codeforcesMatrix = useMemo(() => {
    if (!data || data.activityHeatmap.length === 0) {
      return { weeks: [] as HeatmapDayDto[][], monthHeaders: [] as Array<{ colIndex: number; label: string }>, activeDaysYear: 0 };
    }

    const weeks: HeatmapDayDto[][] = [];
    let currentCol: HeatmapDayDto[] = [];

    data.activityHeatmap.forEach((day) => {
      currentCol.push(day);
      if (currentCol.length === 7) {
        weeks.push(currentCol);
        currentCol = [];
      }
    });
    if (currentCol.length > 0) {
      weeks.push(currentCol);
    }

    const monthHeaders: Array<{ colIndex: number; label: string }> = [];
    let lastMonth = -1;
    weeks.forEach((col, colIdx) => {
      const firstOfMonthInCol = col.find((d) => Number(d.date.slice(8, 10)) <= 7) || col[0];
      const m = Number(firstOfMonthInCol.date.slice(5, 7)) - 1;
      if (m !== lastMonth) {
        if (monthHeaders.length === 0 || colIdx - monthHeaders[monthHeaders.length - 1].colIndex >= 2) {
          monthHeaders.push({ colIndex: colIdx, label: MONTH_NAMES[m] });
        }
        lastMonth = m;
      }
    });

    const activeDaysYear = data.activityHeatmap.filter((d) => d.minutes > 0).length;
    return { weeks, monthHeaders, activeDaysYear };
  }, [data]);

  // Build Focused Single-Month Calendar Grid (Mon–Sun) + monthly totals
  const monthlyCalendar = useMemo(() => {
    const { year, month } = focusedMonth;
    const firstDayUtc = new Date(Date.UTC(year, month, 1));
    const startOffset = (firstDayUtc.getUTCDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();

    const cells: Array<{
      key: string;
      dayNum: number | null;
      isoDate: string | null;
      minutes: number;
      sessions: number;
      level: number;
    }> = [];

    for (let i = 0; i < startOffset; i++) {
      cells.push({ key: `pad-${i}`, dayNum: null, isoDate: null, minutes: 0, sessions: 0, level: 0 });
    }

    let monthMinutes = 0;
    let monthActiveDays = 0;
    let monthSessions = 0;

    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const hit = heatmapByDate.get(iso);
      const mins = hit?.minutes || 0;
      const sess = hit?.sessions || 0;
      const lvl = hit?.level ?? (mins === 0 ? 0 : mins < 30 ? 1 : mins < 60 ? 2 : mins < 120 ? 3 : 4);

      monthMinutes += mins;
      monthSessions += sess;
      if (mins > 0) monthActiveDays += 1;

      cells.push({
        key: iso,
        dayNum: d,
        isoDate: iso,
        minutes: mins,
        sessions: sess,
        level: lvl,
      });
    }

    return { cells, monthMinutes, monthActiveDays, monthSessions, daysInMonth };
  }, [focusedMonth, heatmapByDate]);

  const shiftMonth = (delta: number) => {
    setFocusedMonth((prev) => {
      const dt = new Date(Date.UTC(prev.year, prev.month + delta, 1));
      return { year: dt.getUTCFullYear(), month: dt.getUTCMonth() };
    });
  };

  const handleSelectDayFromHeatmap = (isoDate: string) => {
    setSelectedDate(isoDate);
    const y = Number(isoDate.slice(0, 4));
    const m = Number(isoDate.slice(5, 7)) - 1;
    setFocusedMonth({ year: y, month: m });
  };

  const mostRecentActiveDate = useMemo(() => {
    if (!data) return null;
    for (let i = data.activityHeatmap.length - 1; i >= 0; i--) {
      if (data.activityHeatmap[i].minutes > 0) {
        return data.activityHeatmap[i].date;
      }
    }
    return null;
  }, [data]);

  const handleCreateGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createGoal({
        title: goalTitle,
        description: goalDesc,
        periodOrCategory: goalCat,
        targetValue: Number(goalTarget),
        currentCustomValue: 0,
        unit: goalUnit,
        deadlineUtc: goalDeadline ? new Date(goalDeadline).toISOString() : null,
        isCompleted: false,
      });
      setGoalModalOpen(false);
      setGoalTitle('');
      setGoalDesc('');
      notify('Created learning goal.');
      await Promise.all([refreshCoreData(), loadAnalytics()]);
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  if (!data) {
    return <div className="glass-card">Loading daily & monthly tracking telemetry...</div>;
  }

  const trendSeries =
    trendRange === '30d'
      ? data.dailyTrends30d
      : trendRange === '12w'
      ? data.weeklyTrends12w
      : data.monthlyTrends6m;

  const insights = dailyData?.insights;

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">Daily & Monthly Analytics</h1>
          <p className="page-subtitle">
            Codeforces-style activity heatmap, daily topic breakdown ranked descending by time spent, and smart focus
            insights.
          </p>
        </div>
        <div className="flex-row flex-wrap">
          <button type="button" className="btn btn-sm" onClick={() => openTimerDrawer()}>
            <Play size={14} /> Start Focus Session
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setGoalModalOpen(true)}>
            <Plus size={15} /> New Goal
          </button>
        </div>
      </div>

      {/* =====================================================================
          1. CODEFORCES-STYLE ACTIVITY HEATMAP (YEARLY MATRIX + MONTHLY CALENDAR)
         ===================================================================== */}
      <div className="glass-card stack-md">
        <div className="flex-between flex-wrap" style={{ gap: 12 }}>
          <div>
            <h2 className="section-title" style={{ margin: 0, fontSize: 18 }}>
              <Calendar size={17} style={{ color: 'var(--accent)' }} />
              {heatmapView === 'codeforces'
                ? 'Activity Heatmap (Codeforces Matrix — Click Any Day)'
                : `Monthly Activity Grid — ${FULL_MONTH_NAMES[focusedMonth.month]} ${focusedMonth.year}`}
            </h2>
            <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 3 }}>
              Click any square to inspect that day's descending topic breakdown below.
            </div>
          </div>

          <div className="flex-row flex-wrap" style={{ gap: 10 }}>
            <div className="tabs-bar">
              <button
                type="button"
                className={`tab-btn ${heatmapView === 'codeforces' ? 'active' : ''}`}
                onClick={() => setHeatmapView('codeforces')}
              >
                12-Month Matrix
              </button>
              <button
                type="button"
                className={`tab-btn ${heatmapView === 'month' ? 'active' : ''}`}
                onClick={() => setHeatmapView('month')}
              >
                Monthly Calendar
              </button>
            </div>

            <div className="flex-row" style={{ fontSize: 11.5, color: 'var(--muted-2)' }}>
              <span>Less</span>
              <span className="heatmap-cell" />
              <span className="heatmap-cell lvl-1" />
              <span className="heatmap-cell lvl-2" />
              <span className="heatmap-cell lvl-3" />
              <span className="heatmap-cell lvl-4" />
              <span>More</span>
            </div>
          </div>
        </div>

        {heatmapView === 'codeforces' ? (
          <div style={{ overflowX: 'auto', paddingBottom: 6 }}>
            <div style={{ minWidth: 780 }}>
              {/* Month Header Row aligned above Week Columns */}
              <div
                style={{
                  position: 'relative',
                  height: 18,
                  marginLeft: 36,
                  marginBottom: 4,
                  fontSize: 11,
                  color: 'var(--muted)',
                  fontFamily: 'var(--font-mono)',
                }}
              >
                {codeforcesMatrix.monthHeaders.map((mh) => (
                  <span
                    key={`${mh.label}-${mh.colIndex}`}
                    style={{
                      position: 'absolute',
                      left: mh.colIndex * 17,
                    }}
                  >
                    {mh.label}
                  </span>
                ))}
              </div>

              {/* Day-of-Week Labels + 53-Column Matrix */}
              <div style={{ display: 'flex', gap: 8 }}>
                <div
                  style={{
                    width: 28,
                    display: 'grid',
                    gridTemplateRows: 'repeat(7, 13px)',
                    gap: 4,
                    fontSize: 10,
                    color: 'var(--muted-2)',
                    fontFamily: 'var(--font-mono)',
                    lineHeight: '13px',
                  }}
                >
                  <span>Mon</span>
                  <span />
                  <span>Wed</span>
                  <span />
                  <span>Fri</span>
                  <span />
                  <span>Sun</span>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridAutoFlow: 'column',
                    gridAutoColumns: '13px',
                    gridTemplateRows: 'repeat(7, 13px)',
                    gap: 4,
                  }}
                  aria-label="Codeforces-style 12-month study activity heatmap"
                >
                  {data.activityHeatmap.map((day) => {
                    const isSelected = day.date === selectedDate;
                    return (
                      <button
                        key={day.date}
                        type="button"
                        onClick={() => handleSelectDayFromHeatmap(day.date)}
                        className={`heatmap-cell ${day.level > 0 ? `lvl-${day.level}` : ''}`}
                        title={`${day.date}: ${formatMinutes(day.minutes)} (${day.sessions} session${
                          day.sessions === 1 ? '' : 's'
                        })`}
                        style={{
                          border: isSelected ? '2px solid #ffffff' : 'none',
                          cursor: 'pointer',
                          padding: 0,
                          transform: isSelected ? 'scale(1.18)' : undefined,
                        }}
                        aria-label={`Select ${day.date} (${day.minutes} minutes)`}
                      />
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* FOCUSED SINGLE-MONTH CALENDAR HEATMAP */
          <div className="stack-md">
            <div className="flex-between flex-wrap">
              <div className="flex-row">
                <button type="button" className="btn btn-sm" onClick={() => shiftMonth(-1)} aria-label="Previous month">
                  <ChevronLeft size={15} /> Prev
                </button>
                <strong style={{ fontSize: 15.5, minWidth: 160, textAlign: 'center' }}>
                  {FULL_MONTH_NAMES[focusedMonth.month]} {focusedMonth.year}
                </strong>
                <button type="button" className="btn btn-sm" onClick={() => shiftMonth(1)} aria-label="Next month">
                  Next <ChevronRight size={15} />
                </button>
              </div>

              <div className="flex-row flex-wrap" style={{ gap: 14, fontSize: 12.8, color: 'var(--muted)' }}>
                <span>
                  Month Volume:{' '}
                  <strong style={{ color: 'var(--ink)', fontFamily: 'var(--font-mono)' }}>
                    {formatMinutes(monthlyCalendar.monthMinutes)}
                  </strong>
                </span>
                <span>
                  Active Days:{' '}
                  <strong style={{ color: 'var(--accent)', fontFamily: 'var(--font-mono)' }}>
                    {monthlyCalendar.monthActiveDays}/{monthlyCalendar.daysInMonth}
                  </strong>
                </span>
                <span>
                  Sessions:{' '}
                  <strong style={{ color: 'var(--ink)', fontFamily: 'var(--font-mono)' }}>
                    {monthlyCalendar.monthSessions}
                  </strong>
                </span>
              </div>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
                gap: 8,
              }}
            >
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((dow) => (
                <div
                  key={dow}
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    color: 'var(--muted-2)',
                    textAlign: 'center',
                    textTransform: 'uppercase',
                    letterSpacing: '0.08em',
                  }}
                >
                  {dow}
                </div>
              ))}

              {monthlyCalendar.cells.map((cell) => {
                if (!cell.isoDate) {
                  return <div key={cell.key} style={{ minHeight: 58 }} />;
                }
                const isSelected = cell.isoDate === selectedDate;
                const bgByLevel = [
                  'rgba(150, 175, 230, 0.05)',
                  'rgba(93, 240, 168, 0.16)',
                  'rgba(93, 240, 168, 0.30)',
                  'rgba(93, 240, 168, 0.50)',
                  'rgba(93, 240, 168, 0.74)',
                ][cell.level];

                return (
                  <button
                    key={cell.key}
                    type="button"
                    onClick={() => setSelectedDate(cell.isoDate!)}
                    style={{
                      minHeight: 60,
                      borderRadius: 12,
                      padding: '8px 10px',
                      textAlign: 'left',
                      cursor: 'pointer',
                      background: bgByLevel,
                      border: isSelected ? '2px solid #ffffff' : '1px solid var(--line)',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      color: cell.level >= 3 ? '#031b12' : 'var(--ink)',
                    }}
                  >
                    <span style={{ fontSize: 11.5, fontWeight: 700, fontFamily: 'var(--font-mono)' }}>
                      {cell.dayNum}
                    </span>
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: 700,
                        fontFamily: 'var(--font-mono)',
                        opacity: cell.minutes > 0 ? 1 : 0.45,
                      }}
                    >
                      {cell.minutes > 0 ? formatMinutes(cell.minutes) : '—'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Codeforces-Style Bottom Stat Summary Strip */}
        <div
          className="grid-4"
          style={{
            paddingTop: 14,
            borderTop: '1px solid var(--line)',
          }}
        >
          <div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 22, fontWeight: 800 }}>
              {formatMinutes(data.totalStudyMinutes)}
            </div>
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>total study logged all-time</div>
          </div>
          <div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 22, fontWeight: 800 }}>
              {codeforcesMatrix.activeDaysYear} days
            </div>
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>active over the last 12 months</div>
          </div>
          <div>
            <div className="flex-row" style={{ gap: 6 }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 22, fontWeight: 800 }}>
                {data.currentStreakDays} days
              </span>
              <Flame size={17} style={{ color: '#fbbf24' }} />
            </div>
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>
              in a row (max streak: {data.longestStreakDays}d)
            </div>
          </div>
          <div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 22, fontWeight: 800 }}>
              {formatMinutes(data.last30DaysMinutes)}
            </div>
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>
              logged in the last 30 days ({data.studyDaysLast30}/30 active)
            </div>
          </div>
        </div>
      </div>

      {/* =====================================================================
          2. DAILY SECTION (TOPICS ORDERED DESCENDING BY TIME SPENT) + SMART INSIGHTS
         ===================================================================== */}
      <div className="grid-sidebar-right">
        {/* LEFT: DAILY DESCENDING TOPIC BREAKDOWN */}
        <div className="glass-card stack-md">
          <div className="flex-between flex-wrap" style={{ gap: 10 }}>
            <div>
              <span className="stat-label" style={{ color: 'var(--accent)' }}>
                Daily Topic Breakdown (Ordered Descending by Time)
              </span>
              <h2 style={{ margin: '4px 0 0', fontSize: 20, fontWeight: 800 }}>
                {selectedDate === todayLocalIso() ? `Today · ${selectedDate}` : selectedDate}
              </h2>
            </div>

            <div className="flex-row flex-wrap" style={{ gap: 6 }}>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setSelectedDate((d) => shiftIsoDate(d, -1))}
                aria-label="Previous day"
              >
                <ChevronLeft size={14} />
              </button>
              <input
                type="date"
                className="input"
                aria-label="Select daily analytics date"
                value={selectedDate}
                onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
                style={{ width: 152, padding: '6px 10px', fontSize: 12.5 }}
              />
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setSelectedDate((d) => shiftIsoDate(d, 1))}
                aria-label="Next day"
              >
                <ChevronRight size={14} />
              </button>
              {selectedDate !== todayLocalIso() && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => setSelectedDate(todayLocalIso())}
                >
                  Today
                </button>
              )}
            </div>
          </div>

          {/* Daily Summary Ribbon */}
          {dailyData && (
            <div
              className="grid-3"
              style={{
                padding: '12px 14px',
                borderRadius: 14,
                background: 'rgba(255,255,255,0.025)',
                border: '1px solid var(--line)',
              }}
            >
              <div>
                <div className="stat-label">Day Total</div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 20, fontWeight: 800 }}>
                  {formatMinutes(dailyData.totalMinutes)}
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                  {dailyData.targetCompletionPercent}% of {formatMinutes(dailyData.dailyTargetMinutes)} target
                </div>
              </div>
              <div>
                <div className="stat-label">Topics / Activities</div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 20, fontWeight: 800 }}>
                  {dailyData.items.length}
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                  across {dailyData.sessionCount} logged session(s)
                </div>
              </div>
              <div>
                <div className="stat-label">Focus Quality</div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 20, fontWeight: 800 }}>
                  {dailyData.sessionCount > 0 ? `${dailyData.averageFocusRating}/5` : '—'}
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>average session rating</div>
              </div>
            </div>
          )}

          {/* Ranked Descending Topic List */}
          {loadingDaily || !dailyData ? (
            <div style={{ color: 'var(--muted)', fontSize: 13.5, padding: '16px 0' }}>
              Loading daily breakdown...
            </div>
          ) : dailyData.items.length === 0 ? (
            <div
              style={{
                padding: '26px 18px',
                borderRadius: 16,
                border: '1px dashed var(--line-strong)',
                textAlign: 'center',
              }}
            >
              <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 6 }}>
                No study sessions logged on {selectedDate}
              </div>
              <div style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 16 }}>
                Start the Focus Timer on any topic or click a green square on the heatmap above to inspect an active
                study day.
              </div>
              <div className="flex-row" style={{ justifyContent: 'center', gap: 10 }}>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => openTimerDrawer()}>
                  <Play size={14} /> Start Focus Timer
                </button>
                {mostRecentActiveDate && mostRecentActiveDate !== selectedDate && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setSelectedDate(mostRecentActiveDate)}
                  >
                    Jump to Latest Active Day ({mostRecentActiveDate})
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="stack-sm" data-testid="daily-descending-topics">
              {dailyData.items.map((item, idx) => (
                <div
                  key={`${item.topicId ?? 'act'}-${item.title}`}
                  className="glass-card"
                  style={{
                    padding: '14px 16px',
                    cursor: item.topicId ? 'pointer' : 'default',
                    borderColor: idx === 0 ? `${item.colorHex}55` : 'var(--line)',
                  }}
                  onClick={() => {
                    if (item.topicId) setInspectedTopicId(item.topicId);
                  }}
                >
                  <div className="flex-between flex-wrap" style={{ gap: 10, marginBottom: 8 }}>
                    <div className="flex-row flex-wrap" style={{ gap: 8 }}>
                      <span
                        style={{
                          fontFamily: 'var(--font-mono)',
                          fontWeight: 800,
                          fontSize: 12,
                          padding: '2px 8px',
                          borderRadius: 999,
                          background: idx === 0 ? 'rgba(93, 240, 168, 0.16)' : 'rgba(150, 175, 230, 0.1)',
                          color: idx === 0 ? 'var(--accent)' : 'var(--muted)',
                        }}
                      >
                        #{idx + 1}
                      </span>
                      <strong style={{ fontSize: 15 }}>{item.title}</strong>
                      <span className="badge">{item.categoryOrTech}</span>
                      {item.topicStatus && <StatusBadge status={item.topicStatus as TopicStatus} />}
                    </div>

                    <div className="flex-row" style={{ gap: 10 }}>
                      <span
                        style={{
                          fontFamily: 'var(--font-mono)',
                          fontWeight: 800,
                          fontSize: 15.5,
                          color: 'var(--ink)',
                        }}
                      >
                        {formatMinutes(item.minutes)}
                      </span>
                      <span
                        className="badge"
                        style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent)' }}
                      >
                        {item.sharePercent}%
                      </span>
                    </div>
                  </div>

                  <div className="progress-track" style={{ height: 8, marginBottom: item.latestNotes ? 8 : 0 }}>
                    <div
                      className="progress-fill"
                      style={{
                        width: `${Math.max(4, item.sharePercent)}%`,
                        background: `linear-gradient(90deg, ${item.colorHex}aa, ${item.colorHex})`,
                      }}
                    />
                  </div>

                  {item.latestNotes && (
                    <div style={{ fontSize: 12.2, color: 'var(--muted)' }}>
                      {item.sessionCount} session{item.sessionCount > 1 ? 's' : ''} · "{item.latestNotes}"
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* RIGHT: SMART USER COACHING & FOCUS INSIGHTS */}
        <div className="stack-md">
          <div className="glass-card stack-md">
            <div className="flex-row" style={{ gap: 8 }}>
              <Sparkles size={17} style={{ color: 'var(--accent)' }} />
              <h3 style={{ margin: 0, fontSize: 16.5, fontWeight: 700 }}>Smart Focus Insights</h3>
            </div>

            {insights && (
              <div className="stack-sm">
                <div
                  style={{
                    padding: '12px 14px',
                    borderRadius: 13,
                    background: 'rgba(93, 240, 168, 0.07)',
                    border: '1px solid rgba(93, 240, 168, 0.22)',
                  }}
                >
                  <div className="flex-between">
                    <span className="stat-label" style={{ color: 'var(--accent)' }}>
                      <Clock size={11} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                      Peak Focus Window
                    </span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--accent)' }}>
                      {formatMinutes(insights.peakFocusWindowMinutes)}
                    </span>
                  </div>
                  <div style={{ fontWeight: 700, fontSize: 14, marginTop: 4 }}>
                    {insights.peakFocusWindowLabel}
                  </div>
                  <div style={{ fontSize: 11.8, color: 'var(--muted)', marginTop: 2 }}>
                    Schedule your hardest topics during this window for maximum retention.
                  </div>
                </div>

                <div
                  style={{
                    padding: '12px 14px',
                    borderRadius: 13,
                    background: 'rgba(255,255,255,0.025)',
                    border: '1px solid var(--line)',
                  }}
                >
                  <div className="flex-between">
                    <span className="stat-label">
                      <Zap size={11} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                      Focus Efficiency Score
                    </span>
                    <strong style={{ fontFamily: 'var(--font-mono)', fontSize: 15, color: 'var(--ink)' }}>
                      {insights.focusEfficiencyScore}/100
                    </strong>
                  </div>
                  <div className="progress-track" style={{ marginTop: 8, marginBottom: 6 }}>
                    <div className="progress-fill" style={{ width: `${insights.focusEfficiencyScore}%` }} />
                  </div>
                  <div style={{ fontSize: 11.8, color: 'var(--muted)' }}>
                    Active {insights.activeDaysThisMonth} of {insights.totalDaysElapsedThisMonth} days elapsed this
                    month · Avg focus {data.averageFocusRating || '—'}/5.
                  </div>
                </div>
              </div>
            )}

            {/* Neglected High-Priority & Have Problems Topics */}
            {insights && insights.neglectedPriorityTopics.length > 0 && (
              <div className="stack-sm" style={{ paddingTop: 4 }}>
                <div className="stat-label" style={{ color: 'var(--warning)' }}>
                  <AlertTriangle size={12} style={{ verticalAlign: 'middle', marginRight: 5 }} />
                  Needs Attention (Stuck or Untouched)
                </div>
                {insights.neglectedPriorityTopics.map((nt) => (
                  <div
                    key={nt.topicId}
                    className="flex-between"
                    style={{
                      padding: '10px 12px',
                      borderRadius: 12,
                      background:
                        nt.status === 'HaveProblems'
                          ? 'rgba(255, 107, 136, 0.09)'
                          : 'rgba(245, 158, 11, 0.06)',
                      border:
                        nt.status === 'HaveProblems'
                          ? '1px solid rgba(255, 107, 136, 0.28)'
                          : '1px solid rgba(245, 158, 11, 0.2)',
                    }}
                  >
                    <div
                      style={{ cursor: 'pointer', flex: 1 }}
                      onClick={() => setInspectedTopicId(nt.topicId)}
                    >
                      <div style={{ fontWeight: 700, fontSize: 13 }}>{nt.topicName}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                        {nt.technologyName} ·{' '}
                        {nt.status === 'HaveProblems'
                          ? 'Marked Have Problems'
                          : nt.daysSinceLastStudy >= 90
                          ? 'Not studied yet'
                          : `${nt.daysSinceLastStudy}d since last session`}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => openTimerDrawer(nt.topicId)}
                    >
                      Focus
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* =====================================================================
          3. STUDY VOLUME TRENDS & TECHNOLOGY DISTRIBUTION
         ===================================================================== */}
      <div className="grid-2">
        <div className="glass-card stack-md">
          <div className="flex-between flex-wrap">
            <h3 className="section-title" style={{ margin: 0 }}>
              Study Volume Trends
            </h3>
            <div className="tabs-bar">
              <button
                type="button"
                className={`tab-btn ${trendRange === '30d' ? 'active' : ''}`}
                onClick={() => setTrendRange('30d')}
              >
                Daily (30d)
              </button>
              <button
                type="button"
                className={`tab-btn ${trendRange === '12w' ? 'active' : ''}`}
                onClick={() => setTrendRange('12w')}
              >
                Weekly (12w)
              </button>
              <button
                type="button"
                className={`tab-btn ${trendRange === '6m' ? 'active' : ''}`}
                onClick={() => setTrendRange('6m')}
              >
                Monthly (6m)
              </button>
            </div>
          </div>

          <div style={{ width: '100%', height: 230 }}>
            <ResponsiveContainer>
              <BarChart data={trendSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(154,166,196,0.1)" />
                <XAxis
                  dataKey="date"
                  tickFormatter={(v) => (trendRange === '30d' ? String(v).slice(5) : String(v))}
                  stroke="#6b7796"
                  fontSize={11}
                />
                <YAxis stroke="#6b7796" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    background: '#090f22',
                    border: '1px solid rgba(154,166,196,0.25)',
                    borderRadius: 12,
                    color: '#f3f6ff',
                  }}
                  formatter={(val: any) => [`${val} mins`, 'Study Time']}
                />
                <Bar dataKey="minutes" fill="#5df0a8" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-card stack-md">
          <h3 className="section-title" style={{ margin: 0 }}>
            All-Time Top Technologies
          </h3>
          <div style={{ width: '100%', height: 230 }}>
            <ResponsiveContainer>
              <BarChart data={data.timeByTechnology.slice(0, 8)} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(154,166,196,0.1)" />
                <XAxis type="number" stroke="#6b7796" fontSize={11} />
                <YAxis type="category" dataKey="technologyName" stroke="#9aa6c4" fontSize={11.5} width={115} />
                <Tooltip
                  contentStyle={{
                    background: '#090f22',
                    border: '1px solid rgba(154,166,196,0.25)',
                    borderRadius: 12,
                    color: '#f3f6ff',
                  }}
                  formatter={(val: any) => [`${val} mins`, 'Tracked Study']}
                />
                <Bar dataKey="minutes" radius={[0, 6, 6, 0]}>
                  {data.timeByTechnology.slice(0, 8).map((entry) => (
                    <Cell key={entry.technologyId} fill={entry.colorHex || '#38bdf8'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* =====================================================================
          4. ACTIVE LEARNING GOALS & MILESTONES
         ===================================================================== */}
      <div className="grid-2">
        <div className="glass-card stack-md">
          <div className="flex-between">
            <h3 className="section-title" style={{ margin: 0 }}>
              <Target size={16} /> Learning Goals ({data.goals.length})
            </h3>
            <button type="button" className="btn btn-sm" onClick={() => setGoalModalOpen(true)}>
              <Plus size={14} /> Add Goal
            </button>
          </div>
          <div className="stack-sm">
            {data.goals.map((g) => (
              <div key={g.id} className="glass-card" style={{ padding: 14 }}>
                <div className="flex-between" style={{ marginBottom: 4 }}>
                  <strong>{g.title}</strong>
                  <div className="flex-row">
                    <span className="badge" style={g.isCompleted ? { color: 'var(--accent)' } : undefined}>
                      {g.currentValue}/{g.targetValue} {g.unit} ({g.progressPercent}%)
                    </span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={async () => {
                        await api.deleteGoal(g.id);
                        await loadAnalytics();
                      }}
                      aria-label="Delete goal"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--muted)', marginBottom: 8 }}>{g.description}</div>
                <div className="progress-track">
                  <div className="progress-fill" style={{ width: `${g.progressPercent}%` }} />
                </div>
                {g.deadlineUtc && (
                  <div style={{ fontSize: 11.5, color: 'var(--muted-2)', marginTop: 6 }}>
                    Target Date: {formatDateShort(g.deadlineUtc)}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="glass-card stack-md">
          <h3 className="section-title" style={{ margin: 0 }}>
            <Award size={16} /> Engineering Milestones
          </h3>
          <div className="stack-sm">
            {data.milestones.map((m) => {
              const pct = Math.min(100, Math.round((m.currentProgress / Math.max(1, m.targetThreshold)) * 100));
              return (
                <div
                  key={m.id}
                  className={`glass-card ${m.isAchieved ? 'accent-glow' : ''}`}
                  style={{ padding: 13 }}
                >
                  <div className="flex-between" style={{ marginBottom: 4 }}>
                    <strong>{m.title}</strong>
                    <span className="badge" style={m.isAchieved ? { color: 'var(--accent)' } : undefined}>
                      {m.isAchieved ? 'Achieved' : `${m.currentProgress}/${m.targetThreshold}`}
                    </span>
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--muted)', marginBottom: 6 }}>{m.description}</div>
                  <div className="progress-track">
                    <div className="progress-fill" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* CREATE GOAL MODAL */}
      <Modal open={goalModalOpen} title="Create Learning Goal" onClose={() => setGoalModalOpen(false)}>
        <form className="stack-md" onSubmit={handleCreateGoal}>
          <div className="form-group">
            <label className="form-label">Goal Title</label>
            <input
              className="input"
              required
              placeholder="e.g., Master 25 Full-Stack Topics"
              value={goalTitle}
              onChange={(e) => setGoalTitle(e.target.value)}
            />
          </div>
          <div className="grid-3">
            <div className="form-group">
              <label className="form-label">Category</label>
              <select
                className="select"
                value={goalCat}
                onChange={(e) => {
                  const cat = e.target.value as GoalCategory;
                  setGoalCat(cat);
                  if (cat.includes('Minutes')) setGoalUnit('minutes');
                  else if (cat === 'TopicCompletion') setGoalUnit('topics');
                }}
              >
                <option value="DailyStudyMinutes">Daily Study Minutes</option>
                <option value="WeeklyStudyMinutes">Weekly Study Minutes</option>
                <option value="MonthlyStudyMinutes">Monthly Study Minutes</option>
                <option value="TopicCompletion">Mastered Topic Count</option>
                <option value="ProjectDeadline">Project Milestone</option>
                <option value="Custom">Custom Metric</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Target Value</label>
              <input
                type="number"
                className="input"
                min={1}
                required
                value={goalTarget}
                onChange={(e) => setGoalTarget(Number(e.target.value))}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Unit</label>
              <input className="input" value={goalUnit} onChange={(e) => setGoalUnit(e.target.value)} />
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Deadline (Optional)</label>
            <input
              type="date"
              className="input"
              value={goalDeadline}
              onChange={(e) => setGoalDeadline(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Description</label>
            <textarea className="textarea" value={goalDesc} onChange={(e) => setGoalDesc(e.target.value)} />
          </div>
          <div className="flex-row" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn" onClick={() => setGoalModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Create Goal
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
