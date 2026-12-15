import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Calendar as CalendarIcon,
  Coffee,
  Edit3,
  List,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Square,
  Trash2,
} from 'lucide-react';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import type { ProjectDto, StudySessionDto, StudySessionType, TimerMode } from '../types/api';
import { formatClock, formatDateTimeShort, formatMinutes } from '../utils/formatters';
import { EmptyState, Modal } from '../components/ui/Primitives';

const SESSION_TYPES: StudySessionType[] = [
  'Learning',
  'Revision',
  'CodingImplementation',
  'ProblemSolving',
  'ProjectDevelopment',
  'PracticeAssessment',
];

export const StudyTimerPage: React.FC = () => {
  const {
    settings,
    technologies,
    topics,
    timerState,
    liveTimerSeconds,
    dataVersion,
    refreshTimer,
    pauseTimerInstant,
    resumeTimerInstant,
    refreshCoreData,
    setInspectedTopicId,
    notify,
  } = useApp();

  const [searchParams] = useSearchParams();

  // Timer configuration form when idle (or synced draft while running)
  const [mode, setMode] = useState<TimerMode>('Pomodoro');
  const [countdownMins, setCountdownMins] = useState(45);
  const [pomoWork, setPomoWork] = useState(25);
  const [shortBreak, setShortBreak] = useState(5);
  const [longBreak, setLongBreak] = useState(15);
  const [pomoCycles, setPomoCycles] = useState(4);

  const [sessionType, setSessionType] = useState<StudySessionType>('Learning');
  const [selectedTechId, setSelectedTechId] = useState<number | ''>('');
  const [selectedProjectId, setSelectedProjectId] = useState<number | ''>('');
  const [selectedTopicIds, setSelectedTopicIds] = useState<number[]>([]);
  const [topicFilter, setTopicFilter] = useState('');
  const [draftNotes, setDraftNotes] = useState('');
  const [draftOutcome, setDraftOutcome] = useState('');
  const [focusRating, setFocusRating] = useState(4);

  // Prompt-on-Start Modal ("What topic or activity are you studying?")
  const [startPromptOpen, setStartPromptOpen] = useState(false);
  const [promptTopicId, setPromptTopicId] = useState<number | ''>('');
  const [timerBusy, setTimerBusy] = useState(false);
  const [promptCustomActivity, setPromptCustomActivity] = useState('');

  // History & Calendar state
  const [sessions, setSessions] = useState<StudySessionDto[]>([]);
  const [projects, setProjects] = useState<ProjectDto[]>([]);
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [historySearch, setHistorySearch] = useState('');
  const [filterType, setFilterType] = useState<string>('');
  const [filterTechId, setFilterTechId] = useState<string>('');
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  // Manual / Edit Session Modal
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [editingSession, setEditingSession] = useState<StudySessionDto | null>(null);
  const [manualDate, setManualDate] = useState(() => new Date().toISOString().slice(0, 16));
  const [manualDuration, setManualDuration] = useState(45);
  const [manualType, setManualType] = useState<StudySessionType>('Learning');
  const [manualTechId, setManualTechId] = useState<number | ''>('');
  const [manualProjectId, setManualProjectId] = useState<number | ''>('');
  const [manualTopicIds, setManualTopicIds] = useState<number[]>([]);
  const [manualFocus, setManualFocus] = useState(4);
  const [manualNotes, setManualNotes] = useState('');
  const [manualOutcome, setManualOutcome] = useState('');

  useEffect(() => {
    if (settings) {
      setCountdownMins(settings.defaultCountdownMinutes || 45);
      setPomoWork(settings.pomodoroWorkMinutes || 25);
      setShortBreak(settings.shortBreakMinutes || 5);
      setLongBreak(settings.longBreakMinutes || 15);
      setPomoCycles(settings.pomodoroCyclesBeforeLongBreak || 4);
    }
  }, [settings]);

  // Sync active server timer draft fields on load / recovery
  useEffect(() => {
    if (timerState && timerState.status !== 'Idle') {
      setMode(timerState.mode);
      setSessionType(timerState.sessionType);
      setSelectedTechId(timerState.technologyId ?? '');
      setSelectedProjectId(timerState.projectId ?? '');
      setSelectedTopicIds(timerState.selectedTopicIds || []);
      setDraftNotes(timerState.draftNotes || '');
      setDraftOutcome(timerState.draftOutcome || '');
      setFocusRating(timerState.focusRating || 4);
    } else {
      const preselectTopic = Number(searchParams.get('topicId'));
      if (preselectTopic && !Number.isNaN(preselectTopic)) {
        setSelectedTopicIds((prev) => (prev.includes(preselectTopic) ? prev : [preselectTopic]));
        const found = topics.find((t) => t.id === preselectTopic);
        if (found) setSelectedTechId(found.technologyId);
      }
    }
  }, [timerState?.status, searchParams, topics]);

  const loadHistory = async () => {
    try {
      const [sess, projs] = await Promise.all([
        api.getSessions({
          sessionType: filterType || undefined,
          technologyId: filterTechId ? Number(filterTechId) : undefined,
          search: historySearch || undefined,
        }),
        api.getProjects(),
      ]);
      setSessions(sess);
      setProjects(projs);
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  useEffect(() => {
    loadHistory();
  }, [dataVersion, filterType, filterTechId, historySearch]);

  const isRunning = timerState?.status === 'Running' || timerState?.status === 'BreakRunning';
  const isActive = timerState && timerState.status !== 'Idle';

  const handleOpenStartPrompt = () => {
    setPromptTopicId(selectedTopicIds[0] ?? '');
    setPromptCustomActivity(draftNotes);
    setStartPromptOpen(true);
  };

  const handleConfirmStartPrompt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (timerBusy) return;
    if (promptTopicId === '' && !promptCustomActivity.trim() && selectedTopicIds.length === 0) {
      notify('Select a topic or enter the activity you are working on.', 'error');
      return;
    }

    const chosenTopicIds =
      promptTopicId !== ''
        ? Array.from(new Set([Number(promptTopicId), ...selectedTopicIds]))
        : selectedTopicIds;
    const primaryTopic = topics.find((t) => t.id === chosenTopicIds[0]);
    const techId =
      selectedTechId !== ''
        ? Number(selectedTechId)
        : primaryTopic?.technologyId ?? null;
    const notesToLog = promptCustomActivity.trim();

    setSelectedTopicIds(chosenTopicIds);
    if (techId) setSelectedTechId(techId);
    setDraftNotes(notesToLog);

    setTimerBusy(true);
    try {
      await api.startTimer({
        mode,
        targetDurationMinutes: mode === 'Pomodoro' ? pomoWork : countdownMins,
        pomodoroWorkMinutes: pomoWork,
        shortBreakMinutes: shortBreak,
        longBreakMinutes: longBreak,
        cyclesBeforeLongBreak: pomoCycles,
        sessionType,
        technologyId: techId,
        projectId: selectedProjectId === '' ? null : Number(selectedProjectId),
        topicIds: chosenTopicIds,
        draftNotes: notesToLog,
      });
      setStartPromptOpen(false);
      await refreshTimer();
      notify(
        primaryTopic
          ? `Tracking focus on "${primaryTopic.name}".`
          : `Tracking activity: "${notesToLog}".`
      );
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setTimerBusy(false);
    }
  };

  const handlePauseResume = () => {
    if (isRunning) {
      void pauseTimerInstant();
    } else {
      void resumeTimerInstant();
    }
  };

  const handleSaveDraftWhileActive = async (nextTopicIds?: number[]) => {
    if (!isActive) return;
    try {
      await api.updateTimerDraft({
        sessionType,
        technologyId: selectedTechId === '' ? null : Number(selectedTechId),
        projectId: selectedProjectId === '' ? null : Number(selectedProjectId),
        topicIds: nextTopicIds ?? selectedTopicIds,
        draftNotes,
        draftOutcome,
        focusRating,
      });
      await refreshTimer();
    } catch {
      // silent draft sync
    }
  };

  const handleStopAndSave = async () => {
    if (timerBusy) return;
    setTimerBusy(true);
    try {
      const saved = await api.stopTimer({
        sessionType,
        technologyId: selectedTechId === '' ? null : Number(selectedTechId),
        projectId: selectedProjectId === '' ? null : Number(selectedProjectId),
        topicIds: selectedTopicIds,
        notes: draftNotes,
        outcome: draftOutcome,
        focusRating,
      });
      setDraftNotes('');
      setDraftOutcome('');
      notify(`Saved ${saved.durationMinutes}m study session and updated topic totals!`);
      await Promise.all([refreshCoreData(), loadHistory()]);
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setTimerBusy(false);
    }
  };

  const handleRestart = async () => {
    if (timerBusy) return;
    setTimerBusy(true);
    try {
      await api.restartTimer();
      await refreshTimer();
      notify('Timer restarted from 00:00.');
    } finally {
      setTimerBusy(false);
    }
  };

  const handleDiscard = async () => {
    if (timerBusy) return;
    if (!window.confirm('Discard current active timer without saving a study session?')) return;
    setTimerBusy(true);
    try {
      await api.discardTimer();
      await refreshTimer();
      notify('Discarded active timer.');
    } finally {
      setTimerBusy(false);
    }
  };

  const toggleTopic = (id: number) => {
    const next = selectedTopicIds.includes(id)
      ? selectedTopicIds.filter((x) => x !== id)
      : [...selectedTopicIds, id];
    setSelectedTopicIds(next);
    if (isActive) {
      handleSaveDraftWhileActive(next);
    }
  };

  const toLocalDatetimeInput = (date: Date) => {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  };

  const openManualModal = (existing?: StudySessionDto) => {
    if (existing) {
      setEditingSession(existing);
      setManualDate(toLocalDatetimeInput(new Date(existing.startTimeUtc)));
      setManualDuration(existing.durationMinutes);
      setManualType(existing.sessionType);
      setManualTechId(existing.technologyId ?? '');
      setManualProjectId(existing.projectId ?? '');
      setManualTopicIds(existing.topics.map((t) => t.topicId));
      setManualFocus(existing.focusRating);
      setManualNotes(existing.notes);
      setManualOutcome(existing.outcome);
    } else {
      setEditingSession(null);
      setManualDate(toLocalDatetimeInput(new Date()));
      setManualDuration(45);
      setManualType('Learning');
      setManualTechId('');
      setManualProjectId('');
      setManualTopicIds([]);
      setManualFocus(4);
      setManualNotes('');
      setManualOutcome('');
    }
    setManualModalOpen(true);
  };

  const handleSaveManualSession = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        startTimeUtc: new Date(manualDate).toISOString(),
        durationMinutes: Number(manualDuration),
        breakMinutes: 0,
        timerModeUsed: 'Stopwatch',
        sessionType: manualType,
        technologyId: manualTechId === '' ? null : Number(manualTechId),
        projectId: manualProjectId === '' ? null : Number(manualProjectId),
        focusRating: Number(manualFocus),
        notes: manualNotes,
        outcome: manualOutcome,
        topicIds: manualTopicIds,
      };
      if (editingSession) {
        await api.updateSession(editingSession.id, payload);
        notify('Updated study session and recalculated topic totals.');
      } else {
        await api.createSession(payload);
        notify('Logged manual study session and updated topic totals.');
      }
      setManualModalOpen(false);
      await Promise.all([refreshCoreData(), loadHistory()]);
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const handleDeleteSession = async (id: number) => {
    if (!window.confirm('Delete this study session? Associated topic study minutes will be recalculated accurately.')) {
      return;
    }
    try {
      await api.deleteSession(id);
      notify('Deleted study session.');
      await Promise.all([refreshCoreData(), loadHistory()]);
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const filteredSelectableTopics = useMemo(() => {
    return topics.filter((t) => {
      if (selectedTechId !== '' && t.technologyId !== Number(selectedTechId)) return false;
      if (topicFilter.trim()) {
        const q = topicFilter.toLowerCase();
        return t.name.toLowerCase().includes(q) || t.technologyName.toLowerCase().includes(q);
      }
      return true;
    });
  }, [topics, selectedTechId, topicFilter]);

  // Calendar grid helper
  const calendarDays = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const firstDay = new Date(year, month, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const mapByDate = new Map<string, { minutes: number; items: StudySessionDto[] }>();
    const pad = (n: number) => String(n).padStart(2, '0');
    sessions.forEach((s) => {
      const localDt = new Date(s.startTimeUtc);
      const key = `${localDt.getFullYear()}-${pad(localDt.getMonth() + 1)}-${pad(localDt.getDate())}`;
      const cur = mapByDate.get(key) || { minutes: 0, items: [] };
      cur.minutes += s.durationMinutes;
      cur.items.push(s);
      mapByDate.set(key, cur);
    });

    const cells: Array<{ day: number | null; dateStr: string; minutes: number; count: number }> = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push({ day: null, dateStr: `pad-${i}`, minutes: 0, count: 0 });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const entry = mapByDate.get(iso);
      cells.push({
        day: d,
        dateStr: iso,
        minutes: entry?.minutes || 0,
        count: entry?.items.length || 0,
      });
    }
    return cells;
  }, [calendarMonth, sessions]);

  const mainClock =
    (isActive ? timerState!.mode : mode) === 'Stopwatch'
      ? formatClock(isActive ? liveTimerSeconds.studySeconds : 0)
      : isActive
      ? formatClock(liveTimerSeconds.remainingSeconds)
      : formatClock(((mode === 'Pomodoro' ? pomoWork : countdownMins) || 25) * 60);

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">Study Timer & Session Tracker</h1>
          <p className="page-subtitle">
            Server-timestamped deep-work clock. Survives page refreshes, inactive browser tabs, and restarts without
            losing a second.
          </p>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => openManualModal()}>
          <Plus size={15} /> Log Manual Session
        </button>
      </div>

      {/* ACTIVE TIMER WORKSTATION */}
      <div className="grid-sidebar-right">
        <div className="glass-card accent-glow stack-lg" style={{ textAlign: 'center', padding: '30px 26px' }}>
          <div className="flex-between flex-wrap">
            <div className="tabs-bar">
              {(['Pomodoro', 'Countdown', 'Stopwatch'] as TimerMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  disabled={Boolean(isActive)}
                  className={`tab-btn ${(isActive ? timerState!.mode : mode) === m ? 'active' : ''}`}
                  onClick={() => setMode(m)}
                >
                  {m}
                </button>
              ))}
            </div>
            {isActive && (
              <span className="badge" style={{ borderColor: 'var(--accent-border)', color: 'var(--accent)' }}>
                {timerState!.isOnBreak
                  ? `Break Phase • Cycle #${timerState!.currentCycle}`
                  : `${timerState!.status} • Cycle #${timerState!.currentCycle}`}
              </span>
            )}
          </div>

          <div
            data-testid="timer-clock-display"
            style={{
              fontSize: 'clamp(52px, 7vw, 84px)',
              fontWeight: 800,
              fontFamily: 'var(--font-mono)',
              letterSpacing: '-0.04em',
              color: timerState?.isOnBreak ? '#38bdf8' : 'var(--text-primary)',
              textShadow: isRunning ? '0 0 38px rgba(93, 240, 168, 0.25)' : 'none',
              margin: '10px 0',
            }}
          >
            {mainClock}
          </div>

          {isActive && (
            <div className="stack-sm" style={{ alignItems: 'center' }}>
              <div
                className="badge status-Mastered"
                style={{ fontSize: 12.5, padding: '5px 14px' }}
              >
                Logging:{' '}
                {selectedTopicIds.length > 0
                  ? selectedTopicIds
                      .map((id) => topics.find((t) => t.id === id)?.name)
                      .filter(Boolean)
                      .join(', ')
                  : draftNotes || sessionType}
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                Accumulated Study: <strong>{formatClock(liveTimerSeconds.studySeconds)}</strong> • Break Time:{' '}
                <strong>{formatClock(liveTimerSeconds.breakSeconds)}</strong>
              </div>
            </div>
          )}

          {/* Mode Config when Idle */}
          {!isActive && mode === 'Countdown' && (
            <div className="flex-row" style={{ justifyContent: 'center' }}>
              <label className="form-label">Target Minutes:</label>
              <input
                type="number"
                className="input"
                style={{ width: 95 }}
                min={1}
                max={360}
                value={countdownMins}
                onChange={(e) => setCountdownMins(Number(e.target.value))}
              />
            </div>
          )}

          {!isActive && mode === 'Pomodoro' && (
            <div className="grid-4" style={{ textAlign: 'left' }}>
              <div className="form-group">
                <label className="form-label">Focus (min)</label>
                <input
                  type="number"
                  className="input"
                  min={1}
                  max={180}
                  value={pomoWork}
                  onChange={(e) => setPomoWork(Number(e.target.value))}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Short Break</label>
                <input
                  type="number"
                  className="input"
                  min={1}
                  max={60}
                  value={shortBreak}
                  onChange={(e) => setShortBreak(Number(e.target.value))}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Long Break</label>
                <input
                  type="number"
                  className="input"
                  min={1}
                  max={90}
                  value={longBreak}
                  onChange={(e) => setLongBreak(Number(e.target.value))}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Cycles</label>
                <input
                  type="number"
                  className="input"
                  min={1}
                  max={10}
                  value={pomoCycles}
                  onChange={(e) => setPomoCycles(Number(e.target.value))}
                />
              </div>
            </div>
          )}

          {/* Primary Controls */}
          <div className="flex-row flex-wrap" style={{ justifyContent: 'center', gap: 12 }}>
            {!isActive ? (
              <button
                type="button"
                className="btn btn-primary"
                style={{ padding: '12px 28px', fontSize: 15 }}
                onClick={handleOpenStartPrompt}
              >
                <Play size={18} /> Start Session
              </button>
            ) : (
              <>
                <button type="button" className="btn btn-primary" onClick={handlePauseResume}>
                  {isRunning ? <Pause size={16} /> : <Play size={16} />}
                  {isRunning ? 'Pause' : 'Resume'}
                </button>
                {timerState!.mode === 'Pomodoro' && (
                  <button
                    type="button"
                    className="btn"
                    disabled={timerBusy}
                    onClick={async () => {
                      if (timerBusy) return;
                      setTimerBusy(true);
                      try {
                        await api.switchTimerPhase();
                        await refreshTimer();
                      } finally {
                        setTimerBusy(false);
                      }
                    }}
                  >
                    <Coffee size={16} /> {timerState!.isOnBreak ? 'Start Next Work Cycle' : 'Take Break'}
                  </button>
                )}
                <button type="button" className="btn" disabled={timerBusy} onClick={handleStopAndSave}>
                  <Square size={15} /> {timerBusy ? 'Saving...' : 'Complete & Save Session'}
                </button>
                <button type="button" className="btn btn-ghost" disabled={timerBusy} onClick={handleRestart}>
                  <RotateCcw size={15} /> Restart
                </button>
                <button type="button" className="btn btn-danger btn-sm" disabled={timerBusy} onClick={handleDiscard}>
                  Discard
                </button>
              </>
            )}
          </div>
        </div>

        {/* Session Context & Multi-Topic Association Panel */}
        <div className="glass-card stack-md">
          <h3 className="section-title" style={{ margin: 0 }}>
            Session Context & Linked Topics
          </h3>

          <div className="grid-2">
            <div className="form-group">
              <label className="form-label">Session Type</label>
              <select
                className="select"
                value={sessionType}
                onChange={(e) => setSessionType(e.target.value as StudySessionType)}
                onBlur={() => handleSaveDraftWhileActive()}
              >
                {SESSION_TYPES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Technology Filter</label>
              <select
                className="select"
                value={selectedTechId}
                onChange={(e) => setSelectedTechId(e.target.value ? Number(e.target.value) : '')}
              >
                <option value="">All Technologies</option>
                {technologies.map((tech) => (
                  <option key={tech.id} value={tech.id}>
                    {tech.name} ({tech.sectorName})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid-2">
            <div className="form-group">
              <label className="form-label">Associated Project (Optional)</label>
              <select
                className="select"
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value ? Number(e.target.value) : '')}
                onBlur={() => handleSaveDraftWhileActive()}
              >
                <option value="">None</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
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
                onMouseUp={() => handleSaveDraftWhileActive()}
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">
              Topics Studied in This Session ({selectedTopicIds.length} selected)
            </label>
            <input
              className="input"
              placeholder="Filter topics to attach..."
              value={topicFilter}
              onChange={(e) => setTopicFilter(e.target.value)}
            />
            <div
              style={{
                maxHeight: 150,
                overflowY: 'auto',
                border: '1px solid var(--border-glass)',
                borderRadius: 11,
                padding: 8,
                display: 'flex',
                flexWrap: 'wrap',
                gap: 6,
              }}
            >
              {filteredSelectableTopics.map((t) => {
                const active = selectedTopicIds.includes(t.id);
                return (
                  <button
                    key={t.id}
                    type="button"
                    className={`btn btn-sm ${active ? 'btn-primary' : ''}`}
                    onClick={() => toggleTopic(t.id)}
                  >
                    {t.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Session Notes & Outcome</label>
            <textarea
              className="textarea"
              placeholder="What did you build, understand, or debug during this session?"
              value={draftNotes}
              onChange={(e) => setDraftNotes(e.target.value)}
              onBlur={() => handleSaveDraftWhileActive()}
            />
          </div>
        </div>
      </div>

      {/* SESSION HISTORY & CALENDAR VIEW */}
      <div className="glass-card stack-md">
        <div className="flex-between flex-wrap">
          <h3 className="section-title" style={{ margin: 0 }}>
            Recorded Study Sessions ({sessions.length})
          </h3>
          <div className="tabs-bar">
            <button
              type="button"
              className={`tab-btn ${viewMode === 'list' ? 'active' : ''}`}
              onClick={() => setViewMode('list')}
            >
              <List size={14} /> Session List
            </button>
            <button
              type="button"
              className={`tab-btn ${viewMode === 'calendar' ? 'active' : ''}`}
              onClick={() => setViewMode('calendar')}
            >
              <CalendarIcon size={14} /> Calendar View
            </button>
          </div>
        </div>

        <div className="filter-toolbar" style={{ marginBottom: 4 }}>
          <input
            className="input"
            style={{ maxWidth: 280 }}
            placeholder="Search notes, outcomes, topics..."
            value={historySearch}
            onChange={(e) => setHistorySearch(e.target.value)}
          />
          <select className="select" style={{ maxWidth: 200 }} value={filterType} onChange={(e) => setFilterType(e.target.value)}>
            <option value="">All Session Types</option>
            {SESSION_TYPES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
          <select
            className="select"
            style={{ maxWidth: 210 }}
            value={filterTechId}
            onChange={(e) => setFilterTechId(e.target.value)}
          >
            <option value="">All Technologies</option>
            {technologies.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>

        {viewMode === 'list' ? (
          sessions.length === 0 ? (
            <EmptyState
              title="No study sessions found"
              description="Start the timer above or log a manual session to begin tracking your engineering hours."
            />
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date & Time</th>
                    <th>Duration</th>
                    <th>Type</th>
                    <th>Topics & Project</th>
                    <th>Focus</th>
                    <th>Notes / Outcome</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {sessions.map((s) => (
                    <tr key={s.id}>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <div>{formatDateTimeShort(s.startTimeUtc)}</div>
                        {s.isDemo && <span className="badge">Demo</span>}
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
                        {formatMinutes(s.durationMinutes)}
                      </td>
                      <td>
                        <span className="badge">{s.sessionType}</span>
                      </td>
                      <td>
                        <div className="flex-row flex-wrap" style={{ gap: 5 }}>
                          {s.topics.map((t) => (
                            <button
                              key={t.topicId}
                              type="button"
                              className="badge"
                              style={{ cursor: 'pointer' }}
                              onClick={() => setInspectedTopicId(t.topicId)}
                            >
                              {t.topicName} ({t.allocatedMinutes}m)
                            </button>
                          ))}
                          {s.projectName && <span className="badge">Proj: {s.projectName}</span>}
                        </div>
                      </td>
                      <td>{s.focusRating}/5</td>
                      <td style={{ maxWidth: 340, fontSize: 13, color: 'var(--text-muted)' }}>
                        <div>{s.notes}</div>
                        {s.outcome && (
                          <div style={{ color: 'var(--accent)', fontSize: 12, marginTop: 2 }}>
                            Outcome: {s.outcome}
                          </div>
                        )}
                      </td>
                      <td>
                        <div className="flex-row">
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => openManualModal(s)}
                            aria-label="Edit session"
                          >
                            <Edit3 size={14} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => handleDeleteSession(s.id)}
                            aria-label="Delete session"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : (
          <div className="stack-md">
            <div className="flex-between">
              <button
                type="button"
                className="btn btn-sm"
                onClick={() =>
                  setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1))
                }
              >
                Previous Month
              </button>
              <strong>
                {calendarMonth.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
              </strong>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() =>
                  setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1))
                }
              >
                Next Month
              </button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 8 }}>
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
                <div key={d} style={{ fontSize: 12, color: 'var(--text-subtle)', textAlign: 'center' }}>
                  {d}
                </div>
              ))}
              {calendarDays.map((cell) => (
                <div
                  key={cell.dateStr}
                  style={{
                    minHeight: 74,
                    padding: 8,
                    borderRadius: 11,
                    border: '1px solid var(--border-glass)',
                    background:
                      cell.minutes > 0 ? 'rgba(93, 240, 168, 0.11)' : cell.day ? 'rgba(154,166,196,0.03)' : 'transparent',
                  }}
                >
                  {cell.day && (
                    <>
                      <div style={{ fontSize: 12, fontWeight: 700 }}>{cell.day}</div>
                      {cell.minutes > 0 && (
                        <div style={{ marginTop: 8, fontSize: 12, color: 'var(--accent)', fontFamily: 'var(--font-mono)' }}>
                          {formatMinutes(cell.minutes)}
                          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{cell.count} sess.</div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* MANUAL / EDIT STUDY SESSION MODAL */}
      <Modal
        open={manualModalOpen}
        title={editingSession ? 'Edit Study Session' : 'Log Manual Study Session'}
        onClose={() => setManualModalOpen(false)}
      >
        <form className="stack-md" onSubmit={handleSaveManualSession}>
          <div className="grid-2">
            <div className="form-group">
              <label className="form-label">Start Date & Time</label>
              <input
                type="datetime-local"
                className="input"
                required
                value={manualDate}
                onChange={(e) => setManualDate(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Duration (minutes)</label>
              <input
                type="number"
                className="input"
                min={1}
                max={1440}
                required
                value={manualDuration}
                onChange={(e) => setManualDuration(Number(e.target.value))}
              />
            </div>
          </div>

          <div className="grid-3">
            <div className="form-group">
              <label className="form-label">Session Type</label>
              <select
                className="select"
                value={manualType}
                onChange={(e) => setManualType(e.target.value as StudySessionType)}
              >
                {SESSION_TYPES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Technology</label>
              <select
                className="select"
                value={manualTechId}
                onChange={(e) => setManualTechId(e.target.value ? Number(e.target.value) : '')}
              >
                <option value="">Auto / None</option>
                {technologies.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Focus Rating (1-5)</label>
              <input
                type="number"
                className="input"
                min={1}
                max={5}
                value={manualFocus}
                onChange={(e) => setManualFocus(Number(e.target.value))}
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Project Association (Optional)</label>
            <select
              className="select"
              value={manualProjectId}
              onChange={(e) => setManualProjectId(e.target.value ? Number(e.target.value) : '')}
            >
              <option value="">None</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Related Central Topics ({manualTopicIds.length} selected)</label>
            <div
              style={{
                maxHeight: 150,
                overflowY: 'auto',
                border: '1px solid var(--border-glass)',
                borderRadius: 11,
                padding: 8,
                display: 'flex',
                flexWrap: 'wrap',
                gap: 6,
              }}
            >
              {topics.map((t) => {
                const on = manualTopicIds.includes(t.id);
                return (
                  <button
                    key={t.id}
                    type="button"
                    className={`btn btn-sm ${on ? 'btn-primary' : ''}`}
                    onClick={() =>
                      setManualTopicIds((prev) => (prev.includes(t.id) ? prev.filter((x) => x !== t.id) : [...prev, t.id]))
                    }
                  >
                    {t.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Notes</label>
            <textarea className="textarea" value={manualNotes} onChange={(e) => setManualNotes(e.target.value)} />
          </div>

          <div className="form-group">
            <label className="form-label">Key Outcome</label>
            <input className="input" value={manualOutcome} onChange={(e) => setManualOutcome(e.target.value)} />
          </div>

          <div className="flex-row" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn" onClick={() => setManualModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              {editingSession ? 'Update Session' : 'Save Session'}
            </button>
          </div>
        </form>
      </Modal>

      {/* START TIMER TOPIC / ACTIVITY PROMPT MODAL */}
      <Modal
        open={startPromptOpen}
        title="What are you studying right now?"
        onClose={() => setStartPromptOpen(false)}
      >
        <form className="stack-md" onSubmit={handleConfirmStartPrompt}>
          <p style={{ margin: 0, fontSize: 13.5, color: 'var(--muted)' }}>
            Pick a topic from your curriculum or describe a custom activity — Carbon OS will track your focus time and
            log it directly into your daily & monthly analytics.
          </p>

          <div className="form-group">
            <label className="form-label">Studying Topic (Optional if entering custom activity)</label>
            <select
              className="select"
              autoFocus
              value={promptTopicId}
              onChange={(e) => setPromptTopicId(e.target.value ? Number(e.target.value) : '')}
            >
              <option value="">— Custom Activity / Non-Topic Session —</option>
              {topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.technologyName})
                </option>
              ))}
            </select>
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
              <label className="form-label">Linked Project (Optional)</label>
              <select
                className="select"
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value ? Number(e.target.value) : '')}
              >
                <option value="">None</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">
              {promptTopicId === '' ? 'Activity Description (Required)' : 'Session Goal / Notes (Optional)'}
            </label>
            <input
              className="input"
              placeholder={
                promptTopicId === ''
                  ? 'e.g., Solving Codeforces problems, Reading System Design, Code Review...'
                  : 'e.g., Implementing custom middleware & testing error responses...'
              }
              value={promptCustomActivity}
              onChange={(e) => setPromptCustomActivity(e.target.value)}
            />
          </div>

          <div className="flex-row" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn" onClick={() => setStartPromptOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              <Play size={15} /> Begin & Log {mode}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
