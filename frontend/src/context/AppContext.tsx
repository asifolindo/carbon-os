import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, getAuthToken, setAuthToken } from '../api/client';
import { formatClock } from '../utils/formatters';
import type {
  ActiveTimerStateDto,
  AuthResponseDto,
  AuthUserDto,
  NotificationReminderDto,
  SectorDto,
  TechnologyDto,
  TopicSummaryDto,
  UserSettingsDto,
} from '../types/api';

interface ToastMessage {
  id: number;
  text: string;
  type: 'success' | 'error';
}

interface AppContextValue {
  user: AuthUserDto | null;
  authLoading: boolean;
  settings: UserSettingsDto | null;
  sectors: SectorDto[];
  technologies: TechnologyDto[];
  topics: TopicSummaryDto[];
  notifications: NotificationReminderDto[];
  timerState: ActiveTimerStateDto | null;
  liveTimerSeconds: { studySeconds: number; breakSeconds: number; remainingSeconds: number };
  inspectedTopicId: number | null;
  isSearchOpen: boolean;
  isTimerDrawerOpen: boolean;
  timerDrawerTopicId: number | null;
  dataVersion: number;
  setInspectedTopicId: (id: number | null) => void;
  setIsSearchOpen: (open: boolean) => void;
  openTimerDrawer: (preselectTopicId?: number) => void;
  closeTimerDrawer: () => void;
  loginWithResponse: (res: AuthResponseDto) => Promise<void>;
  logout: () => void;
  refreshCoreData: () => Promise<void>;
  refreshTimer: () => Promise<void>;
  pauseTimerInstant: () => Promise<void>;
  resumeTimerInstant: () => Promise<void>;
  applySettingsLocally: (next: UserSettingsDto) => void;
  notify: (text: string, type?: 'success' | 'error') => void;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUserDto | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [settings, setSettings] = useState<UserSettingsDto | null>(null);
  const [sectors, setSectors] = useState<SectorDto[]>([]);
  const [technologies, setTechnologies] = useState<TechnologyDto[]>([]);
  const [topics, setTopics] = useState<TopicSummaryDto[]>([]);
  const [notifications, setNotifications] = useState<NotificationReminderDto[]>([]);
  const [timerState, setTimerState] = useState<ActiveTimerStateDto | null>(null);
  const [timerSyncedAtMs, setTimerSyncedAtMs] = useState<number>(Date.now());
  const [nowTickMs, setNowTickMs] = useState<number>(Date.now());
  const [inspectedTopicId, setInspectedTopicId] = useState<number | null>(null);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isTimerDrawerOpen, setIsTimerDrawerOpen] = useState(false);
  const [timerDrawerTopicId, setTimerDrawerTopicId] = useState<number | null>(null);
  const [dataVersion, setDataVersion] = useState(0);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const openTimerDrawer = useCallback((preselectTopicId?: number) => {
    if (preselectTopicId) {
      setTimerDrawerTopicId(preselectTopicId);
    }
    setIsTimerDrawerOpen(true);
  }, []);

  const closeTimerDrawer = useCallback(() => {
    setIsTimerDrawerOpen(false);
  }, []);

  const notify = useCallback((text: string, type: 'success' | 'error' = 'success') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, text, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const applyDomTheme = useCallback((s: UserSettingsDto) => {
    const root = document.documentElement;
    const mode = s.themeMode || 'light';
    root.setAttribute('data-theme', mode);
    root.setAttribute('data-reduced-motion', String(Boolean(s.reducedMotion)));
    root.setAttribute('data-compact', String(Boolean(s.compactMode)));

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', mode === 'light' ? '#f3f6fb' : '#04060f');
    }

    if (s.accentColor) {
      const hex = s.accentColor.toLowerCase();
      // Map pastel dark-theme accents to crisp WCAG-legible jewel tones in Daylight mode
      const lightAccentMap: Record<string, [string, string]> = {
        '#5df0a8': ['#0f766e', '#0d9488'],
        '#38bdf8': ['#0284c7', '#0369a1'],
        '#a78bfa': ['#7c3aed', '#6d28d9'],
        '#fbbf24': ['#d97706', '#b45309'],
        '#fb7185': ['#e11d48', '#be123c'],
      };

      if (mode === 'light' && lightAccentMap[hex]) {
        const [primary, secondary] = lightAccentMap[hex];
        root.style.setProperty('--accent', primary);
        root.style.setProperty('--accent-2', secondary);
        root.style.setProperty('--accent-strong', secondary);
        root.style.setProperty('--accent-soft', `${primary}1a`);
        root.style.setProperty('--accent-border', `${primary}45`);
      } else {
        root.style.setProperty('--accent', s.accentColor);
        root.style.setProperty('--accent-2', s.accentColor);
        root.style.setProperty('--accent-strong', s.accentColor);
        root.style.setProperty('--accent-soft', `${s.accentColor}22`);
        root.style.setProperty('--accent-border', `${s.accentColor}5c`);
      }
    }
  }, []);

  const applySettingsLocally = useCallback(
    (next: UserSettingsDto) => {
      setSettings(next);
      applyDomTheme(next);
    },
    [applyDomTheme]
  );

  const refreshTimer = useCallback(async () => {
    if (!getAuthToken()) return;
    try {
      const state = await api.getTimerState();
      setTimerState(state);
      setTimerSyncedAtMs(Date.now());
      setNowTickMs(Date.now());
    } catch {
      // ignore transient network errors
    }
  }, []);

  const refreshCoreData = useCallback(async () => {
    if (!getAuthToken()) return;
    try {
      const [s, sec, tech, top, notifs, tmr] = await Promise.all([
        api.getSettings(),
        api.getSectors(),
        api.getTechnologies(),
        api.getTopics(),
        api.getNotifications(),
        api.getTimerState(),
      ]);
      let effectiveSettings = s;
      // One-time upgrade so existing workspaces move to the new Daylight default automatically
      try {
        const migratedKey = 'carbon_daylight_default_v2';
        if (!localStorage.getItem(migratedKey)) {
          localStorage.setItem(migratedKey, '1');
          if (s.themeMode === 'dark') {
            effectiveSettings = { ...s, themeMode: 'light' };
            void api
              .updateSettings({
                ...effectiveSettings,
                revisionIntervalsDays: s.revisionIntervalsDays,
              })
              .catch(() => {});
          }
        }
      } catch {
        // ignore storage errors
      }

      setSettings(effectiveSettings);
      applyDomTheme(effectiveSettings);
      setSectors(sec);
      setTechnologies(tech);
      setTopics(top);
      setNotifications(notifs);
      setTimerState(tmr);
      setTimerSyncedAtMs(Date.now());
      setNowTickMs(Date.now());
      setDataVersion((v) => v + 1);
    } catch (err) {
      console.error('Failed to load Carbon OS core state:', err);
    }
  }, [applyDomTheme]);

  const logout = useCallback(() => {
    setAuthToken(null);
    setUser(null);
    setSectors([]);
    setTechnologies([]);
    setTopics([]);
    setNotifications([]);
    setTimerState(null);
    setInspectedTopicId(null);
    setIsTimerDrawerOpen(false);
    setIsSearchOpen(false);
  }, []);

  const loginWithResponse = useCallback(
    async (res: AuthResponseDto) => {
      setAuthToken(res.token);
      setUser(res.user);
      await refreshCoreData();
    },
    [refreshCoreData]
  );

  // Initial session hydration from stored JWT
  useEffect(() => {
    let active = true;
    const initAuth = async () => {
      const token = getAuthToken();
      if (!token) {
        if (active) setAuthLoading(false);
        return;
      }
      try {
        const me = await api.getMe();
        if (!active) return;
        setUser(me);
        await refreshCoreData();
      } catch {
        if (active) {
          setAuthToken(null);
          setUser(null);
        }
      } finally {
        if (active) setAuthLoading(false);
      }
    };
    initAuth();

    const onUnauthorized = () => {
      logout();
    };
    window.addEventListener('carbon-unauthorized', onUnauthorized);
    return () => {
      active = false;
      window.removeEventListener('carbon-unauthorized', onUnauthorized);
    };
  }, [refreshCoreData, logout]);

  // 1-second timestamp-derived ticker
  useEffect(() => {
    if (!timerState || (timerState.status !== 'Running' && timerState.status !== 'BreakRunning')) {
      return;
    }
    const id = window.setInterval(() => {
      setNowTickMs(Date.now());
    }, 500);
    const onVis = () => setNowTickMs(Date.now());
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [timerState]);

  // Global keyboard shortcut: Ctrl+K / Cmd+K for Global Search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (user) setIsSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [user]);

  const liveTimerSeconds = useMemo(() => {
    if (!timerState) {
      return { studySeconds: 0, breakSeconds: 0, remainingSeconds: 0 };
    }
    const deltaSec = Math.max(0, Math.floor((nowTickMs - timerSyncedAtMs) / 1000));
    let studySeconds =
      timerState.elapsedStudySeconds + (timerState.status === 'Running' ? deltaSec : 0);
    let breakSeconds =
      timerState.elapsedBreakSeconds + (timerState.status === 'BreakRunning' ? deltaSec : 0);

    if (timerState.mode !== 'Stopwatch') {
      if (!timerState.isOnBreak) {
        studySeconds = Math.min(studySeconds, timerState.targetDurationSeconds);
      } else {
        breakSeconds = Math.min(breakSeconds, timerState.targetDurationSeconds);
      }
    }

    const phaseElapsed = timerState.isOnBreak ? breakSeconds : studySeconds;
    const remainingSeconds =
      timerState.mode === 'Stopwatch'
        ? 0
        : Math.max(0, timerState.targetDurationSeconds - phaseElapsed);

    return { studySeconds, breakSeconds, remainingSeconds };
  }, [timerState, nowTickMs, timerSyncedAtMs]);

  const pauseTimerInstant = useCallback(async () => {
    if (!timerState || (timerState.status !== 'Running' && timerState.status !== 'BreakRunning')) {
      return;
    }
    const previous = timerState;
    const now = Date.now();
    setTimerState({
      ...timerState,
      status: timerState.isOnBreak ? 'BreakPaused' : 'Paused',
      elapsedStudySeconds: liveTimerSeconds.studySeconds,
      elapsedBreakSeconds: liveTimerSeconds.breakSeconds,
      remainingSeconds: liveTimerSeconds.remainingSeconds,
    });
    setTimerSyncedAtMs(now);
    setNowTickMs(now);

    try {
      const serverState = await api.pauseTimer();
      setTimerState(serverState);
      const synced = Date.now();
      setTimerSyncedAtMs(synced);
      setNowTickMs(synced);
    } catch (err: any) {
      setTimerState(previous);
      notify(err?.message || 'Failed to pause timer', 'error');
    }
  }, [timerState, liveTimerSeconds, notify]);

  const resumeTimerInstant = useCallback(async () => {
    if (!timerState || (timerState.status !== 'Paused' && timerState.status !== 'BreakPaused')) {
      return;
    }
    const previous = timerState;
    const now = Date.now();
    setTimerState({
      ...timerState,
      status: timerState.isOnBreak ? 'BreakRunning' : 'Running',
    });
    setTimerSyncedAtMs(now);
    setNowTickMs(now);

    try {
      const serverState = await api.resumeTimer();
      setTimerState(serverState);
      const synced = Date.now();
      setTimerSyncedAtMs(synced);
      setNowTickMs(synced);
    } catch (err: any) {
      setTimerState(previous);
      notify(err?.message || 'Failed to resume timer', 'error');
    }
  }, [timerState, notify]);

  // Live countdown/stopwatch in browser tab title across all tabs
  useEffect(() => {
    const defaultTitle = 'CARBON OS — Personal Learning Operating System';
    if (!timerState || timerState.status === 'Idle') {
      document.title = defaultTitle;
      return;
    }
    const clock =
      timerState.mode === 'Stopwatch'
        ? formatClock(liveTimerSeconds.studySeconds)
        : formatClock(liveTimerSeconds.remainingSeconds);
    const phase = timerState.isOnBreak ? 'Break' : timerState.mode;
    const pausedTag =
      timerState.status === 'Paused' || timerState.status === 'BreakPaused' ? ' (Paused)' : '';
    document.title = `${clock} • ${phase}${pausedTag} — CARBON OS`;

    return () => {
      document.title = defaultTitle;
    };
  }, [timerState, liveTimerSeconds]);

  return (
    <AppContext.Provider
      value={{
        user,
        authLoading,
        settings,
        sectors,
        technologies,
        topics,
        notifications,
        timerState,
        liveTimerSeconds,
        inspectedTopicId,
        isSearchOpen,
        isTimerDrawerOpen,
        timerDrawerTopicId,
        dataVersion,
        setInspectedTopicId,
        setIsSearchOpen,
        openTimerDrawer,
        closeTimerDrawer,
        loginWithResponse,
        logout,
        refreshCoreData,
        refreshTimer,
        pauseTimerInstant,
        resumeTimerInstant,
        applySettingsLocally,
        notify,
      }}
    >
      {children}
      <div className="toast-stack" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast-item ${t.type === 'error' ? 'error' : ''}`}>
            {t.text}
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
