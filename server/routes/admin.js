import { Router } from 'express';
import { db } from '../db/index.js';
import { requireAdmin } from '../middleware/auth.js';
import { applyCreditChange, getUserLedger, expireIfNeeded } from '../lib/credits.js';
import { sanitizeUser, findUserById, findUserByEmail } from '../lib/auth.js';

const router = Router();

router.use('/admin', requireAdmin);

router.get('/admin/users', (req, res) => {
  const q = String(req.query.q || '').trim();
  const limit = Math.min(Number(req.query.limit) || 50, 200);
  let rows;
  if (q) {
    rows = db
      .prepare(
        `SELECT * FROM users WHERE email LIKE ? ORDER BY created_at DESC LIMIT ?`
      )
      .all(`%${q}%`, limit);
  } else {
    rows = db
      .prepare(`SELECT * FROM users ORDER BY created_at DESC LIMIT ?`)
      .all(limit);
  }
  res.json({ users: rows.map(sanitizeUser) });
});

router.get('/admin/users/:id', (req, res) => {
  const id = Number(req.params.id);
  expireIfNeeded(id);
  const user = findUserById(id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  const ledger = getUserLedger(id, 100);
  res.json({ user: sanitizeUser(user), ledger });
});

const ALLOWED_VALID_DAYS = new Set([7, 30, 90, 'permanent']);

router.post('/admin/users/:id/credits', (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const delta = Number(req.body?.delta);
    const note = typeof req.body?.note === 'string' ? req.body.note.slice(0, 200) : null;
    const rawValidDays = req.body?.validDays;
    let validDays = 30;
    if (rawValidDays !== undefined && rawValidDays !== null && rawValidDays !== '') {
      const v = rawValidDays === 'permanent' ? 'permanent' : Number(rawValidDays);
      if (!ALLOWED_VALID_DAYS.has(v)) {
        return res.status(400).json({ error: 'validDays must be 7, 30, 90, or "permanent"' });
      }
      validDays = v;
    }
    if (!Number.isInteger(delta) || delta === 0) {
      return res.status(400).json({ error: 'delta must be a non-zero integer' });
    }
    const user = findUserById(id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    try {
      const credits = applyCreditChange({
        userId: id,
        delta,
        reason: delta > 0 ? 'admin_grant' : 'admin_revoke',
        meta: note || delta > 0 ? { note, validDays: delta > 0 ? validDays : undefined } : null,
        actorUserId: req.user.id,
        validDays,
      });
      res.json({ ok: true, credits });
    } catch (err) {
      if (err.message === 'Insufficient credits') {
        return res.status(400).json({ error: 'User does not have enough credits' });
      }
      throw err;
    }
  } catch (err) {
    next(err);
  }
});

router.get('/admin/stats', (_req, res) => {
  const totals = db
    .prepare(
      `SELECT
        (SELECT COUNT(*) FROM users) AS users,
        (SELECT COUNT(*) FROM users WHERE email_verified = 1) AS verified,
        (SELECT COUNT(*) FROM users WHERE role = 'admin') AS admins,
        (SELECT COALESCE(SUM(credits), 0) FROM users) AS outstanding_credits,
        (SELECT COUNT(*) FROM purchases WHERE status = 'completed') AS completed_purchases,
        (SELECT COALESCE(SUM(amount_cents), 0) FROM purchases WHERE status = 'completed') AS revenue_cents,
        (SELECT COUNT(*) FROM ip_usage) AS anon_ips`
    )
    .get();
  res.json({ totals });
});

router.post('/admin/users/:id/resend-verification', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const user = findUserById(id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    if (user.email_verified) return res.status(400).json({ error: 'Already verified' });
    const { createEmailToken } = await import('../lib/auth.js');
    const { sendVerificationEmail } = await import('../lib/email.js');
    const token = createEmailToken(user.id, 'verify');
    const base = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
    await sendVerificationEmail(user.email, `${base}/api/auth/verify?token=${token}`);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
