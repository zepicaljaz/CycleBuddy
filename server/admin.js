// Owner admin API. Every route checks the admin session on the server.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { ObjectId } from 'mongodb';
import { hasPremium } from './premium.js';
import { makePlayerCode, normalizePlayerCode } from './player-code.js';
import { checkTotp } from './totp.js';
import { hashPassword, verifyPassword, dummyPasswordHash } from './security.js';

const COOKIE = 'cb_admin';
const IDLE_MS = 30 * 60 * 1000;
const PAGE = 20;

export async function handleAdmin(req, res, url, api) {
  const { db, send, readBody, readCookie, sessionSecret, production, clientIp, rateLimit } = api;
  if (!db) return send(res, 503, { error: 'Accounts are not available yet.' });

  if (url.pathname === '/api/admin/login' && req.method === 'POST') {
    return login(req, res, api);
  }
  if (url.pathname === '/api/admin/logout' && req.method === 'POST') {
    const id = readAdminSessionId(req, readCookie, sessionSecret);
    if (id) await db.collection('admin_sessions').deleteOne({ _id: id });
    clearAdminCookie(res, production);
    return send(res, 200, { ok: true });
  }

  const admin = await currentAdmin(req, api);
  if (url.pathname === '/api/admin/me' && req.method === 'GET') {
    return send(res, 200, { admin: admin ? { email: admin.email, name: admin.name } : null });
  }
  if (!admin) return send(res, 401, { error: 'Admin sign-in required.' });

  if (url.pathname === '/api/admin/today' && req.method === 'GET') return today(res, api, admin);
  if (url.pathname === '/api/admin/players' && req.method === 'GET') return listPlayers(res, url, api, admin);
  if (url.pathname === '/api/admin/payments' && req.method === 'GET') return listPayments(res, url, api, admin);
  if (url.pathname === '/api/admin/numbers' && req.method === 'GET') return numbers(res, url, api, admin);
  if (url.pathname === '/api/admin/requests' && req.method === 'GET') return listRequests(res, api, admin);
  if (url.pathname === '/api/admin/log' && req.method === 'GET') return listLog(res, url, api, admin);
  if (url.pathname === '/api/admin/later' && req.method === 'GET') return later(res, api, admin);
  if (url.pathname === '/api/admin/launch' && req.method === 'GET') return launch(res, api, admin);

  const playerMatch = url.pathname.match(/^\/api\/admin\/players\/([^/]+)(?:\/(.*))?$/);
  if (playerMatch) return playerRoute(req, res, api, admin, decodeURIComponent(playerMatch[1]), playerMatch[2] || '');

  const payMatch = url.pathname.match(/^\/api\/admin\/payments\/([^/]+)\/match$/);
  if (payMatch && req.method === 'POST') return matchPayment(req, res, api, admin, decodeURIComponent(payMatch[1]));

  if (url.pathname === '/api/admin/banner' && req.method === 'POST') {
    const body = await readBody(req);
    const banner = String(body.banner ?? '').trim().slice(0, 180);
    await db.collection('settings').updateOne({ _id: 'site' }, { $set: { banner, updatedAt: new Date() } }, { upsert: true });
    await log(api, admin, 'Showed banner', '—', banner || 'Banner cleared');
    return send(res, 200, { banner });
  }

  if (url.pathname === '/api/admin/newsletter' && req.method === 'GET') {
    const email = String(url.searchParams.get('email') || '').trim().toLowerCase();
    await log(api, admin, 'Looked up newsletter address', '—', 'Read, logged');
    if (!email.includes('@')) return send(res, 400, { error: 'Enter an email address.' });
    const row = await db.collection('newsletter').findOne({ email }, { projection: { email: 1, confirmed: 1, status: 1 } });
    return send(res, 200, { found: Boolean(row), confirmed: Boolean(row?.confirmed), status: row?.status || '' });
  }
  if (url.pathname === '/api/admin/newsletter' && req.method === 'POST') {
    const body = await readBody(req);
    const email = String(body.email ?? '').trim().toLowerCase();
    if (!email.includes('@')) return send(res, 400, { error: 'Enter an email address.' });
    await db.collection('newsletter').deleteOne({ email });
    await log(api, admin, 'Removed newsletter address', '—', 'Address removed. The address itself is not kept in the log.');
    return send(res, 200, { ok: true });
  }

  return send(res, 404, { error: 'Not found.' });
}

