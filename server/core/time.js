// Times written into files and histories, in Indian time wherever the server runs (Vercel's clock is UTC).
const IST = { timeZone: 'Asia/Kolkata' };
export const istStamp = (d = new Date()) => d.toLocaleString('en-IN', IST);
export const istShort = (d = new Date()) => d.toLocaleString('en-IN', { ...IST, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export const istDate = d => new Date(d).toLocaleDateString('en-IN', { ...IST, day: 'numeric', month: 'short' });
/** Today in India as YYYY-MM-DD. */
export const istDay = (d = new Date()) => new Date(d.getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);
