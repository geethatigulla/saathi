// Numbers that are not on the menu, and answers with no words in them, are asked again and never saved. Run with: npm test
process.env.SAATHI_STORE = 'memory';
import test from 'node:test';
import assert from 'node:assert/strict';
const { handle, newState } = await import('../../server/bot/bot.js');
await (await import('../fresh-schemes.js')).default();

const at = (step, profile = {}, lang = 'en') => { const st = newState('sim:menu', null); Object.assign(st, { step: 'q:' + step, lang, consentAt: 'now' }); Object.assign(st.profile, profile); return st; };
const say = (st, text) => handle(st, { kind: 'text', text }, { baseUrl: 'https://saathi.test' });

test('a number that is not on the business list is asked again, not saved as a business', async () => {
  for (const text of ['22', '10', '0', '22.', '೨೨', '२२', 'twenty two', '👍👍', '??']) {
    const st = at('activity'), before = st.profile.activity, { out } = await say(st, text);
    assert.equal(st.step, 'q:activity', text); assert.equal(st.profile.activity, before, text); assert.ok(!st.askSector, text);
    assert.equal(out.at(-1).rows.length, 9, text);
  }
  const { out } = await say(at('activity'), '22');
  assert.equal(out[0].text, 'Please send a number from 1 to 9.');
});
test('a number on the list works in any script, with a bracket, or said in words', async () => {
  for (const text of ['2', '2)', '2.', '೨', '२', '౨', 'two', 'ಎರಡು']) { const st = at('activity'); await say(st, text); assert.equal(st.profile.activityId, 'dairy', text); assert.equal(st.step, 'q:stage', text); }
});
test('a business typed in words is still taken', async () => {
  for (const text of ['Goat farming', '2 wheeler garage', 'ಮೀನುಗಾರಿಕೆ']) { const st = at('activity'); await say(st, text); assert.equal(st.profile.activity, text); assert.equal(st.step, 'q:sector'); }
});
test('a number past the end of a list is not matched to a hidden id', async () => {
  const st = at('bank'), before = st.profile.bankAccountMonths, { out } = await say(st, '9');
  assert.equal(st.step, 'q:bank'); assert.equal(st.profile.bankAccountMonths, before); assert.equal(out[0].text, 'Please send a number from 1 to 4.');
});
test('a name, village, purpose or typed district needs words', async () => {
  for (const [step, profile, ok] of [['name', {}, 'Shiva'], ['villageName', { state: 'KA', place: 'Kolar' }, 'Vemgal'], ['purpose', {}, '2 sewing machines'], ['place', { state: null }, 'Pune']]) {
    const st = at(step, profile), { out } = await say(st, '22');
    assert.equal(st.step, 'q:' + step); assert.equal(out.length, 1);
    await say(st, ok); assert.notEqual(st.step, 'q:' + step, ok);
  }
});
