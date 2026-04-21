import {
  findUserByEmail,
  createUser,
  hashPassword,
  isValidEmail,
  isValidPassword,
} from './auth.js';
import { db } from '../db/index.js';

export async function bootstrapAdmin() {
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) {
    console.warn('[bootstrap] ADMIN_EMAIL / ADMIN_PASSWORD not set — skipping admin seed');
    return;
  }
  if (!isValidEmail(email)) {
    console.error('[bootstrap] ADMIN_EMAIL is invalid');
    return;
  }
  if (!isValidPassword(password)) {
    console.error('[bootstrap] ADMIN_PASSWORD must be at least 8 characters');
    return;
  }
  const existing = findUserByEmail(email);
  if (existing) {
    if (existing.role !== 'admin' || !existing.email_verified) {
      db.prepare(
        `UPDATE users SET role = 'admin', email_verified = 1 WHERE id = ?`
      ).run(existing.id);
      console.log(`[bootstrap] promoted ${email} to admin`);
    } else {
      console.log(`[bootstrap] admin ${email} already present`);
    }
    return;
  }
  const passwordHash = await hashPassword(password);
  createUser({
    email,
    passwordHash,
    role: 'admin',
    credits: 0,
    emailVerified: 1,
  });
  console.log(`[bootstrap] created admin user ${email}`);
}
