import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.STORE = 'memory';
const { handler } = await import('../src/handler.mjs');
const { scoreCase, recommendChannel, weatherRisk } = await import('../src/scoring.mjs');
const { buildBatches, planRoute, orderStops } = await import('../src/batches.mjs');
const { keywordIntake } = await import('../src/triage.mjs');
const { seedCases, DISTRICTS } = await import('../src/seed.mjs');

const PIN = { coordinator: '2580', agent: '4826', volunteer: '' };

const call = async (method, path, body, role = 'coordinator', query = {}, pin = PIN[role]) => {
  const r = await handler({
    rawPath: path,
    queryStringParameters: query,
    headers: { 'x-demo-role': role, 'x-demo-pin': pin, 'x-lang': 'te' },
    body: body ? JSON.stringify(body) : undefined,
    requestContext: { http: { method } },
  });
  return { status: r.statusCode, body: JSON.parse(r.body) };
};

test('seed: 7 districts, 26 seniors, every senior on the map', () => {
  const cases = seedCases();
  assert.equal(DISTRICTS.length, 7);
  assert.equal(cases.length, 26);
  assert.ok(cases.every((c) => Array.isArray(c.location) && c.location.length === 2));
  assert.ok(cases.some((c) => c.lang === 'te') && cases.some((c) => c.lang === 'ta'));
  assert.ok(cases.filter((c) => c.assignedChannel === 'doorstep').every((c) => /^\d{4}$/.test(c.safetyCode)));
});

test('weather risk: cold in the North, heat and heavy rain in the South', () => {
  assert.deepEqual(weatherRisk({ minTempC: 3, maxTempC: 18, rainMm: 0 }), { hazard: 'cold', value: 3, pts: 25 });
  assert.equal(weatherRisk({ minTempC: 29, maxTempC: 45, rainMm: 0 }).hazard, 'heat');
  assert.equal(weatherRisk({ minTempC: 29, maxTempC: 45, rainMm: 0 }).pts, 25);
  assert.equal(weatherRisk({ minTempC: 23, maxTempC: 29, rainMm: 80 }).hazard, 'rain');
  assert.equal(weatherRisk({ minTempC: 18, maxTempC: 30, rainMm: 0 }).pts, 0);
});

test('score explains every point with a key and caps at 100', () => {
  const s = scoreCase(
    { age: 92, livingAlone: true, widow: true, biometricStatus: 'failed', phoneType: 'keypad', mobility: 'housebound', pensionStoppedOn: '2000-01-01', history: [{ event: 'missed' }, { event: 'missed' }] },
    { minTempC: 3, maxTempC: 15 },
  );
  assert.equal(s.total, 100);
  assert.equal(s.band, 'critical');
  assert.ok(s.parts.every((p) => p.pts > 0 && p.key));
  assert.ok(s.parts.some((p) => p.key === 'cold' && p.v === 3));
  assert.ok(s.parts.every((p) => ['need', 'time', 'travel'].includes(p.f)));
  assert.equal(s.factors.travel, 25);
});

test('mobility outweighs age: housebound 65 ranks above an 85-year-old with family help', () => {
  const d = { minTempC: 12, maxTempC: 25 };
  const young = scoreCase({ age: 65, mobility: 'housebound', phoneType: 'keypad', biometricStatus: 'not_tried' }, d);
  const old = scoreCase({ age: 85, mobility: 'can_travel', phoneType: 'family', biometricStatus: 'worked' }, d);
  assert.ok(young.total > old.total, `${young.total} vs ${old.total}`);
});

test('channel: housebound -> doorstep, smartphone -> face auth, otherwise midday slot', () => {
  assert.equal(recommendChannel({ mobility: 'housebound', phoneType: 'own' }).channel, 'doorstep');
  assert.equal(recommendChannel({ mobility: 'can_travel', phoneType: 'family', biometricStatus: 'failed' }).channel, 'face');
  assert.equal(recommendChannel({ mobility: 'can_travel', phoneType: 'keypad', age: 72, livingAlone: false }).channel, 'midday');
  assert.equal(recommendChannel({ mobility: 'can_travel', phoneType: 'keypad', age: 85 }).channel, 'doorstep');
});

