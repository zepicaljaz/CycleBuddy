import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MongoClient } from 'mongodb';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hashPassword } from './security.js';
import { newTotpSecret, totpCode } from './totp.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = 19_000 + Math.floor(Math.random() * 1000);
const base = `http://127.0.0.1:${port}`;
let mongo;
let server;
let log = '';
let secret = '';

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  const uri = mongo.getUri();
  const client = new MongoClient(uri);
  await client.connect();
  const db = client.db('cyclebuddy-admin-test');
  secret = newTotpSecret();
  await db.collection('users').insertOne({
    email: 'owner@example.test',
    name: 'Owner',
    passwordHash: await hashPassword('owner-password-1'),
    admin: { enabled: true, totpSecret: secret, totpConfirmedAt: new Date() },
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  await db.collection('users').insertOne({
    email: 'rider@example.test',
    name: 'Rider',
    passwordHash: await hashPassword('rider-password-1'),
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  await client.close();

  server = spawn(process.execPath, ['server/index.js'], {
    cwd: root,
    env: {
      ...process.env,
      NODE_ENV: 'test',
      PORT: String(port),
      MONGODB_URI: uri,
      MONGODB_DB: 'cyclebuddy-admin-test',
      SESSION_SECRET: randomBytes(32).toString('hex'),
    },
  });
  server.stdout.on('data', (chunk) => (log += chunk));
  server.stderr.on('data', (chunk) => (log += chunk));
  const ready = Date.now() + 30_000;
  while (!/MongoDB: connected/.test(log) || !/CycleBuddy API on/.test(log)) {
    if (Date.now() > ready || server.exitCode !== null) throw new Error(`The server did not start:\n${log}`);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}, 60_000);

afterAll(async () => {
  server?.kill('SIGTERM');
  await mongo?.stop();
});

function client() {
  let cookie = '';
  return async (method, url, body) => {
    const res = await fetch(base + url, {
      method,
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.getSetCookie?.() || [];
    for (const item of set) {
      const pair = item.split(';')[0];
      if (pair.startsWith('cb_admin=')) cookie = pair;
    }
    return { status: res.status, body: await res.json().catch(() => ({})) };
  };
}

describe('admin', () => {
  it('rejects a normal account and lets the owner in with a code', async () => {
    const guest = client();
    expect((await guest('GET', '/api/admin/players')).status).toBe(401);

    const owner = client();
    const bad = await owner('POST', '/api/admin/login', { email: 'owner@example.test', password: 'owner-password-1', code: '000000' });
    expect(bad.status).toBe(401);

    const ok = await owner('POST', '/api/admin/login', { email: 'owner@example.test', password: 'owner-password-1', code: totpCode(secret) });
    expect(ok.status).toBe(200);
    const players = await owner('GET', '/api/admin/players');
    expect(players.status).toBe(200);
    expect(players.body.players.some((row) => row.email === 'rider@example.test')).toBe(true);
    expect(players.body.players.find((row) => row.email === 'rider@example.test').code).toMatch(/^CB-/);

    const rider = players.body.players.find((row) => row.email === 'rider@example.test');
    const grant = await owner('POST', `/api/admin/players/${rider.code}/grant`, { until: '2027-05-01', kind: 'reviewer', reason: 'Review account' });
    expect(grant.status).toBe(200);
    const profile = await owner('GET', `/api/admin/players/${rider.code}`);
    expect(profile.body.player.premium).toBe(true);
    expect(JSON.stringify(profile.body)).not.toMatch(/heartRate|passwordHash|totpSecret/);

    const logRows = await owner('GET', '/api/admin/log');
    expect(logRows.body.log.some((row) => row.action === 'Grant Premium')).toBe(true);
  });
});