async function login(req, res, api) {
  const { db, send, readBody, clientIp, rateLimit, sessionSecret, production } = api;
  const body = await readBody(req);
  const email = String(body.email ?? '').trim().toLowerCase();
  const password = String(body.password ?? '');
  const code = String(body.code ?? '');
  if (!rateLimit(clientIp(req), email)) {
    res.setHeader('Retry-After', '900');
    return send(res, 429, { error: 'Too many sign-in attempts. Please wait 15 minutes.' });
  }
  const user = email ? await db.collection('users').findOne({ email }) : null;
  const stored = user?.passwordHash || (await dummyPasswordHash());
  const check = await verifyPassword(password.length > 200 ? '' : password, stored);
  const totpOk = user?.admin?.enabled && checkTotp(user.admin.totpSecret, code);
  if (!user?.admin?.enabled || !user.passwordHash || !check.ok || !totpOk) {
    return send(res, 401, { error: 'The password or authenticator code is wrong.' });
  }
  const id = randomBytes(24).toString('hex');
  const now = new Date();
  await db.collection('admin_sessions').insertOne({
    _id: id,
    userId: user._id,
    createdAt: now,
    lastSeenAt: now,
    expiresAt: new Date(now.getTime() + IDLE_MS),
  });
  setAdminCookie(res, sign(id, sessionSecret), production);
  await log(api, user, 'Sign-in', '—', 'Two-factor ok');
  return send(res, 200, { admin: { email: user.email, name: user.name } });
}

async function currentAdmin(req, api) {
  const { db, readCookie, sessionSecret } = api;
  const id = readAdminSessionId(req, readCookie, sessionSecret);
  if (!id) return null;
  const session = await db.collection('admin_sessions').findOne({ _id: id });
  const now = new Date();
  if (!session || session.expiresAt < now || now - session.lastSeenAt > IDLE_MS) {
    if (session) await db.collection('admin_sessions').deleteOne({ _id: id });
    return null;
  }
  const user = await db.collection('users').findOne({ _id: session.userId });
  if (!user?.admin?.enabled || user.disabled) return null;
  await db.collection('admin_sessions').updateOne(
    { _id: id },
    { $set: { lastSeenAt: now, expiresAt: new Date(now.getTime() + IDLE_MS) } },
  );
  return user;
}

async function today(res, api, admin) {
  const { db, send } = api;
  await ensureCodes(db);
  const payments = await db.collection('payment_events').find({ $or: [{ bad: true }, { warn: true }] }).sort({ createdAt: -1 }).limit(20).toArray();
  const requests = await db.collection('gdpr_requests').find({ status: 'open' }).sort({ createdAt: 1 }).toArray();
  await log(api, admin, 'Opened Today', '—', 'Read, logged');
  return send(res, 200, {
    unmatched: payments.filter((row) => row.bad).length,
    requests: requests.length,
    items: [
      ...payments.map((row) => ({ when: row.createdAt, what: `${row.type}: ${row.state}`, who: row.playerCode || row.email || '—', page: 'payments' })),
      ...requests.map((row) => ({ when: row.createdAt, what: `${row.kind} request. Deadline ${day(row.deadline)}.`, who: row.playerCode || row.email, page: 'requests' })),
    ],
  });
}

async function listPlayers(res, url, api, admin) {
  const { db, send } = api;
  await ensureCodes(db);
  const q = String(url.searchParams.get('q') || '').trim();
  const plan = String(url.searchParams.get('plan') || 'all');
  const page = Math.max(0, Number(url.searchParams.get('page') || 0) || 0);
  const filter = {};
  if (q) {
    const code = normalizePlayerCode(q);
    filter.$or = [
      { email: new RegExp(escapeRx(q), 'i') },
      { name: new RegExp(escapeRx(q), 'i') },
      ...(code ? [{ code }] : [{ code: new RegExp(escapeRx(q), 'i') }]),
    ];
  }
  const users = await db.collection('users').find(filter).sort({ createdAt: -1 }).toArray();
  const rideCounts = await rideCountMap(db, users.map((user) => user._id));
  let rows = users.map((user) => playerRow(user, rideCounts.get(String(user._id)) || 0));
  if (plan !== 'all') rows = rows.filter((row) => row.plan === plan || (plan === 'Disabled' && row.disabled));
  await log(api, admin, 'Opened player list', '—', 'Read, logged');
  return send(res, 200, { total: rows.length, page, players: rows.slice(page * PAGE, page * PAGE + PAGE) });
}

