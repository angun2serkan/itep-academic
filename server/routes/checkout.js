import { Router } from 'express';
import crypto from 'node:crypto';
import { db, now } from '../db/index.js';
import { requireUser } from '../middleware/auth.js';
import { PACKAGES, getPackage, applyCreditChange } from '../lib/credits.js';
import {
  isConfigured as nowpaymentsConfigured,
  createInvoice,
  verifyIpnSignature,
  SUCCESSFUL_STATUSES,
  FAILED_STATUSES,
} from '../lib/nowpayments.js';

const router = Router();

router.get('/checkout/packages', (_req, res) => {
  res.json({ packages: PACKAGES });
});

router.post('/checkout/create-session', requireUser, async (req, res, next) => {
  try {
    const pkg = getPackage(req.body?.packageId);
    if (!pkg) return res.status(400).json({ error: 'Unknown package' });

    const id = 'ord_' + crypto.randomBytes(10).toString('hex');
    const provider = nowpaymentsConfigured() ? 'nowpayments' : 'stub';
    const createdAt = now();

    db.prepare(
      `INSERT INTO purchases
        (id, user_id, package_id, credits, amount_cents, currency, status, provider, provider_session_id, created_at)
       VALUES (?, ?, ?, ?, ?, 'usd', 'pending', ?, ?, ?)`
    ).run(id, req.user.id, pkg.id, pkg.credits, pkg.amountCents, provider, null, createdAt);

    if (provider === 'nowpayments') {
      const apiBase = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
      const clientBase = process.env.CLIENT_URL || apiBase;
      try {
        const invoice = await createInvoice({
          priceAmount: pkg.amountCents / 100,
          priceCurrency: 'usd',
          orderId: id,
          orderDescription: `${pkg.credits} credits — iTEP Speaking`,
          ipnCallbackUrl: `${apiBase}/api/checkout/webhook`,
          successUrl: `${clientBase}/?purchase=success&order=${id}`,
          cancelUrl: `${clientBase}/?purchase=canceled&order=${id}`,
        });
        db.prepare(`UPDATE purchases SET provider_session_id = ? WHERE id = ?`).run(
          String(invoice.id),
          id
        );
        return res.json({
          ok: true,
          mode: 'nowpayments',
          purchaseId: id,
          package: pkg,
          checkoutUrl: invoice.invoice_url,
        });
      } catch (err) {
        db.prepare(`UPDATE purchases SET status = 'failed' WHERE id = ?`).run(id);
        console.error('[nowpayments] invoice create failed:', err.data || err.message);
        return res.status(502).json({
          error: 'provider_error',
          message: err.message || 'Unable to create invoice',
        });
      }
    }

    res.json({
      ok: true,
      mode: 'stub',
      purchaseId: id,
      package: pkg,
      checkoutUrl: `/checkout/stub?purchaseId=${id}`,
      message: 'No payment provider configured. Use /api/checkout/stub-complete for dev testing.',
    });
  } catch (err) {
    next(err);
  }
});

router.post('/checkout/stub-complete', requireUser, (req, res, next) => {
  try {
    if (process.env.NODE_ENV === 'production' && !process.env.ALLOW_STUB_CHECKOUT) {
      return res.status(403).json({ error: 'Stub checkout disabled in production' });
    }
    const purchaseId = req.body?.purchaseId;
    if (!purchaseId) return res.status(400).json({ error: 'purchaseId required' });
    const purchase = db
      .prepare('SELECT * FROM purchases WHERE id = ? AND user_id = ?')
      .get(purchaseId, req.user.id);
    if (!purchase) return res.status(404).json({ error: 'Purchase not found' });
    if (purchase.status !== 'pending') {
      return res.status(400).json({ error: `Purchase is ${purchase.status}` });
    }
    const completedAt = now();
    db.prepare(
      `UPDATE purchases SET status = 'completed', completed_at = ? WHERE id = ?`
    ).run(completedAt, purchaseId);
    const credits = applyCreditChange({
      userId: req.user.id,
      delta: purchase.credits,
      reason: 'purchase',
      meta: { purchaseId, packageId: purchase.package_id, stub: true },
    });
    res.json({ ok: true, credits });
  } catch (err) {
    next(err);
  }
});

