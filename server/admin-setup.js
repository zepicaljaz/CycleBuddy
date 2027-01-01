// Enable the owner admin on one account. Prints the authenticator secret once.
// Usage: npm run admin -- enable <email>
// Uses MONGODB_URI and MONGODB_DB. Does not print those values.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MongoClient } from 'mongodb';
import { newTotpSecret, otpauthUrl } from './totp.js';
import { makePlayerCode } from './player-code.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
loadEnv(path.join(root, '.env'));

const [cmd, emailArg] = process.argv.slice(2);
const email = String(emailArg ?? '').trim().toLowerCase();

if (cmd !== 'enable' || !email) {
  console.log('Usage: npm run admin -- enable <email>');
  process.exit(1);
}

const uri = process.env.MONGODB_URI?.trim();
if (!uri) {
  console.log('MongoDB: not configured');
  process.exit(1);
}

const client = new MongoClient(uri);
await client.connect();
const db = client.db(process.env.MONGODB_DB || 'cyclebuddy');
const user = await db.collection('users').findOne({ email });
if (!user) {
  console.log('No account has that email.');
  await client.close();
  process.exit(1);
}
if (!user.passwordHash) {
  console.log('That account has no password. Set a password before enabling admin.');
  await client.close();
  process.exit(1);
}

const secret = newTotpSecret();
const set = {
  admin: { enabled: true, totpSecret: secret, totpConfirmedAt: new Date() },
  updatedAt: new Date(),
};
if (!user.code) set.code = makePlayerCode();
await db.collection('users').updateOne({ _id: user._id }, { $set: set });
await client.close();

console.log('Admin enabled for that email.');
console.log('Add this secret to an authenticator app, then sign in at /admin.html');
console.log(secret);
console.log(otpauthUrl(email, secret));
