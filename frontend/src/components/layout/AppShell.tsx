import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Download,
  Home,
  Layers,
  LayoutGrid,
  LogOut,
  Menu,
  Moon,
  Pause,
  Play,
  RotateCcw,
  Search,
  Settings,
  Sun,
  Timer,
  X,
} from 'lucide-react';
import { api } from '../../api/client';
import { useApp } from '../../context/AppContext';
import { useAscendMotion } from '../../hooks/useAscendMotion';
import type { GlobalSearchHitDto } from '../../types/api';
import { formatClock } from '../../utils/formatters';
import { FocusTimerDrawer } from '../FocusTimerDrawer';
import { FloatingTimerWidget } from '../FloatingTimerWidget';
import { PomodoroPhasePromptModal } from '../PomodoroPhasePromptModal';
import { NeuralCoreCanvas } from '../three/NeuralCoreCanvas';
import { TopicDetailDrawer } from '../TopicDetailDrawer';
import { Modal } from '../ui/Primitives';

const PRIMARY_NAV = [
  { to: '/', label: 'Home', ariaLabel: 'Home Overview', end: true },
  { to: '/timer', label: 'Timer', ariaLabel: 'Study Timer & Session Log' },
  { to: '/roadmap', label: 'Roadmap', ariaLabel: 'Learning Roadmap & Future Queue' },
  { to: '/topics', label: 'Topics', ariaLabel: 'Topics & Hive Mind' },
  { to: '/analytics', label: 'Analytics', ariaLabel: 'Daily & Monthly Analytics' },
  { to: '/notebook', label: 'Notebook', ariaLabel: 'Knowledge Notebook & Vault' },
  { to: '/review', label: 'Review', ariaLabel: 'Spaced Review & Practice' },
  { to: '/projects', label: 'Projects', ariaLabel: 'Projects & GitHub Sync' },
];

