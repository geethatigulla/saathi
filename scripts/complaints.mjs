// Lists complaints for the grievance officer. Uses the same storage settings as the app (.env or the shell).
//   node --env-file=.env scripts/complaints.mjs
import * as store from '../lib/store.js';
const items = (await store.list('saathi:complaints')).map(s => JSON.parse(s));
if (!items.length) console.log('No complaints.');
for (const c of items) console.log(`${c.ref}  ${c.at}  stage=${c.stage || '-'}  contact=${c.contact || '-'}\n  ${c.text}\n`);