async function playerRoute(req, res, api, admin, key, rest) {
  const { db, send, readBody } = api;
  const user = await findPlayer(db, key);
  if (!user) return send(res, 404, { error: 'No player with that ID.' });

  if (!rest && req.method === 'GET') {
    const rides = await db.collection('rides').find({ userId: user._id }, { projection: { samples: 0, fit: 0 } }).sort({ 'summary.startedAt': -1 }).toArray();
    await log(api, admin, 'Opened profile', who(user), 'Read, logged');
    return send(res, 200, { player: playerDetail(user, rides) });
  }
  if (rest === 'note' && req.method === 'POST') {
    const body = await readBody(req);
    const note = String(body.note ?? '').slice(0, 2000);
    await db.collection('users').updateOne({ _id: user._id }, { $set: { note, updatedAt: new Date() } });
    await log(api, admin, 'Saved note', who(user), 'Note updated');
    return send(res, 200, { ok: true });
  }
  if (rest === 'grant' && req.method === 'POST') {
    const body = await readBody(req);
    const until = new Date(body.until);
    const kind = String(body.kind ?? '');
    const reason = String(body.reason ?? '').trim();
    if (Number.isNaN(until.getTime())) return send(res, 400, { error: 'Enter the date Premium ends.' });
    if (!['reviewer', 'goodwill', 'payment fix', 'test'].includes(kind)) return send(res, 400, { error: 'Choose a grant kind.' });
    if (!reason) return send(res, 400, { error: 'A reason is required.' });
    const old = user.grant || null;
    const grant = { until, kind, reason, at: new Date() };
    await db.collection('users').updateOne({ _id: user._id }, { $set: { grant, premiumGrant: { active: false, at: new Date() }, updatedAt: new Date() } });
    await log(api, admin, 'Grant Premium', who(user), `Old: ${JSON.stringify(old)}. New: ${kind} until ${day(until)}. ${reason}`);
    return send(res, 200, { ok: true });
  }
  if (rest === 'grant/end' && req.method === 'POST') {
    const body = await readBody(req);
    const reason = String(body.reason ?? '').trim();
    if (!reason) return send(res, 400, { error: 'A reason is required.' });
    await db.collection('users').updateOne({ _id: user._id }, { $set: { grant: { until: new Date(), kind: user.grant?.kind || 'test', reason, at: new Date() }, premiumGrant: { active: false, at: new Date() }, updatedAt: new Date() } });
    await log(api, admin, 'Ended grant', who(user), reason);
    return send(res, 200, { ok: true });
  }
  if (rest === 'disable' && req.method === 'POST') {
    const body = await readBody(req);
    const reason = String(body.reason ?? '').trim();
    if (!reason) return send(res, 400, { error: 'A reason is required.' });
    await db.collection('users').updateOne({ _id: user._id }, { $set: { disabled: true, disabledReason: reason, updatedAt: new Date() } });
    await db.collection('sessions').deleteMany({ userId: user._id });
    await log(api, admin, 'Disabled account', who(user), reason);
    return send(res, 200, { ok: true });
  }
  if (rest === 'reset-link' && req.method === 'POST') {
    const token = randomBytes(24).toString('hex');
    await db.collection('users').updateOne({ _id: user._id }, { $set: { resetTokenHash: await hashPassword(token), resetUntil: new Date(Date.now() + 24 * 60 * 60 * 1000) } });
    await log(api, admin, 'Created reset link', who(user), 'Reset link created');
    return send(res, 200, { link: `/reset.html?token=${token}&email=${encodeURIComponent(user.email)}`, note: 'Email is not sending yet. Send this link yourself. It lasts 24 hours.' });
  }
  if (rest === 'export' && req.method === 'POST') {
    const rides = await db.collection('rides').find({ userId: user._id }).toArray();
    const payments = await db.collection('payment_events').find({ userId: user._id }).toArray();
    await db.collection('gdpr_requests').updateMany({ userId: user._id, kind: 'export', status: 'open' }, { $set: { status: 'done', doneAt: new Date() } });
    await log(api, admin, 'Prepared export', who(user), 'GDPR export');
    return send(res, 200, {
      account: publicAccount(user),
      profile: user.profile || null,
      rides: rides.map((ride) => ({ summary: ride.summary, corrections: ride.corrections || [] })),
      payments: payments.map(paymentRow),
      note: 'Career is not included, because it is only in the player’s browser. Heart rate is left out.',
    });
  }
  if (rest === 'delete' && req.method === 'POST') {
    const body = await readBody(req);
    if (String(body.email ?? '').trim().toLowerCase() !== user.email) return send(res, 400, { error: 'Type the player email to confirm.' });
    await db.collection('rides').deleteMany({ userId: user._id });
    await db.collection('events').deleteMany({ userId: user._id });
    await db.collection('sessions').deleteMany({ userId: user._id });
    await db.collection('gdpr_requests').updateMany({ userId: user._id }, { $set: { status: 'done', doneAt: new Date(), email: '', playerCode: user.code } });
    await db.collection('users').deleteOne({ _id: user._id });
    await log(api, admin, 'Deleted account', user.code || String(user._id), 'GDPR delete. Log keeps the player ID only.');
    return send(res, 200, { ok: true });
  }
  if (rest === 'rides' && req.method === 'GET') {
    const rides = await db.collection('rides').find({ userId: user._id }, { projection: { samples: 0, fit: 0 } }).sort({ 'summary.startedAt': -1 }).toArray();
    await log(api, admin, 'Opened ride list', who(user), 'Read, logged');
    return send(res, 200, { rides: rides.map(rideRow) });
  }
  const rideMatch = rest.match(/^rides\/([^/]+)(?:\/correct)?$/);
  if (rideMatch && req.method === 'GET') {
    const ride = await db.collection('rides').findOne({ userId: user._id, rideId: decodeURIComponent(rideMatch[1]) }, { projection: { fit: 0 } });
    if (!ride) return send(res, 404, { error: 'No ride with that ID.' });
    await log(api, admin, 'Opened ride', who(user), 'Read, logged. Heart rate left out.');
    return send(res, 200, { ride: { ...rideRow(ride), corrections: ride.corrections || [], samples: (ride.samples || []).map(cleanAdminSample) } });
  }
  if (rideMatch && rest.endsWith('/correct') && req.method === 'POST') {
    const body = await readBody(req);
    const kind = String(body.kind ?? '');
    const reason = String(body.reason ?? '').trim();
    if (!['invalidRange', 'excludeFromRecords', 'hidden', 'profileOnDate', 'undo'].includes(kind)) return send(res, 400, { error: 'Choose a correction.' });
    if (!reason) return send(res, 400, { error: 'A reason is required.' });
    const rideId = decodeURIComponent(rideMatch[1]);
    const ride = await db.collection('rides').findOne({ userId: user._id, rideId });
    if (!ride) return send(res, 404, { error: 'No ride with that ID.' });
    if (kind === 'undo') {
      await db.collection('rides').updateOne({ _id: ride._id }, { $set: { corrections: [] } });
    } else {
      const correction = { kind, from: Number(body.from) || 0, to: Number(body.to) || 0, weight: body.weight ?? null, ftp: body.ftp ?? null, reason, by: admin.email, at: new Date() };
      await db.collection('rides').updateOne({ _id: ride._id }, { $push: { corrections: correction } });
    }
    await log(api, admin, 'Ride correction', who(user), `${kind}. ${reason}`);
    return send(res, 200, { ok: true });
  }
  return send(res, 404, { error: 'Not found.' });
}

