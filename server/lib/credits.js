import crypto from 'node:crypto';
import { db, now } from '../db/index.js';

export const FREE_ANON_USES = 1;
export const FREE_SIGNUP_GRANT = 2;

export const PACKAGES = [
  { id: 'pkg_5', credits: 5, amountCents: 500, label: '5 Credits', badge: null },
  { id: 'pkg_10', credits: 10, amountCents: 800, label: '10 Credits', badge: 'Popular' },
  { id: 'pkg_15', credits: 15, amountCents: 1000, label: '15 Credits', badge: 'Best Value' },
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

const insertLedger = db.prepare(`
  INSERT INTO credit_ledger (user_id, delta, reason, meta, actor_user_id, created_at)
  VALUES (@user_id, @delta, @reason, @meta, @actor_user_id, @created_at)
`);

const updateUserCredits = db.prepare(`
  UPDATE users SET credits = credits + ? WHERE id = ? AND credits + ? >= 0
`);

export const applyCreditChange = db.transaction(
  ({ userId, delta, reason, meta = null, actorUserId = null }) => {
    const info = updateUserCredits.run(delta, userId, delta);
    if (info.changes !== 1) {
      throw new Error('Insufficient credits');
    }
    insertLedger.run({
      user_id: userId,
      delta,
      reason,
      meta: meta ? JSON.stringify(meta) : null,
      actor_user_id: actorUserId,
      created_at: now(),
    });
    const row = db.prepare('SELECT credits FROM users WHERE id = ?').get(userId);
    return row.credits;
  }
);

export function getUserCredits(userId) {
  const row = db.prepare('SELECT credits FROM users WHERE id = ?').get(userId);
  return row?.credits ?? 0;
}

export function getUserLedger(userId, limit = 50) {
  return db
    .prepare(
      `SELECT id, delta, reason, meta, actor_user_id, created_at
       FROM credit_ledger WHERE user_id = ? ORDER BY created_at DESC LIMIT ?`
    )
    .all(userId, limit);
}
