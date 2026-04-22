import { useEffect, useState, useCallback } from 'react';
import { admin } from '../lib/api.js';

export default function AdminPage({ onBack }) {
  const [query, setQuery] = useState('');
  const [users, setUsers] = useState([]);
  const [selected, setSelected] = useState(null);
  const [ledger, setLedger] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const [delta, setDelta] = useState('');
  const [note, setNote] = useState('');
  const [validDays, setValidDays] = useState('30');
  const [granting, setGranting] = useState(false);
  const [message, setMessage] = useState(null);

  const loadUsers = useCallback(async (q = '') => {
    setLoading(true);
    setError(null);
    try {
      const data = await admin.users(q);
      setUsers(data.users || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadSelected = useCallback(async (id) => {
    try {
      const data = await admin.user(id);
      setSelected(data.user);
      setLedger(data.ledger || []);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    loadUsers();
    admin.stats().then((d) => setStats(d.totals)).catch(() => {});
  }, [loadUsers]);

  function handleSearch(e) {
    e.preventDefault();
    loadUsers(query);
  }

  async function handleGrant(e) {
    e.preventDefault();
    if (!selected) return;
    const n = Number(delta);
    if (!Number.isInteger(n) || n === 0) {
      setError('Enter a non-zero whole number');
      return;
    }
    setGranting(true);
    setError(null);
    setMessage(null);
    try {
      const days = n > 0 ? (validDays === 'permanent' ? 'permanent' : Number(validDays)) : undefined;
      const res = await admin.grantCredits(selected.id, n, note || undefined, days);
      setMessage(`Applied. New balance: ${res.credits} credits.`);
      setDelta('');
      setNote('');
      await Promise.all([loadUsers(query), loadSelected(selected.id)]);
      admin.stats().then((d) => setStats(d.totals)).catch(() => {});
    } catch (err) {
      setError(err.message);
    } finally {
      setGranting(false);
    }
  }

  async function handleResend(id) {
    try {
      await admin.resendVerify(id);
      setMessage('Verification email sent.');
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="admin-page">
      <button className="btn ghost small back-link" onClick={onBack}>← Back</button>
      <h1>Admin</h1>

      {stats && (
        <div className="admin-stats">
          <Stat label="Users" value={stats.users} />
          <Stat label="Verified" value={stats.verified} />
          <Stat label="Admins" value={stats.admins} />
          <Stat label="Outstanding credits" value={stats.outstanding_credits} />
          <Stat label="Completed purchases" value={stats.completed_purchases} />
          <Stat label="Revenue" value={`${((stats.revenue_cents || 0) / 100).toFixed(2)} USDT`} />
          <Stat label="Anon IPs" value={stats.anon_ips} />
        </div>
      )}

      <div className="admin-layout">
        <section className="admin-users">
          <form onSubmit={handleSearch} className="admin-search">
            <input
              placeholder="Search by email"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <button className="btn ghost small" type="submit">Search</button>
          </form>

          {loading && <p className="admin-loading">Loading…</p>}

          <ul className="admin-user-list">
            {users.map((u) => (
              <li key={u.id}>
                <button
                  className={`admin-user-row ${selected?.id === u.id ? 'active' : ''}`}
                  onClick={() => loadSelected(u.id)}
                >
                  <div className="admin-user-main">
                    <span className="admin-user-email">{u.email}</span>
                    <span className="admin-user-tags">
                      {u.role === 'admin' && <span className="tag tag-admin">admin</span>}
                      {!u.emailVerified && <span className="tag tag-unverified">unverified</span>}
                    </span>
                  </div>
                  <span className="admin-user-credits">{u.credits}</span>
                </button>
              </li>
            ))}
            {users.length === 0 && !loading && <li className="admin-empty">No users found.</li>}
          </ul>
        </section>

        <section className="admin-detail">
          {!selected ? (
            <div className="admin-empty-detail">Select a user to view details and grant credits.</div>
          ) : (
            <>
              <div className="admin-detail-head">
                <div>
                  <h2>{selected.email}</h2>
                  <div className="admin-detail-meta">
                    <span className={`tag ${selected.role === 'admin' ? 'tag-admin' : 'tag-neutral'}`}>
                      {selected.role}
                    </span>
                    <span className={`tag ${selected.emailVerified ? 'tag-verified' : 'tag-unverified'}`}>
                      {selected.emailVerified ? 'verified' : 'unverified'}
                    </span>
                    <span className="admin-detail-credits">
                      {selected.credits} credits
                      {selected.creditsExpireAt ? ` · ${formatExpiry(selected.creditsExpireAt)}` : ''}
                    </span>
                  </div>
                </div>
                {!selected.emailVerified && (
                  <button className="btn ghost small" onClick={() => handleResend(selected.id)}>
                    Resend verification
                  </button>
                )}
              </div>

              {error && <p className="form-error">{error}</p>}
              {message && <p className="form-notice">{message}</p>}

              <form onSubmit={handleGrant} className="admin-grant">
                <h3>Adjust credits</h3>
                <div className="admin-grant-row">
                  <input
                    className="admin-grant-delta"
                    placeholder="e.g. 10 or -3"
                    value={delta}
                    onChange={(e) => setDelta(e.target.value)}
                  />
                  <select
                    className="admin-grant-days"
                    value={validDays}
                    onChange={(e) => setValidDays(e.target.value)}
                    title="Valid for (only applies to positive grants)"
                    disabled={Number(delta) < 0}
                  >
                    <option value="7">7 days</option>
                    <option value="30">30 days</option>
                    <option value="90">90 days</option>
                    <option value="permanent">Permanent</option>
                  </select>
                  <input
                    className="admin-grant-note"
                    placeholder="Note (optional)"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                  <button className="btn primary" type="submit" disabled={granting}>
                    {granting ? 'Saving…' : 'Apply'}
                  </button>
                </div>
                <p className="admin-grant-hint">
                  Positive numbers grant credits (expiry extends to max of current or now + selected days).
                  Negative numbers revoke (won't let balance go below 0).
                </p>
              </form>

              <h3>Recent ledger</h3>
              <ul className="admin-ledger">
                {ledger.map((row) => (
                  <li key={row.id}>
                    <span className={`ledger-delta ${row.delta > 0 ? 'pos' : 'neg'}`}>
                      {row.delta > 0 ? '+' : ''}{row.delta}
                    </span>
                    <span className="ledger-reason">{row.reason}</span>
                    {row.meta && <span className="ledger-meta">{row.meta}</span>}
                    <span className="ledger-date">{new Date(row.created_at).toLocaleString()}</span>
                  </li>
                ))}
                {ledger.length === 0 && <li className="admin-empty">No activity yet.</li>}
              </ul>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div className="admin-stat">
      <span className="admin-stat-value">{value}</span>
      <span className="admin-stat-label">{label}</span>
    </div>
  );
}

const PERMANENT_THRESHOLD = 32503680000000 - 1;
function formatExpiry(ts) {
  if (!ts) return '';
  if (ts >= PERMANENT_THRESHOLD) return 'permanent';
  const diffMs = ts - Date.now();
  if (diffMs <= 0) return 'expired';
  const days = Math.ceil(diffMs / (24 * 60 * 60 * 1000));
  const date = new Date(ts).toLocaleDateString();
  return `expires in ${days}d (${date})`;
}
