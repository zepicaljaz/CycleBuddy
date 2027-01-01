// Public player IDs. Random, not sequential. Last character catches a typing mistake.
import { randomBytes } from 'node:crypto';

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export function makePlayerCode() {
  const bytes = randomBytes(7);
  let body = '';
  for (let i = 0; i < 7; i++) body += ALPHABET[bytes[i] % ALPHABET.length];
  return formatCode(body + checkChar(body));
}

export function validPlayerCode(code) {
  const raw = String(code ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '');
  if (!/^CB[0-9A-HJKMNP-TV-Z]{8}$/.test(raw)) return false;
  const body = raw.slice(2, 9);
  return checkChar(body) === raw[9];
}

export function normalizePlayerCode(code) {
  const raw = String(code ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '');
  if (!validPlayerCode(raw)) return '';
  return formatCode(raw.slice(2));
}

function formatCode(eight) {
  return `CB-${eight.slice(0, 4)}-${eight.slice(4)}`;
}

function checkChar(body) {
  let n = 0;
  for (const ch of body) n = (n * 33 + ALPHABET.indexOf(ch)) % ALPHABET.length;
  return ALPHABET[n];
}
