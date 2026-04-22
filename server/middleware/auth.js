import { COOKIE_NAME, findSession, findUserById, sanitizeUser } from '../lib/auth.js';
import { expireIfNeeded } from '../lib/credits.js';

export function attachUser(req, _res, next) {
  const token = req.cookies?.[COOKIE_NAME];
  req.sessionToken = null;
  req.user = null;
  if (!token) return next();
  const session = findSession(token);
  if (!session) return next();
  expireIfNeeded(session.user_id);
  const user = findUserById(session.user_id);
  if (!user) return next();
  req.sessionToken = token;
  req.user = user;
  req.userPublic = sanitizeUser(user);
  next();
}

export function requireUser(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Auth required' });
  next();
}

export function requireAdmin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Auth required' });
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admin only' });
  next();
}
