// For tests that pick a scheme: every scheme was checked today, so they do not start failing 60 days after the real check.
import * as store from '../server/core/store.js';
import { istDay } from '../server/core/time.js';
import { SCHEMES } from '../public/js/shared/schemes.js';
export default () => store.setKeep('saathi:schemes', JSON.stringify({ rev: 0, items: Object.fromEntries(SCHEMES.map(s => [s.id, { checkedOn: istDay() }])), log: [] }));
