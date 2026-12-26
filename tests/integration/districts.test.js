// A district must match however it was typed: villages and officers were typed by hand before the admin page had a list,
// and a bank whose district was spelled another way was never offered.
import { test } from 'node:test';
import assert from 'node:assert/strict';
process.env.SAATHI_STORE = 'memory';
const store = await import('../../server/core/store.js');
const P = await import('../../server/portal/portal.js');
const { DISTRICTS, knownDistrict } = await import('../../public/js/shared/districts.js');

const officer = (phone, org, districts, more = {}) => P.saveOfficial({ role: 'bank', phone, name: 'Officer', org, state: 'KA', districts, password: 'test-pass-1', ...more });
/** Puts back a district as it was typed before there was a list. */
const typedBefore = async (key, change) => { const old = await store.get(key); assert.ok(old, key); await store.setKeep(key, JSON.stringify({ ...JSON.parse(old), ...change })); };

test('older names, short forms and spellings are the district in the list', () => {
  for (const [state, typed, name] of [['KA', 'bengaluru urban', 'Bengaluru Urban'], ['KA', 'Bangalore', 'Bengaluru Urban'], ['KA', ' BANGALORE  RURAL ', 'Bengaluru North (Rural)'], ['KA', 'Mysore District', 'Mysuru'],
    ['KA', 'Bijapur', 'Vijayapura'], ['AP', 'Kadapa', 'YSR Kadapa'], ['AP', 'Anantapur', 'Ananthapuramu'], ['TG', 'Rangareddy', 'Ranga Reddy'], ['TG', 'Warangal Urban', 'Hanumakonda']]) assert.equal(knownDistrict(state, typed), name, typed);
  for (const [state, names] of Object.entries(DISTRICTS)) for (const n of names) assert.equal(knownDistrict(state, n), n, 'no earlier name takes over a district of today');
  for (const [state, typed] of [['KA', 'Kurnool'], ['KA', ''], ['KA', 'Bangalor Xyz'], ['XX', 'Mandya']]) assert.equal(knownDistrict(state, typed), null, typed);
});

test('a new bank is offered in a village, whichever way either district was saved', async () => {
  const v = await P.addVillage({ state: 'KA', district: 'Bangalore', name: 'Testpura' });
  assert.equal(v.district, 'Bengaluru Urban', 'saved by its name in the list');
  await officer('9811111101', 'Listed Bank', ['Bengaluru Urban']); await officer('9811111102', 'State Bank', '');
  await officer('9811111103', 'Mysuru Bank', ['Mysuru']); await officer('9811111104', 'Old Bank', ['Bengaluru Urban']);
  await officer('9811111105', 'Andhra Bank', '', { state: 'AP' });
  await typedBefore('saathi:off:9811111104', { districts: ['bangalore'] });
  const want = ['Listed Bank', 'Old Bank', 'State Bank'];
  assert.deepEqual(await P.banksFor(await P.getVillage(v.id)), want);
  await typedBefore(`saathi:village:${v.id}`, { district: 'BANGALORE urban' });
  assert.deepEqual(await P.banksFor(await P.getVillage(v.id)), want, 'and a village typed another way');
  assert.equal((await P.listVillages()).find(x => x.id === v.id).district, 'Bengaluru Urban');
  assert.deepEqual((await P.listOfficials()).find(o => o.org === 'Old Bank').districts, ['Bengaluru Urban'], 'the admin page can tick it');
});

test('a district that is not in the state is refused, and never becomes the whole state', async () => {
  await assert.rejects(P.addVillage({ state: 'KA', district: 'Kurnool', name: 'Wrong' }), /not a district of Karnataka/);
  await assert.rejects(officer('9811111106', 'Wrong Bank', ['Mandya', 'Nowhere']), /"Nowhere" is not a district/);
  await assert.rejects(officer('9811111103', 'Mysuru Bank', undefined, { state: 'AP' }), /"Mysuru" is not a district of Andhra Pradesh/, 'a new state needs new districts');
  await typedBefore('saathi:off:9811111103', { districts: ['Nowhere'] });
  const v = await P.addVillage({ state: 'KA', district: 'Mysuru', name: 'Elsewhere' });
  assert.ok(!(await P.banksFor(v)).includes('Mysuru Bank'), 'an unknown name covers nothing');
});