router.post('/checkout/webhook', async (req, res) => {
  if (!nowpaymentsConfigured()) {
    return res.status(501).json({ error: 'provider_not_configured' });
  }
  if (!process.env.NOWPAYMENTS_IPN_SECRET) {
    return res.status(500).json({ error: 'ipn_secret_missing' });
  }
  if (!req.rawBody) {
    return res.status(400).json({ error: 'raw_body_missing' });
  }

  const sig = req.get('x-nowpayments-sig');
  let verified = false;
  try {
    verified = verifyIpnSignature(req.rawBody, sig);
  } catch (err) {
    console.error('[nowpayments] signature verify error:', err.message);
  }
  if (!verified) {
    console.warn('[nowpayments] rejected IPN with bad signature');
    return res.status(401).json({ error: 'bad_signature' });
  }

  let payload;
  try {
    payload = JSON.parse(req.rawBody.toString('utf8'));
  } catch {
    return res.status(400).json({ error: 'bad_payload' });
  }

  const orderId = payload.order_id;
  const status = payload.payment_status;
  const paymentId = payload.payment_id;

  if (!orderId || !status) {
    return res.status(400).json({ error: 'missing_fields' });
  }

  const purchase = db.prepare('SELECT * FROM purchases WHERE id = ?').get(orderId);
  if (!purchase) {
    console.warn('[nowpayments] IPN for unknown order:', orderId);
    return res.status(200).json({ ok: true, ignored: 'unknown_order' });
  }
  if (purchase.status === 'completed') {
    return res.status(200).json({ ok: true, ignored: 'already_completed' });
  }

  db.prepare('UPDATE purchases SET provider_payment_id = ? WHERE id = ?').run(
    paymentId ? String(paymentId) : null,
    orderId
  );

  if (SUCCESSFUL_STATUSES.has(status)) {
    const completedAt = now();
    db.prepare('UPDATE purchases SET status = ?, completed_at = ? WHERE id = ?').run(
      'completed',
      completedAt,
      orderId
    );
    applyCreditChange({
      userId: purchase.user_id,
      delta: purchase.credits,
      reason: 'purchase',
      meta: {
        purchaseId: orderId,
        packageId: purchase.package_id,
        paymentId: paymentId ? String(paymentId) : null,
        payCurrency: payload.pay_currency,
        actuallyPaid: payload.actually_paid,
      },
    });
    console.log(`[nowpayments] order ${orderId} completed, +${purchase.credits} credits to user ${purchase.user_id}`);
    return res.status(200).json({ ok: true });
  }

  if (FAILED_STATUSES.has(status)) {
    db.prepare('UPDATE purchases SET status = ? WHERE id = ?').run(status, orderId);
    console.log(`[nowpayments] order ${orderId} ${status}`);
    return res.status(200).json({ ok: true });
  }

  return res.status(200).json({ ok: true, status });
});

router.get('/checkout/purchase/:id', requireUser, (req, res) => {
  const row = db
    .prepare(
      `SELECT id, package_id, credits, amount_cents, currency, status, provider,
              created_at, completed_at
       FROM purchases WHERE id = ? AND user_id = ?`
    )
    .get(req.params.id, req.user.id);
  if (!row) return res.status(404).json({ error: 'Not found' });
  res.json({ purchase: row });
});

router.get('/checkout/purchases', requireUser, (req, res) => {
  const rows = db
    .prepare(
      `SELECT id, package_id, credits, amount_cents, currency, status, provider,
              created_at, completed_at
       FROM purchases WHERE user_id = ? ORDER BY created_at DESC LIMIT 50`
    )
    .all(req.user.id);
  res.json({ purchases: rows });
});

export default router;
