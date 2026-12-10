'use client';

import { useRouter } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';
import { ApiError, api, getStoredToken, saveAuthSession } from '@/lib/api';

export default function AuthPage() {
  const router = useRouter();
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (getStoredToken()) {
      router.replace('/upload');
    }
  }, [router]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const auth =
        mode === 'login'
          ? await api.login(email, password)
          : await api.signup(email, password);
      saveAuthSession(auth);
      router.push('/upload');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async () => {
    setError(null);
    setLoading(true);
    try {
      const auth = await api.login('demo@optionlens.in', 'Demo@1234');
      saveAuthSession(auth);
      router.push('/builder');
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Could not sign in with demo account. Make sure the API is running.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <section className="auth-story">
        <div className="brand" aria-label="OptionLens">
          <span className="brand-mark">OL</span>
          <span>Option<span className="brand-accent">Lens</span></span>
        </div>
        <div className="auth-story-main">
          <div className="auth-eyebrow">Options analysis, made clearer</div>
          <h1 className="auth-headline">See the shape of <span>risk</span> before the trade.</h1>
          <p className="auth-copy">
            Build multi-leg strategies from your option chain and explore payoff, implied volatility,
            and Greeks in one focused workspace.
          </p>
          <div className="auth-features">
            <div className="auth-feature"><strong>Exact payoff</strong>Breakevens and expiry risk</div>
            <div className="auth-feature"><strong>Live scenarios</strong>Spot, volatility and time</div>
            <div className="auth-feature"><strong>Clear Greeks</strong>Leg-level and net exposure</div>
          </div>
        </div>
        <div style={{ color: '#71819a', fontSize: '.75rem' }}>A workspace for understanding options strategies.</div>
      </section>
      <section className="auth-panel">
        <div className="card auth-card">
          <div className="auth-switch">
            <button
              type="button"
              className={`btn ${mode === 'login' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => { setMode('login'); setError(null); }}
            >
              Log in
            </button>
            <button
              type="button"
              className={`btn ${mode === 'signup' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => { setMode('signup'); setError(null); }}
            >
              Sign up
            </button>
          </div>

          <h2 className="auth-card-title">{mode === 'login' ? 'Welcome back' : 'Create your account'}</h2>
          <p className="auth-card-copy">
            {mode === 'login' ? 'Sign in to continue to your analysis workspace.' : 'Start building and reviewing options strategies.'}
          </p>

          {error && (
            <div className="alert alert-error" style={{ marginBottom: '1rem' }}>
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: 'grid', gap: '0.9rem' }}>
            <div>
              <label className="label" htmlFor="email">
                Email
              </label>
              <input
                id="email"
                className="input"
                type="email"
                required
                placeholder="trader@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div>
              <label className="label" htmlFor="password">
                Password
              </label>
              <input
                id="password"
                className="input"
                type="password"
                required
                minLength={6}
                placeholder="At least 6 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? 'Please wait...' : mode === 'login' ? 'Log in' : 'Create account'}
            </button>
          </form>

          <div className="auth-demo">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={loading}
              onClick={handleDemoLogin}
            >
              Try Demo Account (demo@optionlens.in)
            </button>
            <p className="auth-footnote">
              Includes a pre-loaded NIFTY option chain snapshot so you can explore right away.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
