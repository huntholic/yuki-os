// Lab PIN: PBKDF2-SHA-256 with a random salt. The PIN itself is never stored.
// Honest limit: this protects the lab's screen from a casual look; anyone with the browser's dev tools can reset it.

const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const unhex = h => Uint8Array.from(h.match(/../g), x => parseInt(x, 16));
export const ITER = 210000;

export const validPin = p => typeof p === 'string' && /^\d{4,8}$/.test(p);

async function derive(pin, salt, iter) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, key, 256));
}

export async function makePin(pin, iter = ITER) {
  if (!validPin(pin)) throw new Error('Use 4 to 8 digits');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { salt: hex(salt), hash: await derive(pin, salt, iter), iter };
}

export async function checkPin(pin, rec) {
  if (!rec || !validPin(pin)) return false;
  const h = await derive(pin, unhex(rec.salt), rec.iter);
  let diff = 0; for (let i = 0; i < h.length; i++) diff |= h.charCodeAt(i) ^ rec.hash.charCodeAt(i);
  return diff === 0;
}

/** SHA-256 of a Blob/ArrayBuffer → hex (used by Yuki Care to find duplicates). */
export async function sha256(data) {
  const buf = data instanceof ArrayBuffer ? data : await data.arrayBuffer();
  return hex(await crypto.subtle.digest('SHA-256', buf));
}
