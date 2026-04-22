import { Router } from 'express';
import {
  hashIp,
  getAnonRemaining,
  consumeAnonUse,
  applyCreditChange,
  getUserCredits,
  getUserCreditInfo,
  FREE_ANON_USES,
  FREE_SIGNUP_GRANT,
} from '../lib/credits.js';

const router = Router();

function clientIp(req) {
  const xf = req.headers['x-forwarded-for'];
  if (typeof xf === 'string' && xf.length) return xf.split(',')[0].trim();
  return req.ip || req.socket?.remoteAddress || '';
}

function devUnlimited() {
  return process.env.DEV_UNLIMITED === '1';
}

router.get('/usage/status', (req, res) => {
  if (devUnlimited()) {
    return res.json({ mode: 'dev_unlimited', credits: 9999 });
  }
  if (req.user) {
    if (req.user.role === 'admin') {
      return res.json({ mode: 'admin', emailVerified: true });
    }
    const info = getUserCreditInfo(req.user.id);
    return res.json({
      mode: 'user',
      credits: info.credits,
      creditsExpireAt: info.expiresAt,
      emailVerified: Boolean(req.user.email_verified),
    });
  }
  const ipHash = hashIp(clientIp(req));
  const remaining = getAnonRemaining(ipHash);
  res.json({ mode: 'anon', remaining, freeLimit: FREE_ANON_USES, signupGrant: FREE_SIGNUP_GRANT });
});

router.post('/exam/start', (req, res, next) => {
  try {
    if (devUnlimited()) {
      return res.json({ ok: true, mode: 'dev_unlimited', credits: 9999 });
    }
    if (req.user) {
      if (req.user.role === 'admin') {
        return res.json({ ok: true, mode: 'admin' });
      }
      if (!req.user.email_verified) {
        return res.status(402).json({
          error: 'email_not_verified',
          message: 'Please verify your email to use your free sessions.',
        });
      }
      if (req.user.credits <= 0) {
        return res.status(402).json({
          error: 'no_credits',
          message: 'You have no credits left. Purchase a package to continue.',
        });
      }
      const remaining = applyCreditChange({
        userId: req.user.id,
        delta: -1,
        reason: 'exam_start',
        meta: { examId: req.body?.examId || null },
      });
      return res.json({ ok: true, mode: 'user', credits: remaining });
    }

    const ipHash = hashIp(clientIp(req));
    const result = consumeAnonUse(ipHash);
    if (!result.ok) {
      return res.status(402).json({
        error: 'anon_limit_reached',
        message: 'Free trial used. Sign up to get 2 more free sessions.',
      });
    }
    res.json({ ok: true, mode: 'anon', remaining: result.remaining });
  } catch (err) {
    next(err);
  }
});

router.post('/exam/refund', (req, res, next) => {
  try {
    if (!req.user) return res.status(204).end();
    if (req.user.role === 'admin') return res.json({ ok: true, mode: 'admin' });
    applyCreditChange({
      userId: req.user.id,
      delta: 1,
      reason: 'exam_refund',
      meta: { examId: req.body?.examId || null, reason: req.body?.reason || null },
      extendExpiry: false,
    });
    res.json({ ok: true, credits: getUserCredits(req.user.id) });
  } catch (err) {
    next(err);
  }
});

export default router;
