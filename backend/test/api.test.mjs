import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handler } from '../src/handler.mjs';
import { scoreCase, recommendChannel } from '../src/scoring.mjs';
import { buildBatches } from '../src/batches.mjs';

const call = async (method, path, body, role = 'coordinator', query = {}) => {
  const r = await handler({
    rawPath: path,
    queryStringParameters: query,
    headers: { 'x-demo-role': role },
    body: body ? JSON.stringify(body) : undefined,
    requestContext: { http: { method } },
  });
  return { status: r.statusCode, body: JSON.parse(r.body) };
};

test('score explains every point and caps at 100', () => {
  const s = scoreCase(
    { age: 92, livingAlone: true, widow: true, biometricStatus: 'Fingerprint failed', phoneType: 'Keypad', pensionStoppedOn: '2000-01-01' },
    { name: 'X', minTempC: 3 },
  );
  assert.equal(s.total, 100);
  assert.equal(s.band, 'Critical');
  assert.ok(s.parts.every((p) => p.pts > 0 && p.label));
});

test('channel: housebound -> doorstep, smartphone -> face auth, otherwise midday slot', () => {
  assert.equal(recommendChannel({ mobility: 'Housebound', phoneType: 'Own smartphone' }).channel, 'IPPB Doorstep');
  assert.equal(recommendChannel({ mobility: 'Can travel', phoneType: 'Family smartphone', biometricStatus: 'Fingerprint failed' }).channel, 'Caregiver Face Auth');
  assert.equal(recommendChannel({ mobility: 'Can travel', phoneType: 'Keypad', age: 72, livingAlone: false }).channel, 'Midday Bank Slot');
  assert.equal(recommendChannel({ mobility: 'Can travel', phoneType: 'Keypad', age: 85 }).channel, 'IPPB Doorstep');
});

test('batches: max 6 stops, grouped by pin, most urgent first, afternoon slots', () => {
  const cases = Array.from({ length: 8 }, (_, i) => ({
    id: `PS-${i}`, name: `P${i}`, age: 80, district: 'lucknow', wardPin: '226004',
    assignedChannel: 'IPPB Doorstep', status: 'Dispatched', score: { total: 50 + i, band: 'High' },
  }));
  const b = buildBatches(cases, [{ id: 'lucknow', code: 'LKO', name: 'Lucknow' }], []);
  assert.equal(b.length, 2);
  assert.equal(b[0].stops.length, 6);
  assert.equal(b[0].stops[0].score, 57);
  assert.equal(b[0].stops[0].slot, '11:30');
  assert.equal(b[0].stops[5].slot, '14:00');
});

test('api: queue, role guard, privacy guard, IVR intake, dispatch -> claim -> verify', async () => {
  await call('POST', '/api/reset');
  const q = await call('GET', '/api/cases');
  assert.equal(q.status, 200);
  assert.ok(q.body.cases.length >= 10);

  // volunteers cannot dispatch
  const id = q.body.cases[0].id;
  const denied = await call('PATCH', `/api/cases/${id}`, { action: 'assign', channel: 'IPPB Doorstep' }, 'volunteer');
  assert.equal(denied.status, 403);

  // Aadhaar-like numbers are refused
  const leak = await call('PATCH', `/api/cases/${id}`, { action: 'note', text: 'aadhaar 2345 6789 0123' }, 'volunteer');
  assert.equal(leak.status, 422);

  // keypad call lands in the queue
  const ivr = await call('POST', '/api/ivr', {
    option: 2, lang: 'hi', name: 'Test Devi', age: 86, district: 'lucknow', wardPin: '226004',
    widow: true, livingAlone: true, fingerprintFailed: true, pensionStopped: true, housebound: true, callbackPhone: '98XXXX9999',
  }, 'volunteer');
  assert.equal(ivr.status, 201);
  assert.ok(ivr.body.rank <= 3, `rank ${ivr.body.rank}`);
  const st = await call('GET', '/api/ivr/status', null, 'volunteer', { phone: '98XXXX9999' });
  assert.equal(st.body.case.id, ivr.body.case.id);

  // coordinator dispatches, agent claims the round and verifies
  const newId = ivr.body.case.id;
  assert.equal((await call('PATCH', `/api/cases/${newId}`, { action: 'assign', channel: 'IPPB Doorstep' })).status, 200);
  assert.equal((await call('PATCH', `/api/cases/${newId}`, { action: 'verify' }, 'agent')).status, 409);
  const batches = (await call('GET', '/api/batches')).body.batches;
  const mine = batches.find((b) => b.stops.some((s) => s.caseId === newId));
  assert.ok(mine);
  assert.equal((await call('POST', `/api/batches/${mine.id}/claim`, { agent: 'Postman Ravi' }, 'coordinator')).status, 403);
  assert.equal((await call('POST', `/api/batches/${mine.id}/claim`, { agent: 'Postman Ravi' }, 'agent')).status, 200);
  assert.equal((await call('PATCH', `/api/cases/${newId}`, { action: 'verify' }, 'agent')).status, 200);
  const after = await call('GET', '/api/cases');
  assert.equal(after.body.stats.pensionsRestored, 1);

  // briefing works without Bedrock (template) and contains no sensitive asks
  const br = await call('POST', `/api/cases/${newId}/briefing`);
  assert.equal(br.body.briefing.source, 'template');
  assert.ok(br.body.briefing.schemeChecklist.some((x) => /non-remarriage/i.test(x)));
});
