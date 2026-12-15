import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  Coffee,
  History,
  Pause,
  Play,
  RotateCcw,
  Timer,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import type { StudySessionType, TimerMode } from '../types/api';
import { formatClock } from '../utils/formatters';

const SESSION_TYPES: StudySessionType[] = [
  'Learning',
  'Revision',
  'CodingImplementation',
  'ProblemSolving',
  'ProjectDevelopment',
  'PracticeAssessment',
];

export const FocusTimerDrawer: React.FC = () => {
  const {
    settings,
    topics,
    timerState,
    liveTimerSeconds,
    isTimerDrawerOpen,
    timerDrawerTopicId,
    closeTimerDrawer,
    refreshTimer,
    pauseTimerInstant,
    resumeTimerInstant,
    refreshCoreData,
    notify,
  } = useApp();

  const navigate = useNavigate();

  const [mode, setMode] = useState<TimerMode>('Pomodoro');
  const [countdownMins, setCountdownMins] = useState(45);
  const [pomoWork, setPomoWork] = useState(25);
  const [shortBreak, setShortBreak] = useState(5);
  const [longBreak, setLongBreak] = useState(15);
  const [pomoCycles, setPomoCycles] = useState(4);

  const [sessionType, setSessionType] = useState<StudySessionType>('Learning');
  const [selectedTopicId, setSelectedTopicId] = useState<number | ''>('');
  const [activityPromptText, setActivityPromptText] = useState('');
  const [focusRating, setFocusRating] = useState(4);
  const [drawerBusy, setDrawerBusy] = useState(false);

  useEffect(() => {
    if (settings) {
      setCountdownMins(settings.defaultCountdownMinutes || 45);
      setPomoWork(settings.pomodoroWorkMinutes || 25);
      setShortBreak(settings.shortBreakMinutes || 5);
      setLongBreak(settings.longBreakMinutes || 15);
      setPomoCycles(settings.pomodoroCyclesBeforeLongBreak || 4);
    }
  }, [settings]);

  useEffect(() => {
    if (!isTimerDrawerOpen) return;

    if (timerState && timerState.status !== 'Idle') {
      setMode(timerState.mode);
      setSessionType(timerState.sessionType);
      setSelectedTopicId(timerState.selectedTopicIds?.[0] ?? '');
      setActivityPromptText(timerState.draftNotes || '');
      setFocusRating(timerState.focusRating || 4);
    } else if (timerDrawerTopicId) {
      setSelectedTopicId(timerDrawerTopicId);
    } else if (selectedTopicId === '' && topics.length > 0) {
      const active =
        topics.find((t) => t.status === 'HaveProblems' || t.status === 'Learning') || topics[0];
      setSelectedTopicId(active.id);
    }
  }, [isTimerDrawerOpen, timerDrawerTopicId, timerState?.status, topics]);

  if (!isTimerDrawerOpen) return null;

  const isIdle = !timerState || timerState.status === 'Idle';
  const isRunning = timerState?.status === 'Running' || timerState?.status === 'BreakRunning';
  const clockText =
    timerState?.mode === 'Stopwatch'
      ? formatClock(liveTimerSeconds.studySeconds)
      : isIdle
      ? formatClock((mode === 'Pomodoro' ? pomoWork : mode === 'Countdown' ? countdownMins : 0) * 60)
      : formatClock(liveTimerSeconds.remainingSeconds);

  const chosenTopicObj = topics.find((t) => t.id === Number(selectedTopicId)) || null;

  const handleStart = async () => {
    if (drawerBusy) return;
    if (selectedTopicId === '' && !activityPromptText.trim()) {
      notify('Select a topic or describe the activity you are starting.', 'error');
      return;
    }
    setDrawerBusy(true);
    try {
      await api.startTimer({
        mode,
        targetDurationMinutes:
          mode === 'Countdown' ? countdownMins : mode === 'Pomodoro' ? pomoWork : 25,
        pomodoroWorkMinutes: pomoWork,
        shortBreakMinutes: shortBreak,
        longBreakMinutes: longBreak,
        cyclesBeforeLongBreak: pomoCycles,
        sessionType,
        technologyId: chosenTopicObj?.technologyId ?? null,
        projectId: null,
        topicIds: selectedTopicId !== '' ? [Number(selectedTopicId)] : [],
        draftNotes: activityPromptText.trim(),
      });
      await refreshTimer();
      notify(
        chosenTopicObj
          ? `Tracking focus on "${chosenTopicObj.name}".`
          : `Tracking "${activityPromptText.trim()}".`
      );
    } catch (err: any) {
      notify(err.message || 'Failed to start timer', 'error');
    } finally {
      setDrawerBusy(false);
    }
  };

  const handlePauseResume = () => {
    if (!timerState) return;
    if (isRunning) {
      void pauseTimerInstant();
    } else {
      void resumeTimerInstant();
    }
  };

  const handleComplete = async () => {
    if (drawerBusy) return;
    setDrawerBusy(true);
    try {
      await api.stopTimer({
        sessionType,
        technologyId: chosenTopicObj?.technologyId ?? timerState?.technologyId ?? null,
        projectId: timerState?.projectId ?? null,
        topicIds: selectedTopicId !== '' ? [Number(selectedTopicId)] : timerState?.selectedTopicIds || [],
        focusRating,
        notes: activityPromptText.trim(),
        outcome: '',
      });
      setActivityPromptText('');
      notify('Study session logged & synced to analytics!');
      await Promise.all([refreshTimer(), refreshCoreData()]);
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setDrawerBusy(false);
    }
  };

  const handleDiscard = async () => {
    if (drawerBusy) return;
    setDrawerBusy(true);
    try {
      await api.discardTimer();
      await refreshTimer();
      notify('Active timer discarded.');
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setDrawerBusy(false);
    }
  };

  const handleAdvancePhase = async () => {
    if (drawerBusy) return;
    setDrawerBusy(true);
    try {
      await api.switchTimerPhase();
      await refreshTimer();
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setDrawerBusy(false);
    }
  };

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Global Focus Timer"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeTimerDrawer();
      }}
    >
      <div className="drawer-panel" style={{ maxWidth: 460 }}>
        <div className="stack-lg">
          <div className="flex-between">
            <div className="flex-row" style={{ gap: 9 }}>
              <Timer size={18} style={{ color: 'var(--accent)' }} />
              <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800 }}>Quick Focus Timer</h2>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={closeTimerDrawer}
              aria-label="Close focus timer"
            >
              <X size={18} />
            </button>
          </div>

          {/* Prompt First: What Topic or Activity Are You Studying? */}
          <div
            className="glass-card stack-md"
            style={{
              padding: 16,
              borderColor: isIdle ? 'rgba(93, 240, 168, 0.28)' : 'var(--line)',
            }}
          >
            <div className="stat-label" style={{ color: 'var(--accent)' }}>
              {isIdle ? '1. What are you studying or working on?' : 'Currently Logging To'}
            </div>

            <div className="form-group">
              <label className="form-label">Topic (or choose Custom Activity below)</label>
              <select
                className="select"
                value={selectedTopicId}
                onChange={(e) => setSelectedTopicId(e.target.value ? Number(e.target.value) : '')}
              >
                <option value="">— Custom Activity / General Session —</option>
                {topics.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.technologyName})
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">
                {selectedTopicId === '' ? 'Activity Name (Required when no topic selected)' : 'Activity / Session Goal'}
              </label>
              <input
                className="input"
                placeholder={
                  selectedTopicId === ''
                    ? 'e.g., Reading System Design or Debugging API'
                    : 'Optional focus note or goal for this block...'
                }
                value={activityPromptText}
                onChange={(e) => setActivityPromptText(e.target.value)}
              />
            </div>

            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">Activity Type</label>
                <select
                  className="select"
                  value={sessionType}
                  onChange={(e) => setSessionType(e.target.value as StudySessionType)}
                >
                  {SESSION_TYPES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Focus Rating ({focusRating}/5)</label>
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={focusRating}
                  onChange={(e) => setFocusRating(Number(e.target.value))}
                />
              </div>
            </div>
          </div>

          {/* Mode Tabs (when idle) */}
          {isIdle && (
            <div className="tabs-bar" style={{ width: '100%', justifyContent: 'space-between' }}>
              {(['Pomodoro', 'Countdown', 'Stopwatch'] as TimerMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  className={`tab-btn ${mode === m ? 'active' : ''}`}
                  style={{ flex: 1, justifyContent: 'center' }}
                  onClick={() => setMode(m)}
                >
                  {m}
                </button>
              ))}
            </div>
          )}

          {/* Central Digital Clock Card */}
          <div
            className="glass-card"
            style={{
              textAlign: 'center',
              padding: '26px 20px',
              borderColor: !isIdle ? 'rgba(93, 240, 168, 0.35)' : 'var(--line)',
            }}
          >
            {!isIdle && (
              <div style={{ marginBottom: 8 }}>
                <span className="badge status-Mastered">
                  {timerState?.isOnBreak
                    ? 'Break Interval'
                    : `${timerState?.mode} • ${chosenTopicObj?.name || timerState?.draftNotes || timerState?.sessionType}`}
                </span>
              </div>
            )}

            <div
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: 52,
                fontWeight: 800,
                letterSpacing: '-0.04em',
                color: 'var(--ink)',
                lineHeight: 1.05,
              }}
            >
              {clockText}
            </div>

            {mode === 'Countdown' && isIdle && (
              <div className="flex-row" style={{ justifyContent: 'center', gap: 6, marginTop: 14 }}>
                {[25, 45, 60, 90].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    className={`btn btn-sm ${countdownMins === mins ? 'btn-primary' : ''}`}
                    onClick={() => setCountdownMins(mins)}
                  >
                    {mins}m
                  </button>
                ))}
              </div>
            )}

            <div className="flex-row flex-wrap" style={{ justifyContent: 'center', gap: 10, marginTop: 20 }}>
              {isIdle ? (
                <button type="button" className="btn btn-primary" disabled={drawerBusy} onClick={handleStart}>
                  <Play size={15} /> {drawerBusy ? 'Starting...' : 'Start & Log Focus'}
                </button>
              ) : (
                <>
                  <button type="button" className="btn" disabled={drawerBusy} onClick={handlePauseResume}>
                    {isRunning ? <Pause size={15} /> : <Play size={15} />}
                    {isRunning ? 'Pause' : 'Resume'}
                  </button>
                  {timerState?.mode === 'Pomodoro' && (
                    <button type="button" className="btn btn-sm" disabled={drawerBusy} onClick={handleAdvancePhase}>
                      <Coffee size={14} /> {timerState.isOnBreak ? 'Back to Work' : 'Take Break'}
                    </button>
                  )}
                  <button type="button" className="btn btn-primary" disabled={drawerBusy} onClick={handleComplete}>
                    <CheckCircle2 size={15} /> {drawerBusy ? 'Saving...' : 'Save & Finish'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={drawerBusy}
                    onClick={handleDiscard}
                    title="Discard active timer"
                  >
                    <RotateCcw size={14} />
                  </button>
                </>
              )}
            </div>
          </div>

          <div
            className="flex-between"
            style={{
              paddingTop: 10,
              borderTop: '1px solid var(--line)',
            }}
          >
            <span style={{ fontSize: 12, color: 'var(--muted)' }}>
              <Clock size={12} style={{ verticalAlign: 'middle', marginRight: 5 }} />
              Persisted across reloads
            </span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                closeTimerDrawer();
                navigate('/timer');
              }}
            >
              <History size={14} /> Open Full Timer Workspace →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