export const AppShell: React.FC = () => {
  const {
    user,
    settings,
    notifications,
    timerState,
    liveTimerSeconds,
    isSearchOpen,
    setIsSearchOpen,
    openTimerDrawer,
    setInspectedTopicId,
    logout,
    pauseTimerInstant,
    resumeTimerInstant,
    applySettingsLocally,
  } = useApp();

  useAscendMotion(Boolean(settings?.reducedMotion));

  const navigate = useNavigate();
  const location = useLocation();
  const isOverview = location.pathname === '/';

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchHits, setSearchHits] = useState<GlobalSearchHitDto[]>([]);
  const [installPromptEvent, setInstallPromptEvent] = useState<any>(null);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPromptEvent(e);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstallPwa = async () => {
    if (!installPromptEvent) return;
    installPromptEvent.prompt();
    await installPromptEvent.userChoice;
    setInstallPromptEvent(null);
  };

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!isSearchOpen || !searchQuery.trim()) {
      setSearchHits([]);
      return;
    }
    const handle = window.setTimeout(async () => {
      try {
        const res = await api.globalSearch(searchQuery.trim());
        setSearchHits(res);
      } catch {
        setSearchHits([]);
      }
    }, 140);
    return () => window.clearTimeout(handle);
  }, [searchQuery, isSearchOpen]);

  const dueRevisionsCount = notifications.filter((n) => n.category === 'Revision').length;
  const isTimerActive = timerState && timerState.status !== 'Idle';
  const timerDisplay =
    timerState?.mode === 'Stopwatch'
      ? formatClock(liveTimerSeconds.studySeconds)
      : formatClock(liveTimerSeconds.remainingSeconds);

  const toggleQuickTimerPause = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!timerState) return;
    if (timerState.status === 'Running' || timerState.status === 'BreakRunning') {
      void pauseTimerInstant();
    } else if (timerState.status === 'Paused' || timerState.status === 'BreakPaused') {
      void resumeTimerInstant();
    }
  };

  const isLightTheme = (settings?.themeMode || 'light') === 'light';
  const handleToggleDayNight = () => {
    const nextTheme = isLightTheme ? 'dark' : 'light';
    if (!settings) {
      document.documentElement.setAttribute('data-theme', nextTheme);
      return;
    }
    const optimistic = { ...settings, themeMode: nextTheme as 'light' | 'dark' };
    applySettingsLocally(optimistic);
    void api
      .updateSettings({
        ...optimistic,
        revisionIntervalsDays: settings.revisionIntervalsDays,
      })
      .catch(() => {});
  };

  return (
    <>
      {/* Fixed 3D WebGL Scroll-Choreographed Carbon Neural Core */}
      <NeuralCoreCanvas />

      <div className="app-stage">
        <header className="nav-host">
          <nav className="ascend-nav" aria-label="Primary Navigation">
            <NavLink to="/" className="brand-link">
              <span className="brand-prism" aria-hidden="true">
                ▲
              </span>
              <span>CARBON OS</span>
            </NavLink>

            <div className="nav-dock">
              {PRIMARY_NAV.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  aria-label={item.ariaLabel}
                  className={({ isActive }) => `dock-link ${isActive ? 'active' : ''}`}
                >
                  <span>{item.label}</span>
                  {item.to === '/review' && dueRevisionsCount > 0 && (
                    <span className="dock-dot" title={`${dueRevisionsCount} review(s) due`} />
                  )}
                </NavLink>
              ))}
            </div>

            <div className="nav-capsule">
              {isTimerActive ? (
                <div
                  className="cmd-pill"
                  style={{
                    borderColor: 'rgba(93, 240, 168, 0.36)',
                    background: 'rgba(93, 240, 168, 0.11)',
                    color: 'var(--accent)',
                    fontFamily: 'var(--font-mono)',
                  }}
                  onClick={() => openTimerDrawer()}
                  role="button"
                  tabIndex={0}
                  aria-label="Open active focus timer"
                >
                  <span className="live-dot" />
                  <strong>{timerDisplay}</strong>
                  <button
                    type="button"
                    className="btn-ghost"
                    style={{
                      border: 'none',
                      padding: '2px 4px',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      color: 'inherit',
                    }}
                    onClick={toggleQuickTimerPause}
                    aria-label="Pause or resume active timer"
                  >
                    {timerState?.status === 'Running' || timerState?.status === 'BreakRunning' ? (
                      <Pause size={12} />
                    ) : (
                      <Play size={12} />
                    )}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="cmd-pill"
                  onClick={() => openTimerDrawer()}
                  aria-label="Open focus timer"
                >
                  <Timer size={14} style={{ color: 'var(--accent)' }} />
                  <span>Focus</span>
                </button>
              )}

              <button
                type="button"
                className="cmd-pill"
                onClick={() => setIsSearchOpen(true)}
                aria-label="Open global search"
              >
                <Search size={14} />
                <span>Search</span>
                <span className="kbd-hint">Ctrl K</span>
              </button>

              <div style={{ position: 'relative' }}>
                <button
                  type="button"
                  className={`icon-pill ${notifOpen ? 'active' : ''}`}
                  onClick={() => setNotifOpen((o) => !o)}
                  aria-label="Toggle reminders and notifications"
                >
                  <Bell size={15} />
                  {notifications.length > 0 && <span className="notif-pip" />}
                </button>

                {notifOpen && (
                  <div className="glass-card notif-popover">
                    <div className="flex-between" style={{ marginBottom: 12 }}>
                      <span className="stat-label" style={{ color: 'var(--ink)' }}>
                        Active Signals ({notifications.length})
                      </span>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ padding: 4 }}
                        onClick={() => setNotifOpen(false)}
                      >
                        <X size={14} />
                      </button>
                    </div>
                    {notifications.length === 0 ? (
                      <div style={{ fontSize: 13, color: 'var(--muted)' }}>All queues clear.</div>
                    ) : (
                      <div className="stack-sm">
                        {notifications.map((n) => (
                          <div
                            key={n.id}
                            style={{
                              padding: '10px 12px',
                              borderRadius: 12,
                              border: '1px solid var(--line)',
                              background: 'rgba(255,255,255,0.025)',
                              cursor: 'pointer',
                            }}
                            onClick={() => {
                              setNotifOpen(false);
                              navigate(n.route);
                            }}
                          >
                            <div className="flex-between">
                              <span style={{ fontWeight: 600, fontSize: 12.8 }}>{n.title}</span>
                              <span className="badge">{n.category}</span>
                            </div>
                            <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>{n.detail}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {installPromptEvent && (
                <button
                  type="button"
                  className="cmd-pill desktop-only-pill"
                  onClick={handleInstallPwa}
                  aria-label="Install Carbon OS App"
                  title="Install Carbon OS as a standalone desktop/mobile app"
                  style={{ borderColor: 'rgba(93, 240, 168, 0.35)', color: 'var(--accent)' }}
                >
                  <Download size={14} />
                  <span>Install</span>
                </button>
              )}

              <button
                type="button"
                className="icon-pill"
                onClick={handleToggleDayNight}
                aria-label={isLightTheme ? 'Switch to Dark Mode' : 'Switch to Daylight Mode'}
                title={isLightTheme ? 'Switch to Dark Mode' : 'Switch to Daylight Mode'}
              >
                {isLightTheme ? <Moon size={15} /> : <Sun size={15} />}
              </button>

              <NavLink
                to="/settings"
                aria-label="Settings & Backup"
                className={({ isActive }) => `icon-pill desktop-only-pill ${isActive ? 'active' : ''}`}
                title="Settings & Backup"
              >
                <Settings size={15} />
              </NavLink>

              <button
                type="button"
                className="icon-pill desktop-only-pill"
                onClick={logout}
                aria-label="Sign out"
                title={user ? `Signed in as ${user.displayName} — Click to sign out` : 'Sign out'}
              >
                <LogOut size={15} />
              </button>

              <button
                type="button"
                className="icon-pill mobile-menu-btn"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
              >
                <Menu size={16} />
              </button>
            </div>
          </nav>
        </header>

        <main className={`page-content ${isOverview ? 'overview-bleed' : ''}`}>
          <Outlet />
        </main>

        {/* Native-Style Floating Mobile Bottom Thumb Dock (<= 820px) */}
        <nav className="mobile-bottom-dock" aria-label="Mobile Quick Navigation">
          <NavLink
            to="/"
            end
            className={({ isActive }) => `mobile-dock-item ${isActive ? 'active' : ''}`}
          >
            <Home size={18} />
            <span>Home</span>
          </NavLink>

          <NavLink
            to="/timer"
            className={({ isActive }) => `mobile-dock-item ${isActive ? 'active' : ''}`}
          >
            <span className="mobile-dock-icon-wrap">
              <Timer size={18} />
              {isTimerActive && <span className="mobile-dock-pip accent" />}
            </span>
            <span>Timer</span>
          </NavLink>

          <NavLink
            to="/topics"
            className={({ isActive }) => `mobile-dock-item ${isActive ? 'active' : ''}`}
          >
            <Layers size={18} />
            <span>Topics</span>
          </NavLink>

          <NavLink
            to="/review"
            className={({ isActive }) => `mobile-dock-item ${isActive ? 'active' : ''}`}
          >
            <span className="mobile-dock-icon-wrap">
              <RotateCcw size={18} />
              {dueRevisionsCount > 0 && <span className="mobile-dock-pip danger" />}
            </span>
            <span>Review</span>
          </NavLink>

          <button
            type="button"
            className={`mobile-dock-item ${
              mobileMenuOpen ||
              ['/roadmap', '/notebook', '/projects', '/analytics', '/settings'].includes(
                location.pathname
              )
                ? 'active'
                : ''
            }`}
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="More sections and account settings"
          >
            <LayoutGrid size={18} />
            <span>More</span>
          </button>
        </nav>
      </div>

      {/* Responsive Mobile / Tablet Navigation Sheet */}
      {mobileMenuOpen && (
        <div className="mobile-nav-sheet" role="dialog" aria-modal="true" aria-label="Navigation Menu">
          <div className="flex-between" style={{ marginBottom: 8 }}>
            <span className="brand-link">
              <span className="brand-prism">▲</span> CARBON OS
            </span>
            <button
              type="button"
              className="icon-pill"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
            >
              <X size={16} />
            </button>
          </div>

          {user && (
            <div
              style={{
                padding: '12px 16px',
                borderRadius: 14,
                border: '1px solid var(--line)',
                background: 'rgba(255, 255, 255, 0.03)',
                marginBottom: 6,
              }}
            >
              <div style={{ fontWeight: 700, fontSize: 14 }}>{user.displayName}</div>
              <div style={{ fontSize: 12, color: 'var(--muted)' }}>{user.email}</div>
            </div>
          )}

          {PRIMARY_NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              aria-label={item.ariaLabel}
              className={({ isActive }) => `dock-link ${isActive ? 'active' : ''}`}
              style={{ fontSize: 15, padding: '12px 16px' }}
            >
              <span>{item.ariaLabel}</span>
              {item.to === '/review' && dueRevisionsCount > 0 && (
                <span className="badge" style={{ marginLeft: 'auto' }}>
                  {dueRevisionsCount} due
                </span>
              )}
            </NavLink>
          ))}

          <button
            type="button"
            className="dock-link"
            style={{
              fontSize: 15,
              padding: '12px 16px',
              background: 'none',
              border: 'none',
              textAlign: 'left',
              cursor: 'pointer',
            }}
            onClick={() => {
              setMobileMenuOpen(false);
              openTimerDrawer();
            }}
          >
            Quick Focus Timer Drawer
          </button>

          {installPromptEvent && (
            <button
              type="button"
              className="dock-link"
              style={{
                fontSize: 15,
                padding: '12px 16px',
                background: 'rgba(93, 240, 168, 0.09)',
                border: '1px solid rgba(93, 240, 168, 0.26)',
                color: 'var(--accent)',
                textAlign: 'left',
                cursor: 'pointer',
              }}
              onClick={() => {
                setMobileMenuOpen(false);
                handleInstallPwa();
              }}
            >
              <Download size={16} />
              <span>Install Carbon OS App</span>
            </button>
          )}

          <NavLink
            to="/settings"
            aria-label="Settings & Backup"
            className={({ isActive }) => `dock-link ${isActive ? 'active' : ''}`}
            style={{ fontSize: 15, padding: '12px 16px' }}
          >
            <Settings size={16} />
            <span>Settings & Backup</span>
          </NavLink>

          <button
            type="button"
            className="dock-link"
            style={{
              fontSize: 15,
              padding: '12px 16px',
              background: 'rgba(255, 107, 136, 0.08)',
              border: '1px solid rgba(255, 107, 136, 0.24)',
              color: 'var(--danger)',
              textAlign: 'left',
              cursor: 'pointer',
              marginTop: 6,
            }}
            onClick={() => {
              setMobileMenuOpen(false);
              logout();
            }}
          >
            <LogOut size={16} />
            <span>Sign Out</span>
          </button>
        </div>
      )}

      {/* Global Search Omnibox Modal */}
      <Modal
        open={isSearchOpen}
        title="Global Knowledge Search"
        onClose={() => {
          setIsSearchOpen(false);
          setSearchQuery('');
        }}
      >
        <div className="stack-md">
          <input
            className="input"
            autoFocus
            placeholder="Search across topics, technologies, journal explanations, projects, resources, snippets, doubts..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery.trim() && searchHits.length === 0 && (
            <div style={{ color: 'var(--muted-2)', fontSize: 13.5 }}>
              No matching records found for "{searchQuery}".
            </div>
          )}
          <div className="stack-sm">
            {searchHits.map((hit) => (
              <button
                key={`${hit.category}-${hit.id}`}
                type="button"
                className="glass-card interactive flex-between"
                style={{ padding: '13px 18px', textAlign: 'left', cursor: 'pointer', width: '100%' }}
                onClick={() => {
                  setIsSearchOpen(false);
                  setSearchQuery('');
                  if (hit.category === 'Topic') {
                    setInspectedTopicId(hit.id);
                  } else {
                    navigate(hit.route);
                  }
                }}
              >
                <div>
                  <div style={{ fontWeight: 700 }}>{hit.title}</div>
                  <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>{hit.subtitle}</div>
                </div>
                <div className="flex-row">
                  <span className="badge">{hit.category}</span>
                  {hit.statusOrTag && <span className="badge">{hit.statusOrTag}</span>}
                </div>
              </button>
            ))}
          </div>
        </div>
      </Modal>

      {/* Global Slide-Over Focus Timer Drawer */}
      <FocusTimerDrawer />

      {/* Persistent Floating Mini-Clock Across Tabs */}
      <FloatingTimerWidget />

      {/* Global Pomodoro / Countdown Phase Completion Confirmation */}
      <PomodoroPhasePromptModal />

      {/* Unified 360 Topic Dossier Drawer */}
      <TopicDetailDrawer />
    </>
  );
};
