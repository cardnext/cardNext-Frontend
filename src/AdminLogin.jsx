import React, { useState } from 'react';
import { Lock, Mail, ArrowLeft, ShieldAlert } from 'lucide-react';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE ||
  import.meta.env.VITE_API_URL ||
  'http://localhost:5000';

function navigateTo(path) {
  if (typeof window === 'undefined') return;
  try {
    window.history.pushState({}, '', path);
    window.dispatchEvent(new PopStateEvent('popstate'));
  } catch {
    window.location.href = path;
  }
}

export default function AdminLogin({ onSuccess, onBackToSite }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const response = await fetch(`${API_BASE_URL}/api/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || data.message || 'Admin authentication failed');
      }

      // Enforce privileged admin role if the API returns user/role metadata
      const role = String(data.role || data.user?.role || 'admin').toLowerCase();
      const isAdmin =
        data.isAdmin === true ||
        data.user?.isAdmin === true ||
        ['admin', 'superadmin', 'owner'].includes(role);

      if (!data.token || !isAdmin) {
        throw new Error('Access denied: Privileged admin credentials required.');
      }

      const adminDisplayName =
        data.username || data.name || data.user?.name || email.split('@')[0] || 'CardNext Admin';

      localStorage.setItem('cardnext_admin_token', data.token);
      localStorage.setItem('cardnext_admin_name', adminDisplayName);
      localStorage.setItem('ztech_token', data.token);
      localStorage.setItem('ztech_admin', adminDisplayName);

      if (typeof onSuccess === 'function') {
        onSuccess(data);
      } else {
        navigateTo('/admin/dashboard');
      }
    } catch (err) {
      setError(err.message || 'Unable to sign in');
    } finally {
      setLoading(false);
    }
  };

  const handleBack = (e) => {
    if (typeof onBackToSite === 'function') {
      e.preventDefault();
      onBackToSite();
    } else {
      e.preventDefault();
      navigateTo('/');
    }
  };

  return (
    <div className="cn-login-page">
      <style>{`
        .cn-login-page, .cn-login-page * {
          box-sizing: border-box;
        }

        .cn-login-page {
          min-height: 100vh;
          width: 100%;
          background: #f7f6f3;
          color: #202633;
          font-family: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 20px;
          position: relative;
          overflow: hidden;
        }

        .cn-login-glow-top {
          position: absolute;
          top: -120px;
          right: -120px;
          width: 340px;
          height: 340px;
          border-radius: 999px;
          background: radial-gradient(circle, rgba(243, 199, 124, 0.35) 0%, rgba(243, 199, 124, 0) 70%);
          pointer-events: none;
        }

        .cn-login-glow-bottom {
          position: absolute;
          bottom: -140px;
          left: -120px;
          width: 360px;
          height: 360px;
          border-radius: 999px;
          background: radial-gradient(circle, rgba(113, 59, 23, 0.14) 0%, rgba(113, 59, 23, 0) 70%);
          pointer-events: none;
        }

        .cn-login-card {
          width: 100%;
          max-width: 430px;
          background: #ffffff;
          border: 1px solid #e9e7e2;
          border-radius: 20px;
          box-shadow: 0 18px 48px rgba(37, 30, 22, 0.08);
          overflow: hidden;
          position: relative;
          z-index: 2;
        }

        .cn-login-top-bar {
          height: 5px;
          width: 100%;
          background: linear-gradient(90deg, #8c522b 0%, #713b17 55%, #f3c77c 100%);
        }

        .cn-login-body {
          padding: 32px 28px;
        }

        .cn-login-brand {
          font-size: 26px;
          font-weight: 900;
          letter-spacing: -0.7px;
          color: #713b17;
          display: inline-block;
        }

        .cn-login-brand span {
          color: #3d1f10;
        }

        .cn-login-pill {
          display: inline-block;
          margin-top: 8px;
          font-size: 9.5px;
          font-weight: 800;
          letter-spacing: 1.2px;
          text-transform: uppercase;
          padding: 4px 10px;
          border-radius: 999px;
          background: #f6efe6;
          color: #713b17;
          border: 1px solid #e6d8c6;
        }

        .cn-login-label {
          display: block;
          font-size: 10.5px;
          font-weight: 800;
          letter-spacing: 0.7px;
          text-transform: uppercase;
          color: #5b626d;
          margin-bottom: 7px;
        }

        .cn-login-input-wrap {
          position: relative;
        }

        .cn-login-icon {
          position: absolute;
          left: 13px;
          top: 50%;
          transform: translateY(-50%);
          color: #858b95;
          pointer-events: none;
        }

        .cn-login-input {
          width: 100%;
          height: 44px;
          padding: 0 14px 0 38px;
          border-radius: 12px;
          border: 1px solid #e9e7e2;
          background: #faf9f6;
          color: #202633;
          font-size: 13px;
          font: inherit;
          transition: border-color 0.16s ease, box-shadow 0.16s ease, background 0.16s ease;
        }

        .cn-login-input:focus {
          outline: none;
          background: #ffffff;
          border-color: #8c522b;
          box-shadow: 0 0 0 3px rgba(113, 59, 23, 0.12);
        }

        .cn-login-submit {
          width: 100%;
          height: 44px;
          border: 0;
          border-radius: 12px;
          background: linear-gradient(145deg, #8c522b 0%, #713b17 65%, #3d1f10 100%);
          color: #ffffff;
          font: inherit;
          font-size: 12px;
          font-weight: 800;
          letter-spacing: 0.9px;
          text-transform: uppercase;
          cursor: pointer;
          box-shadow: 0 8px 20px rgba(61, 31, 16, 0.2);
          transition: transform 0.16s ease, filter 0.16s ease;
        }

        .cn-login-submit:hover:not(:disabled) {
          transform: translateY(-1px);
          filter: brightness(1.04);
        }

        .cn-login-submit:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .cn-login-error {
          margin-bottom: 18px;
          padding: 11px 13px;
          border-radius: 12px;
          background: #fff3f2;
          border: 1px solid #f7d4d1;
          color: #c53030;
          font-size: 12px;
          font-weight: 700;
          display: flex;
          align-items: center;
          gap: 8px;
        }
      `}</style>

      <div className="cn-login-glow-top" />
      <div className="cn-login-glow-bottom" />

      <div className="cn-login-card">
        <div className="cn-login-top-bar" />
        <div className="cn-login-body">
          <div style={{ textAlign: 'center', marginBottom: 24 }}>
            <div className="cn-login-brand">
              card<span>NEXT</span>
            </div>
            <div>
              <span className="cn-login-pill">Privileged Admin Portal</span>
            </div>
            <h1 style={{ margin: '12px 0 4px', fontSize: 20, fontWeight: 850, color: '#202633' }}>
              Sign in to Control Center
            </h1>
            <p style={{ margin: 0, fontSize: 12, color: '#858b95' }}>
              Restricted access for authorized CardNext administrators only.
            </p>
          </div>

          {error && (
            <div className="cn-login-error" role="alert">
              <ShieldAlert size={16} style={{ flexShrink: 0 }} />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <label htmlFor="cn-admin-email" className="cn-login-label">
                Admin Email
              </label>
              <div className="cn-login-input-wrap">
                <Mail size={15} className="cn-login-icon" />
                <input
                  id="cn-admin-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@cardnext.ng"
                  className="cn-login-input"
                />
              </div>
            </div>

            <div>
              <label htmlFor="cn-admin-password" className="cn-login-label">
                Password
              </label>
              <div className="cn-login-input-wrap">
                <Lock size={15} className="cn-login-icon" />
                <input
                  id="cn-admin-password"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="cn-login-input"
                />
              </div>
            </div>

            <button type="submit" disabled={loading} className="cn-login-submit" style={{ marginTop: 4 }}>
              {loading ? 'Authenticating...' : 'Access Admin Dashboard'}
            </button>
          </form>

          <div style={{ marginTop: 22, textAlign: 'center' }}>
            <a
              href="/"
              onClick={handleBack}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 12,
                fontWeight: 700,
                color: '#713b17',
                textDecoration: 'none',
              }}
            >
              <ArrowLeft size={14} />
              <span>Back to CardNext</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}