test('route: nearest-neighbour order, km saved, fits the 11:30-14:30 window', () => {
  const hub = [17.39, 78.47];
  const stops = [
    { caseId: 'a', location: [17.45, 78.47] },
    { caseId: 'b', location: [17.40, 78.47] },
    { caseId: 'c', location: [17.42, 78.47] },
  ];
  const ordered = orderStops(hub, stops);
  assert.deepEqual(ordered.map((s) => s.caseId), ['b', 'c', 'a']);
  const plan = planRoute(hub, ordered);
  assert.ok(plan.savedKm > 0);
  assert.ok(plan.withinWindow);
  assert.equal(plan.stops[0].slot >= '11:30', true);
});

test('batches: max 6 stops per round, most urgent first', () => {
  const cases = Array.from({ length: 8 }, (_, i) => ({
    id: `PS-${i}`, name: `P${i}`, age: 80, district: 'lucknow', wardPin: '226004', location: [26.83 + i * 0.001, 80.92],
    assignedChannel: 'doorstep', status: 'dispatched', score: { total: 50 + i, band: 'high' },
  }));
  const b = buildBatches(cases, [{ id: 'lucknow', code: 'LKO', hub: [26.85, 80.94] }], []);
  assert.equal(b.length, 2);
  assert.equal(b[0].stops.length, 6);
  assert.ok(b[0].stops.some((s) => s.score === 57));
});

test('spoken intake: keywords in Telugu, Hindi and English', () => {
  const te = keywordIntake('నా పెన్షన్ ఆగిపోయింది, నేను ఒంటరిగా ఉంటాను, నడవలేను');
  assert.ok(te.pensionStopped && te.livingAlone && te.housebound);
  const hi = keywordIntake('मेरी पेंशन रुक गई है, अंगूठा नहीं लगा');
  assert.ok(hi.pensionStopped && hi.fingerprintFailed);
  assert.equal(keywordIntake('My pension stopped, I am 84 and a widow').age, 84);
});

test('api: PIN sign-in, privacy guard, safety code, missed visit, audit trail', async () => {
  assert.equal((await call('POST', '/api/reset', null, 'coordinator', {}, '0000')).status, 401);
  assert.equal((await call('POST', '/api/reset')).status, 200);
  assert.equal((await call('POST', '/api/auth/check', { role: 'agent', pin: '1111' })).status, 401);
  assert.equal((await call('POST', '/api/auth/check', { role: 'agent', pin: '4826' })).status, 200);

  const q = await call('GET', '/api/cases');
  assert.equal(q.body.cases.length, 26);
  assert.equal(q.body.districts.length, 7);
  const id = q.body.cases[0].id;

  // volunteers cannot dispatch; Aadhaar-like numbers and OTPs are refused
  assert.equal((await call('PATCH', `/api/cases/${id}`, { action: 'assign', channel: 'doorstep' }, 'volunteer')).status, 403);
  const leak = await call('PATCH', `/api/cases/${id}`, { action: 'note', text: 'aadhaar 2345 6789 0123' }, 'volunteer');
  assert.equal(leak.status, 422);
  assert.equal(leak.body.code, 'PRIVACY_AADHAAR');
  assert.equal((await call('PATCH', `/api/cases/${id}`, { action: 'note', text: 'OTP is 482913' }, 'volunteer')).body.code, 'PRIVACY_OTP');

  // a Telugu keypad call lands near the top of the queue
  const ivr = await call('POST', '/api/ivr', {
    option: 2, lang: 'te', name: 'Lakshmi Narayana', age: 83, district: 'warangal', wardPin: '506002',
    livingAlone: true, fingerprintFailed: true, pensionStopped: true, housebound: true, callbackPhone: '98XXXX7001',
  }, 'volunteer');
  assert.equal(ivr.status, 201);
  assert.ok(ivr.body.rank <= 14, `rank ${ivr.body.rank}`);
  const newId = ivr.body.case.id;
  assert.equal(ivr.body.case.lang, 'te');

  // coordinator dispatches: a safety code is issued and only the coordinator sees it
  const assigned = await call('PATCH', `/api/cases/${newId}`, { action: 'assign', channel: 'doorstep' });
  assert.equal(assigned.status, 200);
  const code = assigned.body.case.safetyCode;
  assert.match(code, /^\d{4}$/);
  const agentView = (await call('GET', '/api/cases', null, 'agent')).body.cases.find((c) => c.id === newId);
  assert.equal(agentView.safetyCode, undefined);

  // agent claims the round; a wrong code is refused and logged, the right one verifies
  const batches = (await call('GET', '/api/batches')).body.batches;
  const mine = batches.find((b) => b.stops.some((s) => s.caseId === newId));
  assert.ok(mine && mine.routeKm > 0 && mine.withinWindow);
  assert.equal((await call('POST', `/api/batches/${mine.id}/claim`, { agent: 'Postman Ravi' }, 'agent', {}, '9999')).status, 401);
  assert.equal((await call('POST', `/api/batches/${mine.id}/claim`, { agent: 'Postman Ravi' }, 'agent')).status, 200);
  const wrong = await call('PATCH', `/api/cases/${newId}`, { action: 'verify', safetyCode: code === '1234' ? '4321' : '1234' }, 'agent');
  assert.equal(wrong.body.code, 'BAD_CODE');
  const ok = await call('PATCH', `/api/cases/${newId}`, { action: 'verify', safetyCode: code }, 'agent');
  assert.equal(ok.status, 200);
  const events = ok.body.case.history.map((h) => h.event);
  for (const e of ['ivr_call', 'assigned', 'claimed', 'code_failed', 'code_matched', 'verified']) assert.ok(events.includes(e), e);
  assert.ok(ok.body.case.history.every((h) => h.at && h.role));

  // a missed visit goes back into the queue as a priority retry
  const other = mine.stops.find((s) => s.caseId !== newId);
  if (other) {
    const missed = await call('PATCH', `/api/cases/${other.caseId}`, { action: 'missed', reason: 'not_home' }, 'agent');
    assert.equal(missed.body.plan, 'next_day');
    assert.equal(missed.body.case.status, 'dispatched');
    assert.equal(missed.body.case.priorityRetry, true);
  }

  // template briefing when Bedrock is not configured
  const br = await call('POST', `/api/cases/${newId}/briefing`, { lang: 'te' });
  assert.equal(br.body.briefing.source, 'template');

  // spoken intake endpoint
  const parsed = await call('POST', '/api/intake/parse', { text: 'నా పెన్షన్ ఆగిపోయింది', lang: 'te' }, 'volunteer');
  assert.equal(parsed.body.flags.pensionStopped, true);

  const h = await call('GET', '/api/health');
  assert.equal(h.body.store, 'memory');
  assert.equal(h.body.platform, 'local');
});

