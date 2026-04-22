import { useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { auth as authApi } from '../lib/api.js';

const PERMANENT_THRESHOLD = 32503680000000 - 1;
const SOON_MS = 7 * 24 * 60 * 60 * 1000;

function creditsExpiringSoon(user) {
  if (!user?.credits || !user.creditsExpireAt) return false;
  if (user.creditsExpireAt >= PERMANENT_THRESHOLD) return false;
  const diff = user.creditsExpireAt - Date.now();
  return diff > 0 && diff <= SOON_MS;
}

function creditsExpiryTitle(user) {
  if (!user?.credits) return 'Your credits. Click to buy more.';
  if (!user.creditsExpireAt || user.creditsExpireAt >= PERMANENT_THRESHOLD) {
    return 'Your credits. Click to buy more.';
  }
  const days = Math.max(0, Math.ceil((user.creditsExpireAt - Date.now()) / (24 * 60 * 60 * 1000)));
  return `${user.credits} credits, ${days} day${days === 1 ? '' : 's'} left. Click to buy more.`;
}

export default function AppHeader({ onNavigate, onOpenAuth, current }) {
  const { user, anonUsage, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [resending, setResending] = useState(false);
  const [resentOk, setResentOk] = useState(false);

  async function handleResend() {
    setResending(true);
    setResentOk(false);
    try {
      await authApi.resendVerification();
      setResentOk(true);
    } finally {
      setResending(false);
    }
  }

  return (
    <header className="top-nav">
      <button className="brand" onClick={() => onNavigate('landing')}>
        <span className="brand-mark" />
        <span className="brand-text">iTEP Speaking</span>
      </button>

      <nav className="top-nav-links">
        <button
          className={`nav-link ${current === 'pricing' ? 'active' : ''}`}
          onClick={() => onNavigate('pricing')}
        >
          Pricing
        </button>
        {user?.role === 'admin' && (
          <button
            className={`nav-link ${current === 'admin' ? 'active' : ''}`}
            onClick={() => onNavigate('admin')}
          >
            Admin
          </button>
        )}
      </nav>

      <div className="top-nav-right">
        {user ? (
          <>
            {user.role === 'admin' ? (
              <span className="credits-badge credits-badge-admin" title="Admin — unlimited sessions">
                <span className="credits-value">∞</span>
                <span className="credits-label">admin</span>
              </span>
            ) : (
              <button
                className={`credits-badge ${creditsExpiringSoon(user) ? 'credits-badge-warn' : ''}`}
                onClick={() => onNavigate('pricing')}
                title={creditsExpiryTitle(user)}
              >
                <span className="credits-value">{user.credits}</span>
                <span className="credits-label">credits</span>
              </button>
            )}

            {!user.email_verified && !user.emailVerified && (
              <button className="verify-pill" onClick={handleResend} disabled={resending}>
                {resentOk ? 'Sent ✓' : resending ? 'Sending…' : 'Verify email'}
              </button>
            )}

            <div className="user-menu">
              <button
                className="user-button"
                onClick={() => setMenuOpen((v) => !v)}
                aria-expanded={menuOpen}
              >
                <span className="user-avatar">{user.email[0].toUpperCase()}</span>
                <span className="user-email">{user.email}</span>
                <span className="user-caret">▾</span>
              </button>
              {menuOpen && (
                <div className="user-dropdown" onMouseLeave={() => setMenuOpen(false)}>
                  <div className="user-dropdown-email">{user.email}</div>
                  <button onClick={() => { setMenuOpen(false); onNavigate('pricing'); }}>
                    Buy credits
                  </button>
                  <button onClick={() => { setMenuOpen(false); logout(); }}>
                    Log out
                  </button>
                </div>
              )}
            </div>
          </>
        ) : (
          <>
            {anonUsage && (
              <span className="anon-badge" title="Free trial sessions for this IP">
                {anonUsage.remaining} free
              </span>
            )}
            <button className="btn ghost small" onClick={() => onOpenAuth('login')}>
              Log in
            </button>
            <button className="btn primary small" onClick={() => onOpenAuth('signup')}>
              Sign up
            </button>
          </>
        )}
      </div>
    </header>
  );
}
