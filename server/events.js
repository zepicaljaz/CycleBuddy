// First-party funnel events and the public banner. No third-party tracker.

const KINDS = new Set(['visit', 'trainer', 'paywall']);

export async function handleEvents(req, res, db, send, readBody, currentUser) {
  if (req.method !== 'POST') return send(res, 405, { error: 'Not found.' });
  const body = await readBody(req, 2_000);
  const kind = String(body.kind ?? '');
  if (!KINDS.has(kind)) return send(res, 400, { error: 'That event is not recorded.' });
  const user = await currentUser(req);
  await db.collection('events').insertOne({
    kind,
    path: String(body.path ?? '').slice(0, 120),
    userId: user?._id || null,
    createdAt: new Date(),
  });
  return send(res, 200, { ok: true });
}

export async function handleBanner(req, res, db, send) {
  if (req.method !== 'GET') return send(res, 405, { error: 'Not found.' });
  const settings = db ? await db.collection('settings').findOne({ _id: 'site' }) : null;
  return send(res, 200, { banner: settings?.banner || '' });
}

export async function recordEvent(db, kind, userId = null, path = '') {
  if (!db) return;
  await db.collection('events').insertOne({ kind, path, userId, createdAt: new Date() });
}
