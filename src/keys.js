// A personal key is "<seat>-<version>-<signature>". The signature can only be made with
// the server's secret, so strangers are turned away without touching the game.
export const KEY_COOKIE = 'seat_key';

const encoder = new TextEncoder();

async function hmac(secret, usage) {
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    [usage],
  );
}

const message = (seat, version) => encoder.encode(`seat:${seat}:${version}`);

export async function makeKey(secret, seat, version) {
  const sig = await crypto.subtle.sign('HMAC', await hmac(secret, 'sign'), message(seat, version));
  const b64 = btoa(String.fromCharCode(...new Uint8Array(sig)));
  return `${seat}-${version}-${b64.replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')}`;
}

/** Returns { seat, version } for a genuine key, otherwise null. */
export async function verifyKey(secret, key) {
  const m = typeof key === 'string' && /^([0-7])-([1-9]\d{0,5})-([\w-]{43})$/.exec(key);
  if (!m) return null;
  const [, seat, version, b64] = m;
  let sig;
  try {
    sig = Uint8Array.from(atob(b64.replaceAll('-', '+').replaceAll('_', '/')), (c) =>
      c.charCodeAt(0),
    );
  } catch {
    return null;
  }
  const ok = await crypto.subtle.verify(
    'HMAC',
    await hmac(secret, 'verify'),
    sig,
    message(seat, version),
  );
  return ok ? { seat: Number(seat), version: Number(version) } : null;
}

export function readCookie(request) {
  for (const part of (request.headers.get('cookie') ?? '').split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === KEY_COOKIE) return rest.join('=');
  }
  return null;
}
