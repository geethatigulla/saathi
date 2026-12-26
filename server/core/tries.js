// Wrong PINs and passwords. A try is counted before the PIN is looked at, in one step in the store, so many tries sent at
// the same moment cannot slip past the limit. Five wrong ones lock; a QR or an owner's login that keeps being locked is
// locked for longer each time, because a 4-digit PIN could otherwise be guessed in a few weeks.
import * as store from './store.js';

const MAX_TRIES = 5, DAY = 24 * 3600;
const kN = id => `saathi:tries:${id}`, kL = id => `saathi:locks:${id}`;
const WAIT = [[900, '15 minutes'], [3600, '1 hour'], [DAY, '24 hours']];
const step = n => WAIT[Math.min(Math.max(n, 1), WAIT.length) - 1];

/** Call before checking. -> { n } or { locked: '15 minutes' }: then refuse without checking. */
export async function takeTry(id) {
  const n = await store.incr(kN(id), DAY);
  return n > MAX_TRIES ? { locked: step(Number(await store.get(kL(id))) || 1)[1] } : { n };
}
/** The try was wrong. -> how long it is now locked, or null. Only one caller gets the lock, so it is told once. */
export async function wrongTry(id, n, { grow = true } = {}) {
  if (n !== MAX_TRIES) return null;
  const [sec, label] = step(grow ? await store.incr(kL(id), 7 * DAY) : 1);
  await store.expire(kN(id), sec);
  return label;
}
/** The try was right: earlier typing mistakes no longer count. */
export const rightTry = id => store.del(kN(id));
/** An admin gave a new password. */
export const clearTries = id => store.del(kN(id), kL(id));