async function listPayments(res, url, api, admin) {
  const { db, send } = api;
  const filter = String(url.searchParams.get('filter') || 'all');
  const query = filter === 'problem' ? { $or: [{ bad: true }, { warn: true }] } : filter !== 'all' ? { type: filter } : {};
  const rows = await db.collection('payment_events').find(query).sort({ createdAt: -1 }).limit(200).toArray();
  await log(api, admin, 'Opened payments', '—', 'Read, logged');
  return send(res, 200, {
    configured: Boolean(process.env.STRIPE_WEBHOOK_SECRET),
    payments: rows.map(paymentRow),
  });
}

async function matchPayment(req, res, api, admin, id) {
  const { db, send, readBody } = api;
  const body = await readBody(req);
  const reason = String(body.reason ?? '').trim();
  const player = await findPlayer(db, String(body.player ?? ''));
  if (!reason) return send(res, 400, { error: 'A reason is required.' });
  if (!player) return send(res, 404, { error: 'No player with that ID.' });
  const event = await db.collection('payment_events').findOne({ eventId: id });
  if (!event) return send(res, 404, { error: 'No payment with that ID.' });
  const until = new Date(Date.now() + 31 * 24 * 60 * 60 * 1000);
  await db.collection('users').updateOne(
    { _id: player._id },
    { $set: { 'stripe.customerId': event.customerId || player.stripe?.customerId || '', grant: { until, kind: 'payment fix', reason, at: new Date() }, updatedAt: new Date() } },
  );
  await db.collection('payment_events').updateOne({ eventId: id }, { $set: { userId: player._id, playerCode: player.code, email: player.email, state: 'Linked, payment-fix grant', bad: false, warn: false } });
  await log(api, admin, 'Matched payment', who(player), reason);
  return send(res, 200, { ok: true });
}

