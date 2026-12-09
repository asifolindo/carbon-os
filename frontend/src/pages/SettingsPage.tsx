import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  GitBranch,
  Palette,
  RotateCcw,
  Save,
  ShieldAlert,
  Sliders,
  Trash2,
  Upload,
} from 'lucide-react';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';

const ACCENT_PRESETS = [
  { name: 'Carbon Mint', hex: '#5df0a8' },
  { name: 'Stellar Cyan', hex: '#38bdf8' },
  { name: 'Neural Violet', hex: '#a78bfa' },
  { name: 'Solar Amber', hex: '#fbbf24' },
  { name: 'Coral Rose', hex: '#fb7185' },
];

export const SettingsPage: React.FC = () => {
  const { settings, applySettingsLocally, refreshCoreData, notify } = useApp();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [themeMode, setThemeMode] = useState<'dark' | 'light'>('dark');
  const [accentColor, setAccentColor] = useState('#5df0a8');
  const [reducedMotion, setReducedMotion] = useState(false);
  const [compactMode, setCompactMode] = useState(false);

  const [dailyTarget, setDailyTarget] = useState(120);
  const [weeklyTarget, setWeeklyTarget] = useState(720);
  const [defaultCountdown, setDefaultCountdown] = useState(45);
  const [pomoWork, setPomoWork] = useState(25);
  const [shortBreak, setShortBreak] = useState(5);
  const [longBreak, setLongBreak] = useState(15);
  const [pomoCycles, setPomoCycles] = useState(4);
  const [intervalsCsv, setIntervalsCsv] = useState('1, 3, 7, 14, 30');
  const [weekStartDay, setWeekStartDay] = useState('Monday');

  const [dateTimeFormat, setDateTimeFormat] = useState('24h');
  const [enableReminders, setEnableReminders] = useState(true);
  const [enableAutosave, setEnableAutosave] = useState(true);
  const [enableBrowserNotifs, setEnableBrowserNotifs] = useState(false);

  const [gitHubTokenInput, setGitHubTokenInput] = useState('');
  const [resetConfirmText, setResetConfirmText] = useState('');

  useEffect(() => {
    if (settings) {
      setThemeMode(settings.themeMode);
      setAccentColor(settings.accentColor);
      setReducedMotion(settings.reducedMotion);
      setCompactMode(settings.compactMode);
      setDailyTarget(settings.dailyStudyTargetMinutes);
      setWeeklyTarget(settings.weeklyStudyTargetMinutes);
      setDefaultCountdown(settings.defaultCountdownMinutes);
      setPomoWork(settings.pomodoroWorkMinutes);
      setShortBreak(settings.shortBreakMinutes);
      setLongBreak(settings.longBreakMinutes);
      setPomoCycles(settings.pomodoroCyclesBeforeLongBreak);
      setIntervalsCsv(settings.revisionIntervalsDays.join(', '));
      setWeekStartDay(settings.weekStartDay);
      setDateTimeFormat(settings.dateTimeFormat);
      setEnableReminders(settings.enableReminders);
      setEnableAutosave(settings.enableAutosave);
      setEnableBrowserNotifs(settings.enableBrowserNotifications);
    }
  }, [settings]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedIntervals = intervalsCsv
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => !Number.isNaN(n) && n >= 1 && n <= 365);

    try {
      const updated = await api.updateSettings({
        themeMode,
        accentColor,
        reducedMotion,
        compactMode,
        dailyStudyTargetMinutes: Number(dailyTarget),
        weeklyStudyTargetMinutes: Number(weeklyTarget),
        defaultCountdownMinutes: Number(defaultCountdown),
        pomodoroWorkMinutes: Number(pomoWork),
        shortBreakMinutes: Number(shortBreak),
        longBreakMinutes: Number(longBreak),
        pomodoroCyclesBeforeLongBreak: Number(pomoCycles),
        revisionIntervalsDays: parsedIntervals.length > 0 ? parsedIntervals : [1, 3, 7, 14, 30],
        weekStartDay,
        dateTimeFormat,
        enableReminders,
        enableAutosave,
        enableBrowserNotifications: enableBrowserNotifs,
        dashboardWidgetsJson: settings?.dashboardWidgetsJson || '{}',
        gitHubPersonalAccessToken: gitHubTokenInput.trim() || null,
      });
      setGitHubTokenInput('');
      applySettingsLocally(updated);
      notify('Saved system preferences and theme configuration.');
      await refreshCoreData();
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const handleQuickThemeSwitch = async (nextTheme: 'dark' | 'light', nextAccent = accentColor) => {
    setThemeMode(nextTheme);
    setAccentColor(nextAccent);
    if (settings) {
      const optimistic = { ...settings, themeMode: nextTheme, accentColor: nextAccent };
      applySettingsLocally(optimistic);
      try {
        const saved = await api.updateSettings({
          ...optimistic,
          revisionIntervalsDays: settings.revisionIntervalsDays,
        });
        applySettingsLocally(saved);
      } catch {
        // ignore
      }
    }
  };

  const handleExportBackup = async () => {
    try {
      const bundle = await api.exportBackup();
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `carbon-os-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      notify('Exported complete JSON database backup.');
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!window.confirm('Restore database from this backup file? Current records will be replaced by the backup snapshot.')) {
      e.target.value = '';
      return;
    }
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      const res = await api.importBackup(json);
      notify(res.message);
      await refreshCoreData();
    } catch (err: any) {
      notify(err.message || 'Invalid backup JSON file', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleClearDemo = async () => {
    if (!window.confirm('Clear all starter demonstration sessions, journal entries, practice attempts, and demo projects?')) {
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

  const handleFactoryReset = async () => {
    if (resetConfirmText !== 'RESET') {
      notify('Type RESET in uppercase to confirm factory reset.', 'error');
      return;
    }
    try {
      const res = await api.resetData();
      setResetConfirmText('');
      notify(res.message);
      await refreshCoreData();
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">Settings & Data Management</h1>
          <p className="page-subtitle">
            Customize appearance, deep-work targets, spaced repetition intervals, keyboard workflows, and portable SQL
            Server JSON backups.
          </p>
        </div>
      </div>

      <form className="stack-lg" onSubmit={handleSaveSettings}>
        {/* 1. APPEARANCE */}
        <div className="glass-card stack-md">
          <h2 className="section-title" style={{ margin: 0 }}>
            <Palette size={17} /> Appearance & Interface
          </h2>

          <div className="grid-2">
            <div className="form-group">
              <label className="form-label">Color Theme</label>
              <div className="tabs-bar">
                <button
                  type="button"
                  className={`tab-btn ${themeMode === 'dark' ? 'active' : ''}`}
                  onClick={() => handleQuickThemeSwitch('dark')}
                >
                  Deep-Space Dark
                </button>
                <button
                  type="button"
                  className={`tab-btn ${themeMode === 'light' ? 'active' : ''}`}
                  onClick={() => handleQuickThemeSwitch('light')}
                >
                  Daylight Slate Light
                </button>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Primary Accent Color</label>
              <div className="flex-row flex-wrap">
                {ACCENT_PRESETS.map((p) => (
                  <button
                    key={p.hex}
                    type="button"
                    className="btn btn-sm"
                    style={{
                      borderColor: accentColor === p.hex ? p.hex : 'var(--border-glass)',
                      background: accentColor === p.hex ? `${p.hex}22` : undefined,
                    }}
                    onClick={() => handleQuickThemeSwitch(themeMode, p.hex)}
                  >
                    <span
                      style={{
                        width: 11,
                        height: 11,
                        borderRadius: '50%',
                        background: p.hex,
                        display: 'inline-block',
                      }}
                    />
                    {p.name}
                  </button>
                ))}
                <input
                  type="color"
                  value={accentColor}
                  onChange={(e) => handleQuickThemeSwitch(themeMode, e.target.value)}
                  aria-label="Custom accent color picker"
                  style={{ width: 34, height: 32, border: 'none', background: 'transparent', cursor: 'pointer' }}
                />
              </div>
            </div>
          </div>

          <div className="grid-2">
            <label className="glass-card flex-between" style={{ padding: '11px 15px', cursor: 'pointer' }}>
              <span>Respect Reduced Motion (disable non-essential transitions)</span>
              <input
                type="checkbox"
                checked={reducedMotion}
                onChange={(e) => setReducedMotion(e.target.checked)}
              />
            </label>
            <label className="glass-card flex-between" style={{ padding: '11px 15px', cursor: 'pointer' }}>
              <span>Compact Workspace Density</span>
              <input type="checkbox" checked={compactMode} onChange={(e) => setCompactMode(e.target.checked)} />
            </label>
          </div>
        </div>

        {/* 2. LEARNING & TIMER PREFERENCES */}
        <div className="glass-card stack-md">
          <h2 className="section-title" style={{ margin: 0 }}>
            <Sliders size={17} /> Learning Targets, Timer & Spaced Repetition
          </h2>

          <div className="grid-4">
            <div className="form-group">
              <label className="form-label">Daily Study Target (min)</label>
              <input
                type="number"
                className="input"
                min={5}
                max={960}
                value={dailyTarget}
                onChange={(e) => setDailyTarget(Number(e.target.value))}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Weekly Study Target (min)</label>
              <input
                type="number"
                className="input"
                min={15}
                max={5000}
                value={weeklyTarget}
                onChange={(e) => setWeeklyTarget(Number(e.target.value))}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Default Countdown (min)</label>
              <input
                type="number"
                className="input"
                min={5}
                max={360}
                value={defaultCountdown}
                onChange={(e) => setDefaultCountdown(Number(e.target.value))}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Week Start Day</label>
              <select className="select" value={weekStartDay} onChange={(e) => setWeekStartDay(e.target.value)}>
                <option value="Monday">Monday</option>
                <option value="Sunday">Sunday</option>
                <option value="Saturday">Saturday</option>
              </select>
            </div>
          </div>

          <div className="grid-4">
            <div className="form-group">
              <label className="form-label">Pomodoro Focus (min)</label>
              <input
                type="number"
                className="input"
                min={5}
                max={180}
                value={pomoWork}
                onChange={(e) => setPomoWork(Number(e.target.value))}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Short Break (min)</label>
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
              <label className="form-label">Long Break (min)</label>
              <input
                type="number"
                className="input"
                min={1}
                max={120}
                value={longBreak}
                onChange={(e) => setLongBreak(Number(e.target.value))}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Cycles Before Long Break</label>
              <input
                type="number"
                className="input"
                min={1}
                max={12}
                value={pomoCycles}
                onChange={(e) => setPomoCycles(Number(e.target.value))}
              />
            </div>
          </div>

          <div className="grid-2">
            <div className="form-group">
              <label className="form-label">Spaced Repetition Interval Ladder (days, comma-separated)</label>
              <input
                className="input"
                placeholder="1, 3, 7, 14, 30"
                value={intervalsCsv}
                onChange={(e) => setIntervalsCsv(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Time Display Format</label>
              <select className="select" value={dateTimeFormat} onChange={(e) => setDateTimeFormat(e.target.value)}>
                <option value="24h">24-hour clock</option>
                <option value="12h">12-hour AM/PM</option>
              </select>
            </div>
          </div>

          <div className="grid-3">
            <label className="glass-card flex-between" style={{ padding: '11px 15px', cursor: 'pointer' }}>
              <span>In-App Revision & Task Reminders</span>
              <input
                type="checkbox"
                checked={enableReminders}
                onChange={(e) => setEnableReminders(e.target.checked)}
              />
            </label>
            <label className="glass-card flex-between" style={{ padding: '11px 15px', cursor: 'pointer' }}>
              <span>Knowledge Journal Autosave</span>
              <input
                type="checkbox"
                checked={enableAutosave}
                onChange={(e) => setEnableAutosave(e.target.checked)}
              />
            </label>
            <label className="glass-card flex-between" style={{ padding: '11px 15px', cursor: 'pointer' }}>
              <span>Keyboard Shortcut: Ctrl + K Omnibox</span>
              <span className="badge">Active</span>
            </label>
          </div>

          <div className="flex-row" style={{ justifyContent: 'flex-end' }}>
            <button type="submit" className="btn btn-primary">
              <Save size={15} /> Save All Preferences
            </button>
          </div>
        </div>

        {/* 2B. GITHUB INTEGRATION (PRIVATE REPO PERSONAL ACCESS TOKEN) */}
        <div className="glass-card stack-md">
          <div className="flex-between flex-wrap">
            <h2 className="section-title" style={{ margin: 0 }}>
              <GitBranch size={17} /> GitHub Integration (Projects Sync)
            </h2>
            <span className={`badge ${settings?.hasGitHubToken ? 'status-Mastered' : ''}`}>
              {settings?.hasGitHubToken ? 'Personal Access Token Active' : 'Public Repositories Mode'}
            </span>
          </div>

          <p style={{ margin: 0, fontSize: 13.2, color: 'var(--muted)' }}>
            Public GitHub repositories sync in <strong>Projects</strong> with zero configuration. To sync{' '}
            <strong>private repositories</strong> or raise GitHub API rate limits, save a read-only GitHub Personal
            Access Token (`repo` / `Metadata & Issues: Read` scope). Tokens stay local and are stripped from JSON
            backups.
          </p>

          <div className="flex-row flex-wrap" style={{ gap: 10 }}>
            <input
              type="password"
              className="input"
              style={{ maxWidth: 420 }}
              placeholder={
                settings?.hasGitHubToken
                  ? 'Token saved • Enter a new token to replace...'
                  : 'github_pat_... or ghp_...'
              }
              value={gitHubTokenInput}
              onChange={(e) => setGitHubTokenInput(e.target.value)}
            />
            <button type="submit" className="btn btn-primary btn-sm" disabled={!gitHubTokenInput.trim()}>
              <Save size={14} /> Save GitHub Token
            </button>
            {settings?.hasGitHubToken && (
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={async () => {
                  if (!settings) return;
                  try {
                    const updated = await api.updateSettings({
                      ...settings,
                      clearGitHubToken: true,
                    });
                    applySettingsLocally(updated);
                    notify('Removed stored GitHub Personal Access Token.');
                  } catch (err: any) {
                    notify(err.message, 'error');
                  }
                }}
              >
                <Trash2 size={14} /> Remove Token
              </button>
            )}
          </div>
        </div>
      </form>

      {/* 3. DATA MANAGEMENT, PORTABLE BACKUP & SAFE DELETION */}
      <div className="glass-card stack-md">
        <h2 className="section-title" style={{ margin: 0 }}>
          <ShieldAlert size={17} /> Data Management, Backup & Restore
        </h2>

        <div className="grid-2">
          <div className="glass-card stack-sm" style={{ padding: 16 }}>
            <strong>Export Full JSON Backup</strong>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>
              Download a complete portable JSON snapshot of all SQL Server tables: sectors, topics, neural
              relationships, sessions, journal versions, practice logs, revisions, projects, library items, and goals.
            </p>
            <div>
              <button type="button" className="btn btn-primary btn-sm" onClick={handleExportBackup}>
                <Download size={14} /> Export Backup (.json)
              </button>
            </div>
          </div>

          <div className="glass-card stack-sm" style={{ padding: 16 }}>
            <strong>Restore / Import Backup</strong>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>
              Restore your workspace from a previously exported Carbon OS `.json` backup file with relational foreign
              key remapping.
            </p>
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                style={{ display: 'none' }}
                onChange={handleImportFile}
              />
              <button type="button" className="btn btn-sm" onClick={() => fileInputRef.current?.click()}>
                <Upload size={14} /> Select Backup File to Restore
              </button>
            </div>
          </div>
        </div>

        <div className="grid-2">
          <div className="glass-card stack-sm" style={{ padding: 16 }}>
            <strong>Remove Demonstration Activity Records</strong>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>
              Deletes only starter demonstration records (`IsDemo = true`) while preserving your personal entries and
              keeping the 8-sector .NET Full-Stack curriculum intact.
            </p>
            <div>
              <button type="button" className="btn btn-sm" onClick={handleClearDemo}>
                <Trash2 size={14} /> Clear Demo Activity
              </button>
            </div>
          </div>

          <div
            className="glass-card stack-sm"
            style={{ padding: 16, borderColor: 'rgba(251, 113, 133, 0.35)' }}
          >
            <strong style={{ color: 'var(--danger)' }}>Protected Factory Reset</strong>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>
              Wipes current database tables and re-seeds the initial .NET Full-Stack curriculum. Type{' '}
              <code>RESET</code> below to unlock.
            </p>
            <div className="flex-row">
              <input
                className="input"
                style={{ maxWidth: 150 }}
                placeholder='Type "RESET"'
                value={resetConfirmText}
                onChange={(e) => setResetConfirmText(e.target.value)}
              />
              <button
                type="button"
                className="btn btn-danger btn-sm"
                disabled={resetConfirmText !== 'RESET'}
                onClick={handleFactoryReset}
              >
                <RotateCcw size={14} /> Factory Reset
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