test('voice-parse: a Telugu sentence becomes a case with flags, district and an SMS safety code', async () => {
  const r = await call('POST', '/api/voice-parse', {
    text: 'నా పెన్షన్ ఆగిపోయింది, నేను ఒంటరిగా ఉంటున్నాను, వేలిముద్ర పడలేదు. మేము వరంగల్ లో ఉంటాము',
    lang: 'te',
    name: 'Lakshmi',
    age: 81,
    district: 'hyderabad',
    wardPin: '500002',
  }, 'volunteer');
  assert.equal(r.status, 201);
  assert.equal(r.body.fields.livingAlone, true);
  assert.equal(r.body.fields.fingerprintFailed, true);
  assert.equal(r.body.fields.pensionStopped, true);
  assert.equal(r.body.fields.districtId, 'warangal');
  assert.equal(r.body.case.district, 'warangal');
  assert.equal(r.body.case.intakeChannel, 'voice');
  assert.match(r.body.smsCode, /^\d{4}$/);
  assert.equal(r.body.case.safetyCode, undefined, 'volunteers never see the code');
  assert.ok(r.body.rank >= 1);
});

test('voice-parse refuses Aadhaar-like numbers before any AI call', async () => {
  const r = await call('POST', '/api/voice-parse', { text: 'my aadhaar is 1234 5678 9012', lang: 'en', name: 'X Y', age: 80, district: 'lucknow' }, 'volunteer');
  assert.equal(r.status, 422);
  assert.equal(r.body.code, 'PRIVACY_AADHAAR');
});

test('tts without a Sarvam key falls back honestly; health reports the voice setup', async () => {
  const t = await call('POST', '/api/tts', { text: 'నమస్తే', lang: 'te' });
  assert.equal(t.status, 200);
  assert.equal(t.body.ok, false);
  assert.equal(t.body.fallback, true);
  const h = await call('GET', '/api/health');
  assert.equal(h.body.tts, 'browser');
  assert.equal(h.body.stt, 'browser');
  assert.deepEqual(h.body.ttsLangs, []);
});

