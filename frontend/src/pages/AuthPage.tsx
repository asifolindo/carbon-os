import React, { useState } from 'react';
import { ArrowRight, Code2, Cpu, Layers, Sparkles } from 'lucide-react';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import { NeuralCoreCanvas } from '../components/three/NeuralCoreCanvas';

const TEMPLATES = [
  {
    id: 'dotnet-fullstack',
    title: '.NET Full-Stack',
    desc: 'C#, ASP.NET Core, EF Core, SQL & React',
    icon: Layers,
  },
  {
    id: 'frontend-react',
    title: 'React & TypeScript',
    desc: 'HTML5, CSS Grid, Async JS, TS & React',
    icon: Code2,
  },
  {
    id: 'dsa-algorithms',
    title: 'DSA & Interviews',
    desc: 'Arrays, Hashing, Trees, Graphs & DP',
    icon: Cpu,
  },
  {
    id: 'blank',
    title: 'Start Blank',
    desc: 'Build your own custom topics from scratch',
    icon: Sparkles,
  },
];

export const AuthPage: React.FC = () => {
  const { loginWithResponse, notify } = useApp();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [template, setTemplate] = useState('dotnet-fullstack');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res =
        mode === 'login'
          ? await api.login({ email, password })
          : await api.register({ email, password, displayName, template });
      await loginWithResponse(res);
      notify(`Welcome to Carbon OS, ${res.user.displayName}!`);
    } catch (err: any) {
      notify(err.message || 'Authentication failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTryDemo = async () => {
    setSubmitting(true);
    try {
      const res = await api.loginDemo();
      await loginWithResponse(res);
      notify('Signed into Interactive Demo Workspace!');
    } catch (err: any) {
      notify(err.message || 'Could not open demo workspace', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <NeuralCoreCanvas variant="auth" />

      <div
        className="app-stage auth-stage-wrap"
        style={{
          minHeight: '100vh',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '32px 20px',
        }}
      >
        <div className="mobile-auth-hourglass-stage" aria-hidden="true" />

        <div
          className="glass-card auth-card"
          style={{
            width: '100%',
            maxWidth: mode === 'register' ? 540 : 440,
            padding: '32px 30px',
            borderRadius: 24,
            border: '1px solid var(--line-strong)',
          }}
        >
          <div style={{ textAlign: 'center', marginBottom: 24 }}>
            <div
              className="brand-link"
              style={{ justifyContent: 'center', fontSize: 16, marginBottom: 10 }}
            >
              <span className="brand-prism">▲</span>
              <span>CARBON OS</span>
            </div>
            <h1 style={{ fontSize: 26, fontWeight: 800, letterSpacing: '-0.025em', margin: 0 }}>
              {mode === 'login' ? 'Sign in to your workspace' : 'Create your learning OS'}
            </h1>
            <p style={{ color: 'var(--muted)', fontSize: 13.5, marginTop: 6 }}>
              Track deep work, map interconnected topics, and retain what you learn.
            </p>
          </div>

          <div className="tabs-bar" style={{ width: '100%', marginBottom: 20 }}>
            <button
              type="button"
              className={`tab-btn ${mode === 'login' ? 'active' : ''}`}
              style={{ flex: 1, justifyContent: 'center' }}
              onClick={() => setMode('login')}
            >
              Sign In
            </button>
            <button
              type="button"
              className={`tab-btn ${mode === 'register' ? 'active' : ''}`}
              style={{ flex: 1, justifyContent: 'center' }}
              onClick={() => setMode('register')}
            >
              Create Account
            </button>
          </div>

          <form className="stack-md" onSubmit={handleSubmit}>
            {mode === 'register' && (
              <div className="form-group">
                <label className="form-label">Your Name</label>
                <input
                  className="input"
                  required
                  placeholder="e.g., Alex Mercer"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                />
              </div>
            )}

            <div className="form-group">
              <label className="form-label">Email Address</label>
              <input
                type="email"
                className="input"
                required
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Password</label>
              <input
                type="password"
                className="input"
                required
                minLength={6}
                placeholder="Minimum 6 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            {mode === 'register' && (
              <div className="form-group">
                <label className="form-label">Choose Starter Curriculum (Zero Fake Activity)</label>
                <div className="grid-2" style={{ gap: 8 }}>
                  {TEMPLATES.map((tpl) => {
                    const Icon = tpl.icon;
                    const active = template === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => setTemplate(tpl.id)}
                        style={{
                          padding: '10px 12px',
                          borderRadius: 12,
                          textAlign: 'left',
                          cursor: 'pointer',
                          background: active ? 'var(--accent-soft)' : 'var(--bg-input)',
                          border: `1px solid ${active ? 'var(--accent)' : 'var(--line)'}`,
                          color: 'var(--ink)',
                        }}
                      >
                        <div className="flex-row" style={{ gap: 6, fontWeight: 700, fontSize: 12.8 }}>
                          <Icon size={14} style={{ color: active ? 'var(--accent)' : 'var(--muted)' }} />
                          <span>{tpl.title}</span>
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 3 }}>{tpl.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <button type="submit" className="btn btn-primary" disabled={submitting} style={{ width: '100%' }}>
              <span>
                {submitting
                  ? 'Please wait...'
                  : mode === 'login'
                  ? 'Sign In'
                  : 'Launch My Workspace'}
              </span>
              <ArrowRight size={15} />
            </button>
          </form>

          <div
            style={{
              marginTop: 18,
              paddingTop: 16,
              borderTop: '1px solid var(--line)',
              textAlign: 'center',
            }}
          >
            <button
              type="button"
              className="btn"
              disabled={submitting}
              onClick={handleTryDemo}
              style={{
                width: '100%',
                whiteSpace: 'normal',
                textAlign: 'center',
                lineHeight: 1.35,
                padding: '11px 14px',
              }}
            >
              <Sparkles size={15} style={{ color: 'var(--accent)', flexShrink: 0 }} />
              <span>Try Interactive Demo (No Sign-Up)</span>
            </button>
          </div>
        </div>
      </div>
    </>
  );
};
