import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { db, now } from '../db/index.js';

const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30;
const EMAIL_TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 2;
const COOKIE_NAME = 'itep_session';

export function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}

export async function hashPassword(pw) {
  return bcrypt.hash(pw, 10);
}

export async function verifyPassword(pw, hash) {
  return bcrypt.compare(pw, hash);
}

export function createUser({ email, passwordHash, role = 'user', credits = 0, emailVerified = 0 }) {
  const info = db
    .prepare(
      `INSERT INTO users (email, password_hash, role, credits, email_verified, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(email.toLowerCase().trim(), passwordHash, role, credits, emailVerified, now());
  return findUserById(info.lastInsertRowid);
}

export function findUserByEmail(email) {
  return db.prepare('SELECT * FROM users WHERE email = ?').get(email.toLowerCase().trim());
}

export function findUserById(id) {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id);
}

export function createSession(userId) {
  const token = randomToken(32);
  const expires = now() + SESSION_TTL_MS;
  db.prepare(
    'INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)'
  ).run(token, userId, expires, now());
  return { token, expiresAt: expires };
}

export function findSession(token) {
  if (!token) return null;
  const row = db.prepare('SELECT * FROM sessions WHERE token = ?').get(token);
  if (!row) return null;
  if (row.expires_at < now()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }
  return row;
}

export function deleteSession(token) {
  if (!token) return;
  db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

export function createEmailToken(userId, kind = 'verify') {
  const token = randomToken(24);
  db.prepare(
    'INSERT INTO email_tokens (token, user_id, kind, expires_at) VALUES (?, ?, ?, ?)'
  ).run(token, userId, kind, now() + EMAIL_TOKEN_TTL_MS);
  return token;
}

export function consumeEmailToken(token, kind = 'verify') {
  if (!token) return null;
  const row = db
    .prepare('SELECT * FROM email_tokens WHERE token = ? AND kind = ?')
    .get(token, kind);
  if (!row) return null;
  if (row.used_at) return null;
  if (row.expires_at < now()) return null;
  db.prepare('UPDATE email_tokens SET used_at = ? WHERE token = ?').run(now(), token);
  return row;
}

export function setEmailVerified(userId) {
  db.prepare('UPDATE users SET email_verified = 1 WHERE id = ?').run(userId);
}

export { COOKIE_NAME, SESSION_TTL_MS };

export function setSessionCookie(res, token, { maxAgeMs = SESSION_TTL_MS } = {}) {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: maxAgeMs,
    path: '/',
  });
}

export function clearSessionCookie(res) {
  res.clearCookie(COOKIE_NAME, { path: '/' });
}

export function sanitizeUser(u) {
  if (!u) return null;
  return {
    id: u.id,
    email: u.email,
    role: u.role,
    credits: u.credits,
    creditsExpireAt: u.credits_expire_at ?? null,
    emailVerified: Boolean(u.email_verified),
    createdAt: u.created_at,
  };
}

export function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

export function isValidPassword(pw) {
  return typeof pw === 'string' && pw.length >= 8 && pw.length <= 200;
}
