import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Coffee, Play, RotateCcw } from 'lucide-react';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import { playTimerChime } from '../utils/timerChime';
import { Modal } from './ui/Primitives';

type PromptPhase = 'focus-ended' | 'break-ended' | 'countdown-ended' | null;

/**
 * Global listener that detects when a Pomodoro focus, Pomodoro break, or Countdown block hits 00:00,
 * pauses the backend clock immediately (preventing phantom overtime), plays a chime, and asks the
 * user for explicit confirmation before starting the break or continuing the next focus cycle.
 */
export const PomodoroPhasePromptModal: React.FC = () => {
  const {
    timerState,
    liveTimerSeconds,
    topics,
    settings,
    refreshTimer,
    refreshCoreData,
    notify,
  } = useApp();

  const [promptPhase, setPromptPhase] = useState<PromptPhase>(null);
  const [busy, setBusy] = useState(false);

  // Track which phase key we already prompted for so we never double-trigger on the same block
  const promptedKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!timerState || timerState.status === 'Idle' || timerState.mode === 'Stopwatch') {
      setPromptPhase(null);
      promptedKeyRef.current = null;
      return;
    }

    const isRunning = timerState.status === 'Running' || timerState.status === 'BreakRunning';
    if (!isRunning) return;

    if (liveTimerSeconds.remainingSeconds > 0) return;

    const phaseKey = `${timerState.startedAtUtc || ''}-${timerState.currentCycle}-${timerState.isOnBreak ? 'B' : 'W'}-${timerState.targetDurationSeconds}`;
    if (promptedKeyRef.current === phaseKey) return;
    promptedKeyRef.current = phaseKey;

    const nextPrompt: PromptPhase =
      timerState.mode === 'Countdown'
        ? 'countdown-ended'
        : timerState.isOnBreak
        ? 'break-ended'
        : 'focus-ended';

    setPromptPhase(nextPrompt);

    // Pause immediately on the server so idle wait time isn't logged as fake study/break time
    api
      .pauseTimer()
      .then(() => refreshTimer())
      .catch(() => {});

    if (settings?.enableReminders !== false) {
      playTimerChime(nextPrompt === 'break-ended' ? 'break-done' : 'focus-done');
    }

    if (
      settings?.enableReminders !== false &&
      typeof Notification !== 'undefined' &&
      Notification.permission === 'granted'
    ) {
      const title =
        nextPrompt === 'focus-ended'
          ? 'Focus block complete!'
          : nextPrompt === 'break-ended'
          ? 'Break complete!'
          : 'Countdown complete!';
      const body =
        nextPrompt === 'focus-ended'
          ? 'Confirm in Carbon OS to start your break.'
          : nextPrompt === 'break-ended'
          ? 'Confirm in Carbon OS to continue your study session.'
          : 'Save your study session to log your progress.';
      try {
        new Notification(title, { body });
      } catch {
        // ignore notification errors
      }
    }
  }, [timerState, liveTimerSeconds.remainingSeconds, settings, refreshTimer]);

  if (!promptPhase || !timerState || timerState.status === 'Idle') return null;

  const isLongBreakNext =
    timerState.currentCycle % Math.max(1, timerState.cyclesBeforeLongBreak) === 0;
  const nextBreakMinutes = isLongBreakNext ? timerState.longBreakMinutes : timerState.shortBreakMinutes;

  const activeTopicName =
    timerState.selectedTopicIds
      .map((id) => topics.find((t) => t.id === id)?.name)
      .filter(Boolean)
      .join(', ') ||
    timerState.draftNotes ||
    timerState.sessionType;

  const handleStartBreak = async () => {
    setBusy(true);
    try {
      await api.switchTimerPhase();
      setPromptPhase(null);
      await refreshTimer();
      notify(`Started ${nextBreakMinutes}m ${isLongBreakNext ? 'long' : 'short'} break.`);
    } catch (err: any) {
      notify(err.message || 'Could not start break', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleContinueNextFocus = async () => {
    setBusy(true);
    try {
      if (!timerState.isOnBreak) {
        // Skipping break: switch to break then immediately switch to next work cycle
        await api.switchTimerPhase();
      }
      await api.switchTimerPhase();
      setPromptPhase(null);
      await refreshTimer();
      notify(`Continuing to Focus Cycle #${timerState.currentCycle + 1}.`);
    } catch (err: any) {
      notify(err.message || 'Could not continue session', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleFinishAndSave = async () => {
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
      setPromptPhase(null);
      notify(`Logged ${saved.durationMinutes}m study session!`);
      await Promise.all([refreshTimer(), refreshCoreData()]);
    } catch (err: any) {
      notify(err.message || 'Could not save session', 'error');
    } finally {
      setBusy(false);
    }
  };

  const title =
    promptPhase === 'focus-ended'
      ? `Focus Cycle #${timerState.currentCycle} Complete`
      : promptPhase === 'break-ended'
      ? 'Break Time Complete'
      : 'Countdown Complete';

  return (
    <Modal open={true} title={title} onClose={() => setPromptPhase(null)}>
      <div className="stack-md">
        <div
          className="glass-card"
          style={{
            padding: 16,
            borderColor:
              promptPhase === 'break-ended'
                ? 'rgba(56, 189, 248, 0.35)'
                : 'rgba(93, 240, 168, 0.35)',
          }}
        >
          <div className="stat-label" style={{ color: 'var(--accent)' }}>
            {promptPhase === 'focus-ended'
              ? 'Ready for your break?'
              : promptPhase === 'break-ended'
              ? 'Ready to resume studying?'
              : 'Target time reached'}
          </div>
          <p style={{ margin: '8px 0 0', fontSize: 14.5, lineHeight: 1.55 }}>
            {promptPhase === 'focus-ended' && (
              <>
                You completed <strong>{timerState.pomodoroWorkMinutes}m</strong> on{' '}
                <strong>{activeTopicName}</strong>. Would you like to start your{' '}
                <strong>
                  {nextBreakMinutes}m {isLongBreakNext ? 'long' : 'short'} break
                </strong>{' '}
                now?
              </>
            )}
            {promptPhase === 'break-ended' && (
              <>
                Your break has ended. Are you continuing to{' '}
                <strong>Focus Cycle #{timerState.currentCycle + 1}</strong> on{' '}
                <strong>{activeTopicName}</strong>?
              </>
            )}
            {promptPhase === 'countdown-ended' && (
              <>
                Your countdown session for <strong>{activeTopicName}</strong> has finished. Save
                and log your time to Analytics now?
              </>
            )}
          </p>
        </div>

        <div className="flex-row flex-wrap" style={{ justifyContent: 'flex-end', gap: 10 }}>
          {promptPhase === 'focus-ended' && (
            <>
              <button
                type="button"
                className="btn"
                disabled={busy}
                onClick={handleFinishAndSave}
              >
                <CheckCircle2 size={15} /> Finish & Save Session
              </button>
              <button
                type="button"
                className="btn"
                disabled={busy}
                onClick={handleContinueNextFocus}
              >
                <RotateCcw size={15} /> Skip Break & Continue
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={handleStartBreak}
              >
                <Coffee size={15} /> Start {nextBreakMinutes}m Break
              </button>
            </>
          )}

          {promptPhase === 'break-ended' && (
            <>
              <button
                type="button"
                className="btn"
                disabled={busy}
                onClick={handleFinishAndSave}
              >
                <CheckCircle2 size={15} /> End & Save Session
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={handleContinueNextFocus}
              >
                <Play size={15} /> Continue to Cycle #{timerState.currentCycle + 1}
              </button>
            </>
          )}

          {promptPhase === 'countdown-ended' && (
            <>
              <button
                type="button"
                className="btn"
                disabled={busy}
                onClick={() => setPromptPhase(null)}
              >
                Dismiss
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={handleFinishAndSave}
              >
                <CheckCircle2 size={15} /> Save & Log Session
              </button>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
};
