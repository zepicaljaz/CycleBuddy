// Free Premium accounts, given by hand: `npm run premium -- add <email>`, `remove <email>` or `list`.
// The account must exist already. It works on the database of MONGODB_URI and MONGODB_DB (from the
// shell or .env) and prints that database's name first, never its address.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MongoClient } from 'mongodb';
import { grantPremium } from './premium.js';

const envFile = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

const [what, email] = process.argv.slice(2);
const uri = process.env.MONGODB_URI?.trim();
const dbName = process.env.MONGODB_DB || 'cyclebuddy';
if (!uri || !(what === 'list' || ((what === 'add' || what === 'remove') && email))) {
  console.error(uri ? 'Use: npm run premium -- add <email> | remove <email> | list' : 'MONGODB_URI is not configured.');
  process.exit(1);
}
const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10_000 });
try {
  await client.connect();
  const db = client.db(dbName);
  console.log(`Database: ${dbName}`);
  if (what === 'list') {
    const users = await db.collection('users').find({ 'premiumGrant.active': true }, { projection: { email: 1 } }).toArray();
    console.log(users.length ? users.map((user) => user.email).join('\n') : 'Nobody has a free Premium account.');
  } else if (await grantPremium(db, email, what === 'add')) {
    console.log(what === 'add' ? 'Done: this account has Premium, with no payment and no end date.' : 'Done: this account no longer has free Premium.');
  } else {
    console.error('No account has that email. It has to sign up first.');
    process.exitCode = 1;
  }
} catch (err) {
  console.error('The database could not be reached:', err instanceof Error ? err.name : 'unknown error');
  process.exitCode = 1;
} finally {
  await client.close();
}
