// A personal key is "<seat>-<version>-<signature>". The signature can only be made with
// the server's secret, so strangers are turned away without touching the game.
export const KEY_COOKIE = 'seat_key';

const encoder = new TextEncoder();

export interface Pass {
  seat: number;
  /** Which of the seat's links this is. Replacing a link raises the number. */
  version: number;
}

async function hmac(secret: string, usage: 'sign' | 'verify') {
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    [usage],
  );
}

const message = (seat: number, version: number) => encoder.encode(`seat:${seat}:${version}`);

export async function makeKey(secret: string, seat: number, version: number): Promise<string> {
  const sig = await crypto.subtle.sign('HMAC', await hmac(secret, 'sign'), message(seat, version));
  const b64 = btoa(String.fromCharCode(...new Uint8Array(sig)));
  return `${seat}-${version}-${b64.replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')}`;
}

/** What a genuine key stands for, or null for anything else. */
export async function verifyKey(secret: string, key: unknown): Promise<Pass | null> {
  const m = typeof key === 'string' && /^([0-7])-([1-9]\d{0,5})-([\w-]{43})$/.exec(key);
  if (!m) return null;
  const [seat, version] = [Number(m[1]), Number(m[2])];
  const b64 = m[3];
  let sig: Uint8Array<ArrayBuffer>;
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
  return ok ? { seat, version } : null;
}
