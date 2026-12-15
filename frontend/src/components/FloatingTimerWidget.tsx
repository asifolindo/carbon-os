import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Coffee,
  Maximize2,
  Pause,
  Play,
} from 'lucide-react';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import { formatClock } from '../utils/formatters';

/**
 * Persistent floating mini-clock that hangs cleanly in the corner across every tab
 * whenever an active study timer is running/paused (hidden on the full /timer page).
 */
export const FloatingTimerWidget: React.FC = () => {
  const {
    timerState,
    liveTimerSeconds,
    topics,
    openTimerDrawer,
    refreshTimer,
    refreshCoreData,
    notify,
  } = useApp();

  const location = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!timerState || timerState.status === 'Idle') return null;
  if (location.pathname === '/timer') return null;

  const isRunning = timerState.status === 'Running' || timerState.status === 'BreakRunning';
  const clockText =
    timerState.mode === 'Stopwatch'
      ? formatClock(liveTimerSeconds.studySeconds)
      : formatClock(liveTimerSeconds.remainingSeconds);

  const label =
    timerState.selectedTopicIds
      .map((id) => topics.find((t) => t.id === id)?.name)
      .filter(Boolean)
      .join(', ') ||
    timerState.draftNotes ||
    timerState.sessionType;

  const phaseText = timerState.isOnBreak
    ? `Break • #${timerState.currentCycle}`
    : timerState.mode === 'Pomodoro'
    ? `Focus • #${timerState.currentCycle}`
    : timerState.mode;

  const handleTogglePause = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (isRunning) await api.pauseTimer();
      else await api.resumeTimer();
      await refreshTimer();
    } catch (err: any) {
      notify(err.message || 'Could not update timer', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSwitchPhase = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await api.switchTimerPhase();
      await refreshTimer();
    } catch (err: any) {
      notify(err.message || 'Could not switch phase', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleStopAndSave = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const saved = await api.stopTimer({
        sessionType: timerState.sessionType,
        technologyId: timerState.technologyId,
        projectId: timerState.projectId,
        topicIds: timerState.selectedTopicIds,
        focusRating: timerState.focusRating || 4,
        notes: timerState.draftNotes || '',
        outcome: timerState.draftOutcome || '',
      });
      notify(`Saved ${saved.durationMinutes}m study session!`);
      await Promise.all([refreshTimer(), refreshCoreData()]);
    } catch (err: any) {
      notify(err.message || 'Could not save session', 'error');
    } finally {
      setBusy(false);
    }
  };

  if (collapsed) {
    return (
      <div className="floating-timer-widget collapsed" role="region" aria-label="Floating Study Timer">
        <button
          type="button"
          className="floating-timer-pill-btn"
          onClick={() => setCollapsed(false)}
          title="Expand floating timer"
        >
          <span
            className={`live-dot ${!isRunning ? 'paused' : ''}`}
            style={{ background: timerState.isOnBreak ? '#38bdf8' : 'var(--accent)' }}
          />
          <span className="floating-timer-mono">{clockText}</span>
          <ChevronUp size={14} />
        </button>
      </div>
    );
  }

  return (
    <div className="floating-timer-widget" role="region" aria-label="Floating Study Timer">
      <div className="floating-timer-header">
        <div className="flex-row" style={{ gap: 7, minWidth: 0 }}>
          <span
            className="live-dot"
            style={{
              background: timerState.isOnBreak
                ? '#38bdf8'
                : isRunning
                ? 'var(--accent)'
                : 'var(--warning)',
              animation: isRunning ? undefined : 'none',
            }}
          />
          <span
            style={{
              fontSize: 11,
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.08em',
              color: timerState.isOnBreak ? '#38bdf8' : 'var(--accent)',
            }}
          >
            {isRunning ? phaseText : `${phaseText} (Paused)`}
          </span>
        </div>

        <div className="flex-row" style={{ gap: 4 }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ padding: 4 }}
            onClick={() => openTimerDrawer()}
            title="Open quick timer drawer"
            aria-label="Open quick timer drawer"
          >
            <Maximize2 size={13} />
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ padding: 4 }}
            onClick={() => setCollapsed(true)}
            title="Minimize floating clock"
            aria-label="Minimize floating clock"
          >
            <ChevronDown size={14} />
          </button>
        </div>
      </div>

      <div
        className="floating-timer-body"
        onClick={() => navigate('/timer')}
        title="Click to open full Timer workspace"
        style={{ cursor: 'pointer' }}
      >
        <div
          className="floating-timer-clock"
          style={{ color: timerState.isOnBreak ? '#38bdf8' : 'var(--ink)' }}
        >
          {clockText}
        </div>
        <div className="floating-timer-topic">{label}</div>
      </div>

      <div className="floating-timer-actions">
        <button
          type="button"
          className="btn btn-sm"
          style={{ flex: 1 }}
          disabled={busy}
          onClick={handleTogglePause}
        >
          {isRunning ? <Pause size={13} /> : <Play size={13} />}
          <span>{isRunning ? 'Pause' : 'Resume'}</span>
        </button>

        {timerState.mode === 'Pomodoro' && (
          <button
            type="button"
            className="btn btn-sm"
            disabled={busy}
            onClick={handleSwitchPhase}
            title={timerState.isOnBreak ? 'Back to Focus' : 'Take Break'}
          >
            <Coffee size={13} />
          </button>
        )}

        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={busy}
          onClick={handleStopAndSave}
          title="Save & finish session"
        >
          <CheckCircle2 size={13} />
          <span>Save</span>
        </button>
      </div>
    </div>
  );
};