async function numbers(res, url, api, admin) {
  const { db, send } = api;
  const range = String(url.searchParams.get('range') || '7');
  const spec = rangeSpec(range);
  const prev = spec.prevStart ? { start: spec.prevStart, end: spec.start } : null;
  const current = await countRange(db, spec.start, spec.end, spec.grain);
  const previous = prev ? await countRange(db, prev.start, prev.end, spec.grain) : null;
  const paying = await db.collection('users').find({ disabled: { $ne: true } }).toArray();
  await log(api, admin, 'Opened numbers', '—', 'Read, logged');
  return send(res, 200, {
    range,
    name: spec.name,
    grain: spec.grain,
    ...current,
    prev: previous,
    payingNow: paying.filter((user) => hasPremium(user) && user.stripe?.status === 'active').length,
    trialsNow: paying.filter((user) => user.stripe?.status === 'trialing').length,
    revenue: monthRevenue(paying),
  });
}

async function listRequests(res, api, admin) {
  const { db, send } = api;
  const rows = await db.collection('gdpr_requests').find({}).sort({ createdAt: -1 }).limit(100).toArray();
  await log(api, admin, 'Opened requests', '—', 'Read, logged');
  return send(res, 200, { requests: rows.map((row) => ({ id: String(row._id), kind: row.kind, email: row.email, playerCode: row.playerCode, status: row.status, createdAt: row.createdAt, deadline: row.deadline })) });
}

async function listLog(res, url, api, admin) {
  const { db, send } = api;
  const q = String(url.searchParams.get('q') || '').trim();
  const rows = await db.collection('admin_log').find({}).sort({ at: -1 }).limit(300).toArray();
  const filtered = q ? rows.filter((row) => `${row.action} ${row.player} ${row.detail}`.toLowerCase().includes(q.toLowerCase())) : rows;
  await log(api, admin, 'Opened log', '—', 'Read, logged');
  return send(res, 200, { log: filtered.map((row) => ({ when: row.at, who: row.who, action: row.action, player: row.player, detail: row.detail })) });
}

