import { Router } from 'express';
import {
  createUser,
  createSession,
  findUserByEmail,
  hashPassword,
  verifyPassword,
  setSessionCookie,
  clearSessionCookie,
  deleteSession,
  sanitizeUser,
  createEmailToken,
  consumeEmailToken,
  setEmailVerified,
  isValidEmail,
  isValidPassword,
  findUserById,
} from '../lib/auth.js';
import { sendVerificationEmail } from '../lib/email.js';
import { requireUser } from '../middleware/auth.js';
import { applyCreditChange, FREE_SIGNUP_GRANT } from '../lib/credits.js';

const router = Router();

function appBaseUrl(req) {
  return process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
}

router.post('/auth/signup', async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    if (!isValidEmail(email)) return res.status(400).json({ error: 'Invalid email' });
    if (!isValidPassword(password)) {
      return res.status(400).json({ error: 'Password must be at least 8 characters' });
    }
    if (findUserByEmail(email)) {
      return res.status(409).json({ error: 'An account with that email already exists' });
    }

    const passwordHash = await hashPassword(password);
    const user = createUser({ email, passwordHash, credits: 0, emailVerified: 0 });

    const token = createEmailToken(user.id, 'verify');
    const verifyUrl = `${appBaseUrl(req)}/api/auth/verify?token=${token}`;
    await sendVerificationEmail(user.email, verifyUrl);

    const { token: sessionToken } = createSession(user.id);
    setSessionCookie(res, sessionToken);

    res.json({
      ok: true,
      user: sanitizeUser(user),
      message: 'Account created. Check your email to verify and unlock 2 free sessions.',
    });
  } catch (err) {
    next(err);
  }
});

router.get('/auth/verify', (req, res, next) => {
  try {
    const { token } = req.query;
    const record = consumeEmailToken(token, 'verify');
    const redirectBase = process.env.CLIENT_URL || '/';
    if (!record) {
      return res.redirect(`${redirectBase}?verified=0`);
    }
    const user = findUserById(record.user_id);
    if (!user) return res.redirect(`${redirectBase}?verified=0`);
    if (!user.email_verified) {
      setEmailVerified(user.id);
      applyCreditChange({
        userId: user.id,
        delta: FREE_SIGNUP_GRANT,
        reason: 'signup_verified',
      });
    }
    res.redirect(`${redirectBase}?verified=1`);
  } catch (err) {
    next(err);
  }
});

router.post('/auth/login', async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    if (!isValidEmail(email) || typeof password !== 'string') {
      return res.status(400).json({ error: 'Invalid email or password' });
    }
    const user = findUserByEmail(email);
    if (!user) return res.status(401).json({ error: 'Invalid email or password' });
    const ok = await verifyPassword(password, user.password_hash);
    if (!ok) return res.status(401).json({ error: 'Invalid email or password' });

    const { token } = createSession(user.id);
    setSessionCookie(res, token);
    res.json({ ok: true, user: sanitizeUser(user) });
  } catch (err) {
    next(err);
  }
});

router.post('/auth/logout', (req, res) => {
  if (req.sessionToken) deleteSession(req.sessionToken);
  clearSessionCookie(res);
  res.json({ ok: true });
});

router.get('/auth/me', (req, res) => {
  if (!req.user) return res.json({ user: null });
  res.json({ user: sanitizeUser(req.user) });
});

router.post('/auth/resend-verification', requireUser, async (req, res, next) => {
  try {
    if (req.user.email_verified) {
      return res.status(400).json({ error: 'Email already verified' });
    }
    const token = createEmailToken(req.user.id, 'verify');
    const verifyUrl = `${appBaseUrl(req)}/api/auth/verify?token=${token}`;
    await sendVerificationEmail(req.user.email, verifyUrl);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