test('ivr call returns the caller SMS safety code', async () => {
  const r = await call('POST', '/api/ivr', { option: 2, name: 'Ramesh', age: 84, district: 'lucknow', wardPin: '226004', lang: 'hi', callbackPhone: '9000000001', housebound: true }, 'volunteer');
  assert.equal(r.status, 201);
  assert.match(r.body.smsCode, /^\d{4}$/);
});

test('lifecycle: generated, accepted and payment restored are separate steps', async () => {
  const list = (await call('GET', '/api/cases')).body;
  const before = list.stats.pensionsRestored;
  const acc0 = list.stats.certificatesAccepted;
  const c = list.cases.find((x) => x.assignedChannel === 'pending');
  await call('PATCH', `/api/cases/${c.id}`, { action: 'assign', channel: 'face' });
  const early = await call('PATCH', `/api/cases/${c.id}`, { action: 'outcome', result: 'accepted' });
  assert.equal(early.status, 409, 'no outcome before a certificate exists');
  const done = await call('PATCH', `/api/cases/${c.id}`, { action: 'confirm' });
  assert.equal(done.body.case.certificate, 'pending');
  assert.equal((await call('GET', '/api/cases')).body.stats.pensionsRestored, before, 'generated is not restored');
  const ok = await call('PATCH', `/api/cases/${c.id}`, { action: 'outcome', result: 'accepted' });
  assert.equal(ok.body.case.certificate, 'accepted');
  const mid = (await call('GET', '/api/cases')).body.stats;
  assert.equal(mid.certificatesAccepted, acc0 + 1);
  assert.equal(mid.pensionsRestored, before, 'accepted is not yet paid');
  const paid = await call('PATCH', `/api/cases/${c.id}`, { action: 'payment', status: 'restored' });
  assert.equal(paid.body.case.payment.status, 'restored');
  assert.equal((await call('GET', '/api/cases')).body.stats.pensionsRestored, before + 1);
  const agent = await call('PATCH', `/api/cases/${c.id}`, { action: 'outcome', result: 'rejected' }, 'agent');
  assert.equal(agent.status, 403);
});

test('rejected certificate goes back to the queue as an escalation', async () => {
  const c = (await call('GET', '/api/cases')).body.cases.find((x) => x.assignedChannel === 'pending');
  await call('PATCH', `/api/cases/${c.id}`, { action: 'assign', channel: 'midday' });
  await call('PATCH', `/api/cases/${c.id}`, { action: 'confirm' });
  const r = await call('PATCH', `/api/cases/${c.id}`, { action: 'outcome', result: 'rejected' });
  assert.equal(r.body.case.certificate, 'rejected');
  assert.equal(r.body.case.escalated, true);
  assert.equal(r.body.case.status, 'guidance');
});

test('priority review needs a reason, moves the score and is audited', async () => {
  const c = (await call('GET', '/api/cases')).body.cases.at(-1);
  const bad = await call('PATCH', `/api/cases/${c.id}`, { action: 'review', delta: 10 });
  assert.equal(bad.status, 400);
  await call('PATCH', `/api/cases/${c.id}`, { action: 'review', delta: 10, reason: 'field_report' });
  const after = (await call('GET', '/api/cases')).body.cases.find((x) => x.id === c.id);
  assert.equal(after.score.total, Math.min(100, c.score.total + 10));
  assert.equal(after.score.review.reason, 'field_report');
  assert.ok(after.history.some((h) => h.event === 'reviewed'));
});

test('cancelling a visit voids the old safety code', async () => {
  const c = (await call('GET', '/api/cases')).body.cases.find((x) => x.assignedChannel === 'doorstep' && x.status === 'dispatched');
  const r = await call('PATCH', `/api/cases/${c.id}`, { action: 'cancelVisit' });
  assert.equal(r.status, 200);
  assert.notEqual(r.body.case.safetyCode, c.safetyCode);
  const stats = (await call('GET', '/api/cases')).body.stats;
  assert.ok(stats.overdue >= 1, 'the seeded 57-hour request is past its deadline');
});

test('scam check: OTP and remote-app messages are scams, a plain credit SMS is not, nothing stored', async () => {
  const before = (await call('GET', '/api/cases')).body.cases.length;
  const otp = await call('POST', '/api/scamcheck', { text: 'Your pension will be blocked in 2 hours. Share OTP 482913 now' });
  assert.equal(otp.body.verdict, 'scam');
  assert.ok(otp.body.flags.includes('otp'));
  const app = await call('POST', '/api/scamcheck', { text: 'Install AnyDesk to update your life certificate' });
  assert.equal(app.body.verdict, 'scam');
  const ok = await call('POST', '/api/scamcheck', { text: 'Your December pension has been credited to your account.' });
  assert.equal(ok.body.verdict, 'no_flags');
  assert.equal((await call('GET', '/api/cases')).body.cases.length, before);
});