async function later(res, api, admin) {
  const { db, send } = api;
  const errors = await db.collection('errors').find({}).sort({ createdAt: -1 }).limit(50).toArray();
  const feedback = await db.collection('feedback').find({}).sort({ createdAt: -1 }).limit(50).toArray();
  const rides = await db.collection('rides').find({}, { projection: { 'summary.routeName': 1, 'summary.durationSec': 1, 'summary.climbId': 1 } }).toArray();
  const lastRide = await db.collection('rides').find({}).sort({ 'summary.startedAt': -1 }).limit(1).toArray();
  const lastPay = await db.collection('payment_events').find({}).sort({ createdAt: -1 }).limit(1).toArray();
  const settings = await db.collection('settings').findOne({ _id: 'site' });
  const news = await db.collection('newsletter').aggregate([{ $group: { _id: null, total: { $sum: 1 }, confirmed: { $sum: { $cond: ['$confirmed', 1, 0] } } } }]).toArray();
  const byRoad = {};
  let seconds = 0;
  for (const ride of rides) {
    const name = ride.summary?.routeName || 'Unknown road';
    byRoad[name] = byRoad[name] || { name, rides: 0, seconds: 0 };
    byRoad[name].rides += 1;
    byRoad[name].seconds += ride.summary?.durationSec || 0;
    seconds += ride.summary?.durationSec || 0;
  }
  await log(api, admin, 'Opened Later', '—', 'Read, logged');
  return send(res, 200, {
    health: {
      lastWebhook: lastPay[0]?.createdAt || null,
      lastRide: lastRide[0]?.summary?.startedAt || null,
      backups: 'The free database plan has no backups.',
    },
    errors: errors.map((row) => ({ when: row.createdAt, kind: row.kind, where: row.where, version: row.version, status: row.status || 'Open', count: row.count || 1 })),
    feedback: feedback.map((row) => ({ when: row.createdAt, kind: row.kind, player: row.playerCode || row.email || '—', note: row.note, status: row.status || 'Open' })),
    roads: Object.values(byRoad).sort((a, b) => b.rides - a.rides).slice(0, 12),
    typicalSec: rides.length ? Math.round(seconds / rides.length) : 0,
    banner: settings?.banner || '',
    newsletter: { total: news[0]?.total || 0, confirmed: news[0]?.confirmed || 0 },
    careerNote: 'Career month is still saved in the browser, so Career stops stay incomplete until Career is synced.',
  });
}

async function launch(res, api, admin) {
  const { db, send } = api;
  const reviewers = await db.collection('users').find({ 'grant.kind': 'reviewer' }).toArray();
  await log(api, admin, 'Opened launch', '—', 'Read, logged');
  return send(res, 200, {
    price: '€4.99 a month or €49 a year until 1 May 2027, for every new rider.',
    reviewers: reviewers.map((user) => ({ code: user.code, name: user.name, email: user.email, until: user.grant?.until })),
  });
}

async function countRange(db, start, end, grain) {
  const events = await db.collection('events').find({ createdAt: { $gte: start, $lt: end } }).toArray();
  const users = await db.collection('users').find({ createdAt: { $gte: start, $lt: end } }).toArray();
  const rides = await db.collection('rides').find({ 'summary.startedAt': { $gte: start.toISOString(), $lt: end.toISOString() } }, { projection: { userId: 1, summary: 1 } }).toArray();
  const labels = bucketLabels(start, end, grain);
  const visitLine = labels.map(() => 0);
  const signLine = labels.map(() => 0);
  for (const event of events.filter((row) => row.kind === 'visit')) visitLine[bucketIndex(event.createdAt, start, grain, labels.length)] += 1;
  for (const user of users) signLine[bucketIndex(user.createdAt, start, grain, labels.length)] += 1;
  const trainerUsers = new Set(rides.map((ride) => String(ride.userId)));
  return {
    visits: visitLine.reduce((a, b) => a + b, 0),
    signups: users.length,
    trainer: trainerUsers.size,
    active: trainerUsers.size,
    cancel: events.filter((row) => row.kind === 'cancel').length,
    labels,
    visitLine,
    signLine,
  };
}

