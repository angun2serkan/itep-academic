import crypto from 'node:crypto';
import { db, now } from '../db/index.js';

export const FREE_ANON_USES = 1;
export const FREE_SIGNUP_GRANT = 2;
export const DEFAULT_CREDIT_VALID_DAYS = 30;
export const DAY_MS = 24 * 60 * 60 * 1000;
export const PERMANENT_EXPIRY = 32503680000000; // Jan 1 3000 — effectively never

export const PACKAGES = [
  { id: 'pkg_10',  credits: 10,  amountCents: 300,  label: '10 sessions',  badge: null },
  { id: 'pkg_50',  credits: 50,  amountCents: 1000, label: '50 sessions',  badge: 'Popular' },
  { id: 'pkg_100', credits: 100, amountCents: 1500, label: '100 sessions', badge: 'Best Value' },
  { id: 'pkg_150', credits: 150, amountCents: 2000, label: '150 sessions', badge: null },
];

export function getPackage(id) {
  return PACKAGES.find((p) => p.id === id);
}

export function hashIp(ip) {
  const secret = process.env.IP_HASH_SECRET || 'dev-insecure-ip-salt';
  return crypto.createHmac('sha256', secret).update(String(ip || '')).digest('hex');
}

export function getAnonRemaining(ipHash) {
  const row = db.prepare('SELECT used_count FROM ip_usage WHERE ip_hash = ?').get(ipHash);
  const used = row?.used_count || 0;
  return Math.max(0, FREE_ANON_USES - used);
}

const consumeAnonStmt = db.prepare(`
  INSERT INTO ip_usage (ip_hash, used_count, last_used_at)
  VALUES (?, 1, ?)
  ON CONFLICT(ip_hash) DO UPDATE SET
    used_count = used_count + 1,
    last_used_at = excluded.last_used_at
`);

export function consumeAnonUse(ipHash) {
  const remaining = getAnonRemaining(ipHash);
  if (remaining <= 0) return { ok: false, remaining: 0 };
  consumeAnonStmt.run(ipHash, now());
  return { ok: true, remaining: remaining - 1 };
}

const expireStmt = db.prepare(
  `UPDATE users SET credits = 0, credits_expire_at = NULL
   WHERE id = ? AND credits > 0 AND credits_expire_at IS NOT NULL AND credits_expire_at <= ?`
);

export function expireIfNeeded(userId) {
  expireStmt.run(userId, now());
}

const insertLedger = db.prepare(`
  INSERT INTO credit_ledger (user_id, delta, reason, meta, actor_user_id, created_at)
  VALUES (@user_id, @delta, @reason, @meta, @actor_user_id, @created_at)
`);

const updateUserCredits = db.prepare(`
  UPDATE users SET credits = credits + ? WHERE id = ? AND credits + ? >= 0
`);

const getUserExpiryStmt = db.prepare(
  `SELECT credits, credits_expire_at FROM users WHERE id = ?`
);

const setUserExpiryStmt = db.prepare(
  `UPDATE users SET credits_expire_at = ? WHERE id = ?`
);

function computeNewExpiry(currentExpiry, validDays) {
  if (validDays === 'permanent' || validDays === Infinity) return PERMANENT_EXPIRY;
  const days = Number(validDays) || DEFAULT_CREDIT_VALID_DAYS;
  const candidate = now() + days * DAY_MS;
  if (!currentExpiry) return candidate;
  return Math.max(currentExpiry, candidate);
}

export const applyCreditChange = db.transaction(
  ({ userId, delta, reason, meta = null, actorUserId = null, validDays = DEFAULT_CREDIT_VALID_DAYS, extendExpiry = true }) => {
    expireStmt.run(userId, now());

    const info = updateUserCredits.run(delta, userId, delta);
    if (info.changes !== 1) {
      throw new Error('Insufficient credits');
    }

    if (delta > 0 && extendExpiry) {
      const current = getUserExpiryStmt.get(userId);
      const newExpiry = computeNewExpiry(current.credits_expire_at, validDays);
      setUserExpiryStmt.run(newExpiry, userId);
    }

    insertLedger.run({
      user_id: userId,
      delta,
      reason,
      meta: meta ? JSON.stringify(meta) : null,
      actor_user_id: actorUserId,
      created_at: now(),
    });

    const row = getUserExpiryStmt.get(userId);
    if (row.credits === 0 && row.credits_expire_at) {
      setUserExpiryStmt.run(null, userId);
    }
    return row.credits;
  }
);

export function getUserCredits(userId) {
  expireIfNeeded(userId);
  const row = db.prepare('SELECT credits FROM users WHERE id = ?').get(userId);
  return row?.credits ?? 0;
}

export function getUserCreditInfo(userId) {
  expireIfNeeded(userId);
  const row = getUserExpiryStmt.get(userId);
  if (!row) return { credits: 0, expiresAt: null };
  return { credits: row.credits, expiresAt: row.credits_expire_at };
}

export function getUserLedger(userId, limit = 50) {
  return db
    .prepare(
      `SELECT id, delta, reason, meta, actor_user_id, created_at
       FROM credit_ledger WHERE user_id = ? ORDER BY created_at DESC LIMIT ?`
    )
    .all(userId, limit);
}
