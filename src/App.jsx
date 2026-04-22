import { useEffect, useRef, useState } from 'react';
import ExamPicker from './components/ExamPicker.jsx';
import ExamRunner from './components/ExamRunner.jsx';
import AppHeader from './components/AppHeader.jsx';
import AuthModal from './components/AuthModal.jsx';
import PricingPage from './pages/PricingPage.jsx';
import AdminPage from './pages/AdminPage.jsx';
import { useAuth } from './context/AuthContext.jsx';
import { checkout } from './lib/api.js';

export default function App() {
  const { user, loading, refresh } = useAuth();
  const [examId, setExamId] = useState(null);
  const [view, setView] = useState('landing');
  const [authModal, setAuthModal] = useState(null);
  const [verifyNotice, setVerifyNotice] = useState(null);
  const [purchaseNotice, setPurchaseNotice] = useState(null);
  const pollRef = useRef(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const v = params.get('verified');
    if (v === '1') {
      setVerifyNotice({ kind: 'success', text: 'Email verified! 2 free sessions have been added to your account.' });
      refresh();
    } else if (v === '0') {
      setVerifyNotice({ kind: 'error', text: 'That verification link is invalid or expired.' });
    }

    const purchase = params.get('purchase');
    const orderId = params.get('order');
    if (purchase === 'success' && orderId) {
      setPurchaseNotice({
        kind: 'info',
        text: 'Payment received! Waiting for blockchain confirmation — this usually takes 1–15 minutes. Your credits will appear automatically.',
        orderId,
      });
      pollPurchase(orderId);
    } else if (purchase === 'canceled') {
      setPurchaseNotice({ kind: 'error', text: 'Payment canceled. No credits were charged.' });
    }

    if (v !== null || purchase !== null) {
      ['verified', 'purchase', 'order'].forEach((k) => params.delete(k));
      const next = window.location.pathname + (params.toString() ? `?${params}` : '');
      window.history.replaceState({}, '', next);
    }

    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function pollPurchase(orderId) {
    if (pollRef.current) clearInterval(pollRef.current);
    const started = Date.now();
    const TIMEOUT_MS = 15 * 60 * 1000;
    pollRef.current = setInterval(async () => {
      try {
        const { purchase } = await checkout.purchase(orderId);
        if (purchase.status === 'completed') {
          clearInterval(pollRef.current);
          pollRef.current = null;
          await refresh();
          setPurchaseNotice({
            kind: 'success',
            text: `Payment confirmed — ${purchase.credits} credits added to your account.`,
          });
        } else if (['failed', 'expired', 'refunded'].includes(purchase.status)) {
          clearInterval(pollRef.current);
          pollRef.current = null;
          setPurchaseNotice({ kind: 'error', text: `Payment ${purchase.status}. No credits were added.` });
        } else if (Date.now() - started > TIMEOUT_MS) {
          clearInterval(pollRef.current);
          pollRef.current = null;
        }
      } catch {
        // ignore transient errors, keep polling
      }
    }, 8000);
  }

  function handleNavigate(next) {
    if (next === 'admin' && user?.role !== 'admin') return;
    setView(next);
    if (next !== 'runner') setExamId(null);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function openAuth(mode = 'login') {
    setAuthModal({ mode });
  }

  function handlePickExam(id) {
    setExamId(id);
    setView('runner');
  }

  function handleBackFromRunner() {
    setExamId(null);
    setView('landing');
  }

  return (
    <div className="app">
      <AppHeader current={view} onNavigate={handleNavigate} onOpenAuth={openAuth} />

      {verifyNotice && (
        <div className={`global-banner banner-${verifyNotice.kind}`}>
          <span>{verifyNotice.text}</span>
          <button className="banner-close" onClick={() => setVerifyNotice(null)} aria-label="Dismiss">×</button>
        </div>
      )}

      {purchaseNotice && (
        <div className={`global-banner banner-${purchaseNotice.kind}`}>
          <span>{purchaseNotice.text}</span>
          <button className="banner-close" onClick={() => setPurchaseNotice(null)} aria-label="Dismiss">×</button>
        </div>
      )}

      <CreditExpiryBanner onGoToPricing={() => handleNavigate('pricing')} />


      {loading ? (
        <div className="app-loading"><span className="spinner" /> Loading…</div>
      ) : view === 'pricing' ? (
        <PricingPage onRequireAuth={openAuth} onBack={() => handleNavigate('landing')} />
      ) : view === 'admin' && user?.role === 'admin' ? (
        <AdminPage onBack={() => handleNavigate('landing')} />
      ) : view === 'runner' && examId ? (
        <ExamRunner
          examId={examId}
          onBack={handleBackFromRunner}
          onNavigate={handleNavigate}
          onOpenAuth={openAuth}
        />
      ) : (
        <ExamPicker onSelect={handlePickExam} />
      )}

      <AuthModal
        open={Boolean(authModal)}
        initialMode={authModal?.mode || 'login'}
        onClose={() => setAuthModal(null)}
      />
    </div>
  );
}

const PERMANENT_THRESHOLD = 32503680000000 - 1;
const WARN_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

function CreditExpiryBanner({ onGoToPricing }) {
  const { user } = useAuth();
  const [dismissed, setDismissed] = useState(false);
  if (!user || dismissed) return null;
  if (user.role === 'admin') return null;
  if (!user.credits || user.credits <= 0) return null;
  const expireAt = user.creditsExpireAt;
  if (!expireAt || expireAt >= PERMANENT_THRESHOLD) return null;
  const diff = expireAt - Date.now();
  if (diff > WARN_WINDOW_MS || diff <= 0) return null;
  const days = Math.max(1, Math.ceil(diff / (24 * 60 * 60 * 1000)));
  return (
    <div className="global-banner banner-warn">
      <span>
        Your {user.credits} credits expire in {days} day{days === 1 ? '' : 's'}. Buy a new package to extend.
      </span>
      <button className="btn primary small banner-cta" onClick={onGoToPricing}>Buy credits</button>
      <button className="banner-close" onClick={() => setDismissed(true)} aria-label="Dismiss">×</button>
    </div>
  );
}