function rangeSpec(range) {
  const end = new Date();
  const start = new Date(end);
  if (range === '1') {
    start.setHours(0, 0, 0, 0);
    return { name: 'Today', grain: 'hour', start, end, prevStart: new Date(start.getTime() - 24 * 60 * 60 * 1000) };
  }
  const days = { 7: 7, 30: 30, 90: 90, 180: 180, 365: 365 }[range];
  if (days) {
    start.setDate(start.getDate() - days);
    return { name: `Last ${days} days`, grain: days <= 30 ? 'day' : 'week', start, end, prevStart: new Date(start.getTime() - days * 24 * 60 * 60 * 1000) };
  }
  if (range === 'year') {
    start.setMonth(0, 1);
    start.setHours(0, 0, 0, 0);
    return { name: 'This year', grain: 'day', start, end, prevStart: null };
  }
  return { name: 'All time', grain: 'week', start: new Date('2026-01-01T00:00:00.000Z'), end, prevStart: null };
}

function bucketLabels(start, end, grain) {
  const labels = [];
  const cursor = new Date(start);
  if (grain === 'hour') {
    for (let h = 0; h < 24; h += 4) labels.push(String(h).padStart(2, '0'));
    return labels;
  }
  while (cursor < end && labels.length < 60) {
    labels.push(localDay(cursor));
    cursor.setDate(cursor.getDate() + (grain === 'week' ? 7 : 1));
  }
  return labels.length ? labels : [localDay(start)];
}

