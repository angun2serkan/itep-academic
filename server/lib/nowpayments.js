import crypto from 'node:crypto';

const API_BASE = 'https://api.nowpayments.io/v1';

export function isConfigured() {
  return Boolean(process.env.NOWPAYMENTS_API_KEY);
}

function sortKeysDeep(value) {
  if (Array.isArray(value)) return value.map(sortKeysDeep);
  if (value && typeof value === 'object') {
    const out = {};
    for (const k of Object.keys(value).sort()) {
      out[k] = sortKeysDeep(value[k]);
    }
    return out;
  }
  return value;
}

export function verifyIpnSignature(rawBody, headerSignature) {
  const secret = process.env.NOWPAYMENTS_IPN_SECRET;
  if (!secret) throw new Error('NOWPAYMENTS_IPN_SECRET is not set');
  if (!headerSignature) return false;

  let parsed;
  try {
    parsed = JSON.parse(rawBody.toString('utf8'));
  } catch {
    return false;
  }
  const canonical = JSON.stringify(sortKeysDeep(parsed));
  const expected = crypto.createHmac('sha512', secret).update(canonical).digest('hex');
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(String(headerSignature), 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function createInvoice({ priceAmount, priceCurrency = 'usd', orderId, orderDescription, ipnCallbackUrl, successUrl, cancelUrl }) {
  const res = await fetch(`${API_BASE}/invoice`, {
    method: 'POST',
    headers: {
      'x-api-key': process.env.NOWPAYMENTS_API_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      price_amount: priceAmount,
      price_currency: priceCurrency,
      order_id: orderId,
      order_description: orderDescription,
      ipn_callback_url: ipnCallbackUrl,
      success_url: successUrl,
      cancel_url: cancelUrl,
      is_fee_paid_by_user: true,
    }),
  });
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = { raw: text }; }
  if (!res.ok) {
    const msg = data?.message || data?.error || `NOWPayments HTTP ${res.status}`;
    const err = new Error(msg);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export const SUCCESSFUL_STATUSES = new Set(['finished']);
export const PENDING_STATUSES = new Set(['waiting', 'confirming', 'confirmed', 'sending']);
export const FAILED_STATUSES = new Set(['failed', 'refunded', 'expired']);
