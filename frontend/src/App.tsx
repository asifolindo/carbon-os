import React from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { AppProvider, useApp } from './context/AppContext';
import { AnalyticsGoalsPage } from './pages/AnalyticsGoalsPage';
import { AuthPage } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { RoadmapPage } from './pages/RoadmapPage';
import { SettingsPage } from './pages/SettingsPage';
import { StudyTimerPage } from './pages/StudyTimerPage';
import { UnifiedNotebookPage } from './pages/UnifiedNotebookPage';
import { UnifiedReviewPage } from './pages/UnifiedReviewPage';
import { UnifiedTopicsHubPage } from './pages/UnifiedTopicsHubPage';

const LegacyRedirect: React.FC<{ toPath: string; extraParams?: Record<string, string> }> = ({
  toPath,
  extraParams,
}) => {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  if (extraParams) {
    Object.entries(extraParams).forEach(([k, v]) => {
      if (!params.has(k)) params.set(k, v);
    });
  }
  const qs = params.toString();
  return <Navigate to={qs ? `${toPath}?${qs}` : toPath} replace />;
};

const AuthGateRoutes: React.FC = () => {
  const { user, authLoading } = useApp();

  if (authLoading) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'var(--bg)',
          color: 'var(--muted)',
          fontFamily: 'var(--font-sans)',
        }}
      >
        Initializing Carbon OS...
      </div>
    );
  }

  if (!user) {
    return (
      <Routes>
        <Route path="/auth" element={<AuthPage />} />
        <Route path="*" element={<Navigate to="/auth" replace />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route path="/auth" element={<Navigate to="/" replace />} />
      <Route element={<AppShell />}>
        {/* 8 Core Spaces */}
        <Route path="/" element={<DashboardPage />} />
        <Route path="/timer" element={<StudyTimerPage />} />
        <Route path="/roadmap" element={<RoadmapPage />} />
        <Route path="/topics" element={<UnifiedTopicsHubPage />} />
        <Route path="/analytics" element={<AnalyticsGoalsPage />} />
        <Route path="/notebook" element={<UnifiedNotebookPage />} />
        <Route path="/review" element={<UnifiedReviewPage />} />
        <Route path="/projects" element={<ProjectsPage />} />
        <Route path="/settings" element={<SettingsPage />} />

        {/* Seamless redirects from legacy routes */}
        <Route path="/hivemind" element={<LegacyRedirect toPath="/topics" extraParams={{ view: 'hivemind' }} />} />
        <Route path="/journal" element={<LegacyRedirect toPath="/notebook" />} />
        <Route path="/library" element={<LegacyRedirect toPath="/notebook" extraParams={{ tab: 'resources' }} />} />
        <Route path="/revisions" element={<LegacyRedirect toPath="/review" extraParams={{ mode: 'revisions' }} />} />
        <Route path="/practice" element={<LegacyRedirect toPath="/review" extraParams={{ mode: 'practice' }} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
};

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <AppProvider>
        <AuthGateRoutes />
      </AppProvider>
    </BrowserRouter>
  );
};

export default App;