function localDay(date) {
  return `${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function bucketIndex(date, start, grain, length) {
  const t = new Date(date).getTime() - start.getTime();
  const size = grain === 'hour' ? 4 * 60 * 60 * 1000 : grain === 'week' ? 7 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
  return Math.max(0, Math.min(length - 1, Math.floor(t / size)));
}

async function ensureCodes(db) {
  const missing = await db.collection('users').find({ $or: [{ code: { $exists: false } }, { code: '' }] }).limit(200).toArray();
  for (const user of missing) {
    for (let i = 0; i < 5; i++) {
      const code = makePlayerCode();
      try {
        await db.collection('users').updateOne({ _id: user._id, $or: [{ code: { $exists: false } }, { code: '' }] }, { $set: { code } });
        break;
      } catch (err) {
        if (!(err && err.code === 11000)) throw err;
      }
    }
  }
}

async function findPlayer(db, key) {
  await ensureCodes(db);
  const code = normalizePlayerCode(key);
  if (code) return db.collection('users').findOne({ code });
  if (ObjectId.isValid(key)) return db.collection('users').findOne({ _id: new ObjectId(key) });
  return db.collection('users').findOne({ email: String(key).trim().toLowerCase() });
}

async function rideCountMap(db, ids) {
  const rows = await db.collection('rides').aggregate([{ $match: { userId: { $in: ids } } }, { $group: { _id: '$userId', n: { $sum: 1 } } }]).toArray();
  return new Map(rows.map((row) => [String(row._id), row.n]));
}

function playerRow(user, rides) {
  return {
    id: user.code || String(user._id),
    code: user.code || '',
    name: user.name,
    email: user.email,
    signed: user.createdAt,
    seen: user.lastSeenAt || user.updatedAt || user.createdAt,
    plan: planOf(user),
    rides,
    disabled: Boolean(user.disabled),
  };
}

function playerDetail(user, rides) {
  const hours = rides.reduce((sum, ride) => sum + (ride.summary?.durationSec || 0), 0) / 3600;
  const km = rides.reduce((sum, ride) => sum + (ride.summary?.distanceM || 0), 0) / 1000;
  return {
    ...playerRow(user, rides.length),
    signin: user.googleId ? (user.passwordHash ? 'Password and Google' : 'Google') : 'Password',
    billing: user.stripe?.billingCountry || 'Not collected',
    browser: user.lastBrowser || 'Not stored yet',
    ftp: user.profile?.ftp ?? null,
    weight: user.profile?.weightKg ?? user.profile?.weight ?? null,
    height: user.profile?.heightCm ?? user.profile?.height ?? null,
    hours: Math.round(hours * 10) / 10,
    km: Math.round(km),
    premium: hasPremium(user),
    why: whyPremium(user),
    grant: user.grant || null,
    stripe: user.stripe ? { status: user.stripe.status || '', plan: user.stripe.plan || '', currentPeriodEnd: user.stripe.currentPeriodEnd || null, customerId: user.stripe.customerId || '' } : null,
    note: user.note || '',
    career: 'Career is still saved in the browser, so Career progress is unknown.',
    rides: rides.map(rideRow),
  };
}

function rideRow(ride) {
  const summary = ride.summary || {};
  return {
    id: ride.rideId,
    when: summary.startedAt,
    mode: summary.mode,
    road: summary.routeName || summary.title || '',
    time: summary.durationSec || 0,
    km: Math.round(((summary.distanceM || 0) / 1000) * 10) / 10,
    w: summary.avgPower || 0,
    corrections: ride.corrections || [],
  };
}

function publicAccount(user) {
  return { code: user.code, email: user.email, name: user.name, createdAt: user.createdAt, signin: user.googleId ? 'Google' : 'Password' };
}

function paymentRow(row) {
  return {
    id: row.eventId,
    when: row.createdAt,
    event: row.type,
    player: row.playerCode || row.email || '—',
    amount: row.amount || '—',
    state: row.state,
    warn: Boolean(row.warn),
    bad: Boolean(row.bad),
    todo: todoFor(row.state),
  };
}

function todoFor(state) {
  if (state === 'Signature or timeout') return 'Open Stripe webhook deliveries. See whether the event arrived and whether Premium was written. Then check again. Grant only if the player paid and Premium is missing. Do not edit Stripe fields.';
  if (state === 'Check Stripe') return 'Open the dispute in Stripe. Stripe and Link handle it. Do not refund from this page. After it closes, check whether Premium should stay.';
  if (state === 'Needs a grant or a link') return 'Match the player, then give a payment-fix grant.';
  if (state === 'Retrying') return 'Stripe retries the card. Premium stays on for the grace period.';
  return '';
}

function planOf(user) {
  if (user.disabled) return 'Disabled';
  if (user.stripe?.status === 'past_due') return 'Past due';
  if (user.stripe?.status === 'trialing') return 'Trial';
  if (hasPremium(user)) return 'Premium';
  return 'Free';
}

function whyPremium(user) {
  if (user.disabled) return 'No. The account is disabled.';
  if (user.grant?.until && new Date(user.grant.until) > new Date()) return `Yes. Grant: ${user.grant.kind} until ${day(user.grant.until)}.`;
  if (user.stripe?.status) return `${hasPremium(user) ? 'Yes' : 'No'}. Stripe status ${user.stripe.status}.`;
  if (user.premiumGrant?.active) return 'Yes. Old hand grant.';
  return 'No. No Stripe subscription and no grant.';
}

function monthRevenue(users) {
  const monthly = users.filter((user) => user.stripe?.plan === 'monthly' && hasPremium(user)).length;
  const yearly = users.filter((user) => user.stripe?.plan === 'yearly' && hasPremium(user)).length;
  return { monthly, yearly, total: (monthly * 4.99 + yearly * 49).toFixed(2) };
}

function cleanAdminSample(sample) {
  return { t: sample.t, power: sample.power, cadence: sample.cadence, speed: sample.speed, distance: sample.distance, altitude: sample.altitude, grade: sample.grade };
}

async function log(api, admin, action, player, detail) {
  await api.db.collection('admin_log').insertOne({
    at: new Date(),
    who: admin.email || 'owner',
    action,
    player,
    detail,
  });
}

function who(user) {
  return `${user.code || user._id} · ${user.name}`;
}

function day(value) {
  return new Date(value).toISOString().slice(0, 10);
}

function escapeRx(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function sign(id, secret) {
  return `${id}.${createHmac('sha256', secret).update(id).digest('hex')}`;
}

function readAdminSessionId(req, readCookie, secret) {
  const value = readCookie(req.headers.cookie, COOKIE);
  if (!value || !secret) return null;
  const dot = value.lastIndexOf('.');
  if (dot < 1) return null;
  const id = value.slice(0, dot);
  const sig = value.slice(dot + 1);
  const expected = createHmac('sha256', secret).update(id).digest('hex');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return id;
}

function setAdminCookie(res, token, production) {
  const secure = production ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${COOKIE}=${encodeURIComponent(token)}; HttpOnly; Path=/; Max-Age=${IDLE_MS / 1000}; SameSite=Lax${secure}`);
}

function clearAdminCookie(res, production) {
  const secure = production ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${COOKIE}=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax${secure}`);
}
