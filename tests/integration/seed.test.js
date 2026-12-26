// scripts/seed-demo.mjs: every login it makes sees its applications, whether or not the open demo village
// ("Try with sample data") was built first, the sample people come with documents and chats, and running it again adds nothing. In-memory store. Run with: npm test
process.env.SAATHI_STORE = 'memory';
Object.assign(process.env, {
  DEMO_OPERATOR_PHONE: '9800000101', DEMO_OPERATOR_PASSWORD: 'operator-pass', DEMO_BANK_PHONE: '9800000102', DEMO_BANK_PASSWORD: 'bank-pass-1',
  DEMO_GOVT_PHONE: '9800000103', DEMO_GOVT_PASSWORD: 'govt-pass-1', DEMO_OWNER_PHONE: '9800000104', DEMO_OWNER_PIN: '4321'
});
import test from 'node:test';
import assert from 'node:assert/strict';
const P = await import('../../server/portal/portal.js');

const E = process.env;
const officer = async (role, phone, password) => P.actorFor((await P.login(phone, password, role)).token);
const seed = run => import(`../../scripts/seed-demo.mjs?run=${run}`);   // a new query runs the script again
async function check(total = 9) {
  const op = await officer('operator', E.DEMO_OPERATOR_PHONE, E.DEMO_OPERATOR_PASSWORD);
  assert.equal(op.villages.length, 1);
  const village = await P.getVillage(op.villages[0]);
  assert.ok(!village.sample, 'its own village, not the open demo one');
  const apps = (await P.villageView(op, village.id)).apps.filter(a => a.sample);
  assert.equal(apps.length, 9);
  for (const a of apps) {
    assert.equal(a.docs.length > 0, a.stage !== 'interested', `${a.name}: documents once the questions are done`);
    const chat = await P.chatFor(op, a.id);
    assert.ok(chat.length > 10 && JSON.stringify(chat).includes(village.code), `${a.name}: a chat, with this village's code`);
  }

  const bank = await P.bankView(await officer('bank', E.DEMO_BANK_PHONE, E.DEMO_BANK_PASSWORD));
  assert.deepEqual(bank.apps.map(a => a.ref).sort(), ['SAMPLE-0001', 'SAMPLE-0007', 'SAMPLE-0009'], 'the three given to Canara Bank');
  const govt = await P.govtView(await officer('govt', E.DEMO_GOVT_PHONE, E.DEMO_GOVT_PASSWORD));
  assert.equal(govt.totals.total, total);
  const owner = await P.actorFor((await P.ownerLogin(E.DEMO_OWNER_PHONE, E.DEMO_OWNER_PIN)).token);
  assert.equal((await P.ownerView(owner)).apps.length, 1);
}

test('seed-demo: bank and government logins see the applications, even after the open demo was built', async () => {
  await P.demoLogin('operator');
  await seed(1);
  await check();
});

test('seed-demo: running it again adds no village and no sample, and keeps who was added by hand', async () => {
  const op = await officer('operator', E.DEMO_OPERATOR_PHONE, E.DEMO_OPERATOR_PASSWORD);
  await P.addApp(op, { villageId: op.villages[0], name: 'Walk In' });
  const before = (await P.listVillages()).length;
  await seed(2);
  assert.equal((await P.listVillages()).length, before);
  await check(10);
  assert.ok((await P.villageView(op, op.villages[0])).apps.some(a => a.name === 'Walk In'));
});
