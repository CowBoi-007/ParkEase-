import React, { useState } from 'react';
import { Car, Eye, EyeOff, KeyRound, Lock, Settings2, Sparkles, User } from 'lucide-react';
import { getApiUrl } from '../config';

export default function LoginView({ onLoginSuccess, onOpenSettings }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await onLoginSuccess(username.trim(), password);
    } catch (err) {
      setError(err.message || 'Login failed. Check backend connection.');
    } finally {
      setLoading(false);
    }
  }

  function fillDemo(user, pass) {
    setUsername(user);
    setPassword(pass);
    setError('');
  }

  return (
    <div className="login-shell">
      <div className="login-card">
        <div className="login-brand">
          <div className="brand-badge">
            <Car size={24} />
          </div>
          <div>
            <h1>ParkEase Admin</h1>
            <p>Smart Parking Lot Control Center</p>
          </div>
        </div>

        <div className="demo-creds-box">
          <div className="demo-creds-header">
            <Sparkles size={16} />
            <span>Demo Showcase Credentials</span>
          </div>
          <div className="demo-creds-rows">
            <div className="demo-cred-item">
              <div>
                <strong>Admin:</strong> <code>admin</code> / <code>admin123</code>
              </div>
              <button
                type="button"
                className="btn-chip"
                onClick={() => fillDemo('admin', 'admin123')}
              >
                Use Admin
              </button>
            </div>
            <div className="demo-cred-item">
              <div>
                <strong>Operator:</strong> <code>operator</code> / <code>park123</code>
              </div>
              <button
                type="button"
                className="btn-chip"
                onClick={() => fillDemo('operator', 'park123')}
              >
                Use Operator
              </button>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="login-form">
          <label className="field">
            <span>Username</span>
            <div className="input-wrap">
              <User size={17} className="input-icon" />
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter username (e.g. admin)"
                required
                autoFocus
              />
            </div>
          </label>

          <label className="field">
            <span>Password</span>
            <div className="input-wrap">
              <Lock size={17} className="input-icon" />
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password (e.g. admin123)"
                required
              />
              <button
                type="button"
                className="icon-toggle"
                onClick={() => setShowPassword((v) => !v)}
                aria-label="Toggle password visibility"
              >
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </label>

          {error && <div className="alert-error">{error}</div>}

          <button type="submit" className="btn-primary btn-full" disabled={loading}>
            <KeyRound size={17} />
            {loading ? 'Signing in...' : 'Sign In to Admin Control'}
          </button>
        </form>

        <div className="login-footer">
          <span className="muted-url" title={getApiUrl()}>
            API: {getApiUrl()}
          </span>
          <button type="button" className="btn-link" onClick={onOpenSettings}>
            <Settings2 size={14} /> Configure URLs
          </button>
        </div>
      </div>
    </div>
  );
}
