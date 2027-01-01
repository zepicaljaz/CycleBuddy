// Stripe webhooks. Signature check uses STRIPE_WEBHOOK_SECRET. stripe.* is written only here.
import { createHmac, timingSafeEqual } from 'node:crypto';

const TOLERANCE_SEC = 300;

export function readRawBody(req, max = 1_000_000) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > max) {
        reject(Object.assign(new Error('Request is too large.'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

export function verifyStripeSignature(raw, header, secret, now = Date.now()) {
  if (!secret || !header || !raw) return false;
  const parts = Object.fromEntries(
    String(header).split(',').map((item) => {
      const eq = item.indexOf('=');
      return eq < 1 ? ['', ''] : [item.slice(0, eq).trim(), item.slice(eq + 1).trim()];
    }),
  );
  const timestamp = Number(parts.t);
  const given = parts.v1;
  if (!timestamp || !given) return false;
  if (Math.abs(now / 1000 - timestamp) > TOLERANCE_SEC) return false;
  const expected = createHmac('sha256', secret).update(`${timestamp}.${raw.toString('utf8')}`).digest('hex');
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function handleStripeWebhook(req, res, db, send) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET || '';
  let raw;
  try {
    raw = await readRawBody(req);
  } catch (err) {
    return send(res, err.status || 400, { error: 'The webhook could not be read.' });
  }
  if (!secret) {
    await storeWebhookError(db, 'Webhook secret is not configured');
    return send(res, 503, { error: 'Stripe webhook is not configured.' });
  }
  if (!verifyStripeSignature(raw, req.headers['stripe-signature'], secret)) {
    await storeWebhookError(db, 'Signature or timeout');
    return send(res, 400, { error: 'Signature or timeout' });
  }
  let event;
  try {
    event = JSON.parse(raw.toString('utf8'));
  } catch {
    await storeWebhookError(db, 'Signature or timeout');
    return send(res, 400, { error: 'The webhook was not valid.' });
  }
  if (!event?.id || !event?.type) return send(res, 400, { error: 'The webhook was not valid.' });

  const seen = await db.collection('payment_events').findOne({ eventId: event.id });
  if (seen) return send(res, 200, { ok: true, duplicate: true });

  const obj = event.data?.object || {};
  const customerId = String(obj.customer || obj.customer_id || '');
  const user = await findUserForStripe(db, obj, customerId);
  const amount = money(obj.amount_paid ?? obj.amount ?? obj.amount_due);
  const state = stateFor(event.type, user);
  await db.collection('payment_events').insertOne({
    eventId: event.id,
    type: event.type,
    createdAt: new Date((event.created || Date.now() / 1000) * 1000),
    customerId,
    userId: user?._id || null,
    playerCode: user?.code || '',
    email: user?.email || obj.customer_email || obj.receipt_email || '',
    amount,
    currency: String(obj.currency || 'eur'),
    state,
    warn: state === 'Check Stripe' || state === 'Signature or timeout' || state === 'Retrying' || state === 'Needs a grant or a link',
    bad: state === 'Needs a grant or a link',
    rawType: event.type,
  });

  if (user) await applyStripeToUser(db, user, event.type, obj);
  else if (event.type === 'invoice.paid') {
    await db.collection('payment_events').updateOne({ eventId: event.id }, { $set: { state: 'Needs a grant or a link', bad: true, warn: true } });
  }
  return send(res, 200, { ok: true });
}

async function storeWebhookError(db, state) {
  if (!db) return;
  await db.collection('payment_events').insertOne({
    eventId: `webhook-${Date.now()}`,
    type: 'webhook.error',
    createdAt: new Date(),
    customerId: '',
    userId: null,
    playerCode: '',
    email: '',
    amount: '',
    currency: '',
    state,
    warn: true,
    bad: false,
  });
}

async function findUserForStripe(db, obj, customerId) {
  const ref = String(obj.client_reference_id || obj.metadata?.userId || '');
  if (ref) {
    const byId = await db.collection('users').findOne({ code: ref }).catch(() => null);
    if (byId) return byId;
    try {
      const { ObjectId } = await import('mongodb');
      if (ObjectId.isValid(ref)) {
        const user = await db.collection('users').findOne({ _id: new ObjectId(ref) });
        if (user) return user;
      }
    } catch {
      // Ignore a bad id and keep looking.
    }
  }
  if (customerId) {
    const byCustomer = await db.collection('users').findOne({ 'stripe.customerId': customerId });
    if (byCustomer) return byCustomer;
  }
  const email = String(obj.customer_email || obj.receipt_email || '').trim().toLowerCase();
  if (email) return db.collection('users').findOne({ email });
  return null;
}

async function applyStripeToUser(db, user, type, obj) {
  const now = new Date();
  const stripe = { ...(user.stripe || {}) };
  if (obj.customer) stripe.customerId = String(obj.customer);
  if (obj.id && String(obj.object) === 'subscription') stripe.subscriptionId = String(obj.id);
  if (obj.subscription) stripe.subscriptionId = String(obj.subscription);
  if (obj.status && String(obj.object) === 'subscription') stripe.status = String(obj.status);
  if (obj.current_period_end) stripe.currentPeriodEnd = new Date(obj.current_period_end * 1000);
  if (obj.items?.data?.[0]?.price?.recurring?.interval === 'year') stripe.plan = 'yearly';
  if (obj.items?.data?.[0]?.price?.recurring?.interval === 'month') stripe.plan = 'monthly';
  if (type === 'customer.subscription.deleted') stripe.status = 'canceled';
  if (type === 'invoice.payment_failed') {
    stripe.status = 'past_due';
    stripe.graceUntil = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  }
  if (type === 'invoice.paid' && stripe.status !== 'canceled') stripe.status = stripe.status || 'active';
  if (obj.customer_address?.country || obj.customer_details?.address?.country) {
    stripe.billingCountry = String(obj.customer_address?.country || obj.customer_details.address.country);
  }
  stripe.updatedAt = now;
  await db.collection('users').updateOne({ _id: user._id }, { $set: { stripe, updatedAt: now } });
}

function stateFor(type, user) {
  if (type === 'invoice.paid') return user ? 'Premium on' : 'Needs a grant or a link';
  if (type === 'invoice.payment_failed') return 'Retrying';
  if (type === 'charge.dispute.created') return 'Check Stripe';
  if (type === 'charge.refunded') return 'Refunded';
  if (type === 'customer.subscription.deleted') return 'Cancelled';
  if (type === 'customer.subscription.created') return 'Trial';
  if (type === 'checkout.session.completed') return user ? 'Linked' : 'Needs a grant or a link';
  return 'Recorded';
}

function money(amount) {
  if (amount == null || amount === '') return '—';
  const n = Number(amount);
  if (!Number.isFinite(n)) return '—';
  return `€${(n / 100).toFixed(2)}`;
}
