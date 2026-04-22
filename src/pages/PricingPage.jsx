import { useEffect, useState } from 'react';
import { checkout } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function PricingPage({ onRequireAuth, onBack }) {
  const { user, refresh } = useAuth();
  const [packages, setPackages] = useState([]);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [stubPending, setStubPending] = useState(null);

  useEffect(() => {
    checkout.packages().then((d) => setPackages(d.packages || [])).catch((e) => setError(e.message));
  }, []);

  async function handleBuy(pkg) {
    setError(null);
    setSuccess(null);
    if (!user) {
      onRequireAuth?.('signup');
      return;
    }
    setBusyId(pkg.id);
    try {
      const res = await checkout.createSession(pkg.id);
      if (res.mode === 'stub') {
        setStubPending(res);
      } else if (res.checkoutUrl) {
        window.location.href = res.checkoutUrl;
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function handleStubComplete() {
    if (!stubPending?.purchaseId) return;
    setBusyId('__stub');
    try {
      const res = await checkout.stubComplete(stubPending.purchaseId);
      setSuccess(`Credits added. You now have ${res.credits} credits.`);
      setStubPending(null);
      await refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="pricing-page">
      <button className="btn ghost small back-link" onClick={onBack}>← Back</button>
      <h1>Buy credits</h1>
      <p className="pricing-lede">
        One credit = one full speaking practice session (all tasks + feedback).
        All packages are paid in USDT and valid for 30 days from purchase.
      </p>

      {error && <div className="banner banner-error">{error}</div>}
      {success && <div className="banner banner-success">{success}</div>}

      {stubPending && (
        <div className="banner banner-info stub-banner">
          <div>
            <strong>Payment not yet wired up.</strong>
            <p>A payment provider hasn't been connected. For development, you can manually mark this order complete.</p>
          </div>
          <div className="stub-actions">
            <button className="btn ghost small" onClick={() => setStubPending(null)}>Cancel</button>
            <button
              className="btn primary small"
              onClick={handleStubComplete}
              disabled={busyId === '__stub'}
            >
              {busyId === '__stub' ? 'Completing…' : 'Mark complete (dev)'}
            </button>
          </div>
        </div>
      )}

      <div className="pricing-grid">
        {packages.map((pkg) => (
          <div key={pkg.id} className={`pricing-card ${pkg.badge ? 'featured' : ''}`}>
            {pkg.badge && <span className="pricing-badge">{pkg.badge}</span>}
            <div className="pricing-credits">
              <span className="pricing-credits-value">{pkg.credits}</span>
              <span className="pricing-credits-label">credits</span>
            </div>
            <div className="pricing-amount">
              <span className="pricing-dollars">{(pkg.amountCents / 100).toFixed(0)}</span>
              <span className="pricing-currency">USDT</span>
            </div>
            <div className="pricing-per">
              {(pkg.amountCents / pkg.credits / 100).toFixed(2)} USDT / session · 30-day validity
            </div>
            <button
              className="btn primary"
              onClick={() => handleBuy(pkg)}
              disabled={busyId === pkg.id}
            >
              {busyId === pkg.id ? 'Starting…' : user ? 'Buy' : 'Sign up to buy'}
            </button>
          </div>
        ))}
      </div>

      <div className="pricing-foot">
        <p>
          Not ready yet? Sign up to unlock 2 free sessions after email verification.
          Already have an account? Log in to see your balance.
        </p>
      </div>
    </div>
  );
}