test('family tracking link: works without login, shows no IDs, forged links fail, agents never get it', async () => {
  const c = (await call('GET', '/api/cases')).body.cases.find((x) => x.assignedChannel === 'doorstep');
  assert.ok(c.trackToken.startsWith(`${c.id}.`));
  const r = await call('GET', `/api/track/${c.trackToken}`, null, 'volunteer');
  assert.equal(r.status, 200);
  const shown = JSON.stringify(r.body);
  for (const secret of [c.safetyCode, c.callbackPhone, c.wardPin, c.name]) assert.ok(!shown.includes(secret), `leaks ${secret}`);
  assert.equal(r.body.track.stages[0].key, 'requested');
  assert.equal((await call('GET', `/api/track/${c.id}.AAAAAAAAAAAA`, null, 'volunteer')).status, 404);
  const agent = (await call('GET', '/api/cases', null, 'agent')).body.cases;
  assert.ok(agent.every((x) => !x.trackToken));
});

test('winter wellness: a "no" at the door opens a referral that a volunteer can resolve', async () => {
  const [b] = (await call('GET', '/api/batches')).body.batches.filter((x) => !x.claimedBy);
  await call('POST', `/api/batches/${b.id}/claim`, { agent: 'Test Postman' }, 'agent');
  const s = b.stops[0];
  const code = (await call('GET', '/api/cases')).body.cases.find((x) => x.id === s.caseId).safetyCode;
  const v = await call('PATCH', `/api/cases/${s.caseId}`, { action: 'verify', safetyCode: code, wellness: { warm: false, meds: true } }, 'agent');
  assert.equal(v.body.case.wellness.status, 'open');
  const stats = (await call('GET', '/api/cases')).body.stats;
  assert.ok(stats.wellnessOpen >= 1);
  assert.equal((await call('PATCH', `/api/cases/${s.caseId}`, { action: 'wellnessResolve' }, 'agent')).status, 403);
  const done = await call('PATCH', `/api/cases/${s.caseId}`, { action: 'wellnessResolve', note: 'Blanket delivered' }, 'volunteer');
  assert.equal(done.body.case.wellness.status, 'resolved');
  assert.ok(done.body.case.history.some((h) => h.event === 'wellness_resolved'));
});

test('metrics: first-attempt rate, fallback rate and hours to acceptance come from real events', async () => {
  const s = (await call('GET', '/api/cases')).body.stats;
  assert.equal(typeof s.firstAttemptRate, 'number');
  assert.ok(s.fallbackOf >= s.fallbackSaved);
  assert.ok(s.avgHoursToAccepted > 0);
});

test('planner: 200 requests, 30 visits, everyone gets a decision with reasons', async () => {
  const r = await call('POST', '/api/planner', { district: 'lucknow', agents: 5, perAgent: 6, requests: 200 });
  assert.equal(r.status, 200);
  const p = r.body;
  assert.equal(p.simulated, true);
  assert.equal(p.people.length, 200);
  assert.equal(p.summary.allocated, Math.min(30, p.summary.needDoorstep));
  assert.equal(p.rounds.reduce((s, x) => s + x.visits, 0), p.summary.allocated);
  assert.ok(p.people.every((x) => ['allocated', 'alternative', 'waiting', 'escalated'].includes(x.decision)));
  assert.ok(p.people.filter((x) => x.decision === 'alternative').every((x) => x.need !== 'doorstep'));
  // Nobody left waiting outranks someone who got a visit.
  const lowestIn = Math.min(...p.people.filter((x) => x.decision === 'allocated').map((x) => x.score.total));
  assert.ok(p.people.filter((x) => ['waiting', 'escalated'].includes(x.decision)).every((x) => x.score.total <= lowestIn));
  assert.ok(p.people.filter((x) => x.decision === 'escalated').every((x) => x.escalation));
  const more = (await call('POST', '/api/planner', { district: 'lucknow', agents: 8, perAgent: 6, requests: 200 })).body;
  assert.ok(more.summary.allocated >= p.summary.allocated);
});
