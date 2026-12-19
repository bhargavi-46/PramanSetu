// PramanSetu API: one Lambda behind an API Gateway HTTP API (route /api/{proxy+}).
// The same handler runs locally through dev-server.mjs.
import { store, storeMode } from './store.mjs';
import { scoreCase, recommendChannel } from './scoring.mjs';
import { aiBriefing, templateBriefing, aiMode } from './triage.mjs';
import { buildBatches, slotLabel } from './batches.mjs';
import { refreshDistricts } from './coldwave.mjs';
import { synthesize, ttsMode } from './tts.mjs';
import { DEC1 } from './seed.mjs';

// ---------- roles (demo role switcher; production would use Cognito groups) ----------
const ROLES = ['coordinator', 'volunteer', 'agent'];
const CAN = {
  refer: ['coordinator', 'volunteer'],
  escalate: ['volunteer', 'coordinator'],
  note: ROLES,
  assign: ['coordinator'],
  dispatch: ['coordinator'],
  claimBatch: ['agent'],
  verify: ['agent'],
  retry: ['agent'],
  reset: ['coordinator'],
  refresh: ['coordinator'],
};

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
const need = (role, action) => {
  if (!CAN[action].includes(role)) {
    const who = CAN[action].map((r) => ({ coordinator: 'District Coordinator', volunteer: 'Referral Volunteer', agent: 'Authorized Agent' })[r]);
    throw new HttpError(403, `Only ${who.join(' or ')} can do this.`);
  }
};

// ---------- privacy guard: refuse anything that looks like Aadhaar / OTP / PIN ----------
const SENSITIVE = [
  [/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/, 'This looks like an Aadhaar number. PramanSetu never stores Aadhaar numbers.'],
  [/\b(otp|pin)\b\D{0,12}\d{4,6}\b/i, 'This looks like an OTP or PIN. Never share these, not even with us.'],
  [/\b\d{9,18}\b/, 'This looks like a bank account or ID number. Please leave it out.'],
];
function guard(...texts) {
  for (const t of texts) {
    if (!t) continue;
    for (const [re, msg] of SENSITIVE) if (re.test(String(t))) throw new HttpError(422, msg);
  }
}

// ---------- helpers ----------
const json = (status, body) => ({
  statusCode: status,
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

async function enrichedCases() {
  const [cases, districts] = await Promise.all([store.listCases(), store.listDistricts()]);
  const dmap = Object.fromEntries(districts.map((d) => [d.id, d]));
  const now = Date.now();
  return {
    districts,
    cases: cases
      .map((c) => ({ ...c, score: scoreCase(c, dmap[c.district], now), recommendation: recommendChannel(c), districtName: dmap[c.district]?.name ?? c.district }))
      .sort((a, b) => b.score.total - a.score.total || a.createdAt.localeCompare(b.createdAt)),
  };
}

function stats(cases) {
  const open = cases.filter((c) => c.status !== 'Verified');
  return {
    critical: open.filter((c) => c.score.band === 'Critical').length,
    doorstepQueued: cases.filter((c) => c.assignedChannel === 'IPPB Doorstep' && ['Dispatched', 'Scheduled'].includes(c.status)).length,
    faceAuthDiverted: cases.filter((c) => c.assignedChannel === 'Caregiver Face Auth').length,
    pensionsRestored: cases.filter((c) => c.status === 'Verified').length,
    total: cases.length,
  };
}

let nextId = 0;
async function newId() {
  const cases = await store.listCases();
  const max = Math.max(1000, ...cases.map((c) => Number(c.id.split('-')[1]) || 0), nextId);
  nextId = max + 1;
  return `PS-${nextId}`;
}

const log = (c, role, text) => {
  c.history = [...(c.history ?? []), { at: new Date().toISOString(), role, text }];
};

function validateNewCase(b) {
  const name = String(b.name ?? '').trim();
  if (name.length < 2 || name.length > 60) throw new HttpError(400, 'Name is required (2–60 characters).');
  const age = Number(b.age);
  if (!Number.isInteger(age) || age < 50 || age > 115) throw new HttpError(400, 'Age must be between 50 and 115.');
  if (!['lucknow', 'kanpur', 'patna'].includes(b.district)) throw new HttpError(400, 'Choose a district.');
  if (!/^\d{6}$/.test(String(b.wardPin ?? ''))) throw new HttpError(400, 'Ward pin code must be 6 digits.');
  if (!b.consentConfirmed) throw new HttpError(400, 'The senior (or their family) must agree to the referral first.');
  guard(name, b.notes);
  return { name, age };
}

// ---------- routes ----------
async function route(method, path, body, query, role) {
  await store.ensureSeeded();

  if (method === 'GET' && path === '/api/health') {
    return json(200, { ok: true, store: storeMode, ai: aiMode, tts: ttsMode, region: process.env.AWS_REGION ?? 'local', model: process.env.BEDROCK_MODEL_ID ?? null });
  }

  if (method === 'GET' && path === '/api/cases') {
    const { cases, districts } = await enrichedCases();
    return json(200, { cases, districts, stats: stats(cases) });
  }

  if (method === 'POST' && path === '/api/cases') {
    need(role, 'refer');
    const { name, age } = validateNewCase(body);
    const c = {
      id: await newId(),
      name,
      age,
      district: body.district,
      wardPin: String(body.wardPin),
      category: body.category ?? 'State pensioner',
      widow: !!body.widow,
      livingAlone: !!body.livingAlone,
      phoneType: body.phoneType ?? 'Keypad',
      biometricStatus: body.biometricStatus ?? 'Not tried',
      mobility: body.mobility ?? 'Can travel with help',
      schemeRequiresNonRemarriage: !!body.widow,
      pensionStoppedOn: body.pensionStopped ? DEC1 : null,
      intakeChannel: role === 'volunteer' ? 'Volunteer referral' : 'Caregiver web',
      status: 'New',
      assignedChannel: 'Pending triage',
      consentConfirmed: true,
      notes: String(body.notes ?? '').slice(0, 500),
      callbackPhone: null,
      createdAt: new Date().toISOString(),
      history: [],
    };
    log(c, role, 'Referred with consent');
    await store.putCase(c);
    return json(201, { case: c });
  }

  let m;
  if ((m = path.match(/^\/api\/cases\/(PS-\d+)$/)) && method === 'PATCH') {
    const c = await store.getCase(m[1]);
    if (!c) throw new HttpError(404, 'Case not found');
    const a = body.action;
    switch (a) {
      case 'escalate':
        need(role, 'escalate');
        c.escalated = true;
        log(c, role, 'Escalated to District Coordinator');
        break;
      case 'note':
        need(role, 'note');
        guard(body.text);
        c.notes = String(body.text ?? '').slice(0, 500);
        log(c, role, 'Note updated');
        break;
      case 'assign': {
        need(role, 'assign');
        const ch = body.channel;
        if (!['IPPB Doorstep', 'Caregiver Face Auth', 'Midday Bank Slot'].includes(ch)) throw new HttpError(400, 'Unknown channel');
        c.assignedChannel = ch;
        c.status = ch === 'IPPB Doorstep' ? 'Dispatched' : 'Guidance sent';
        delete c.batchId;
        delete c.slot;
        log(c, role, ch === 'IPPB Doorstep' ? 'Queued for an authorized IPPB doorstep visit' : `Assigned: ${ch}`);
        break;
      }
      case 'verify':
        need(role, 'verify');
        if (c.assignedChannel !== 'IPPB Doorstep' || !c.batchId) throw new HttpError(409, 'Claim this visit\'s batch first.');
        c.status = 'Verified';
        c.verifiedAt = new Date().toISOString();
        log(c, role, 'Agent recorded: Digital Life Certificate generated on the authorized device');
        break;
      case 'retry':
        need(role, 'retry');
        c.status = 'Retry';
        c.biometricStatus = 'Fingerprint failed';
        log(c, role, 'Fingerprint failed at home; iris / face retry needed');
        break;
      default:
        throw new HttpError(400, 'Unknown action');
    }
    await store.putCase(c);
    return json(200, { case: c });
  }

  if ((m = path.match(/^\/api\/cases\/(PS-\d+)\/briefing$/)) && method === 'POST') {
    const { cases } = await enrichedCases();
    const c = cases.find((x) => x.id === m[1]);
    if (!c) throw new HttpError(404, 'Case not found');
    const briefing = await aiBriefing(c, c.recommendation, c.score, c.districtName);
    return json(200, { briefing });
  }

  // ----- Praman Saathi keypad IVR intake -----
  if (method === 'POST' && path === '/api/ivr') {
    const option = Number(body.option);
    if (![1, 2, 4].includes(option)) throw new HttpError(400, 'Unknown IVR option');
    const { name, age } = validateNewCase({ ...body, consentConfirmed: true });
    const c = {
      id: await newId(),
      name,
      age,
      district: body.district,
      wardPin: String(body.wardPin),
      category: body.widow ? 'Widow family pensioner' : age >= 80 ? 'Super senior 80+' : 'State pensioner',
      widow: !!body.widow,
      livingAlone: !!body.livingAlone,
      phoneType: 'Keypad',
      biometricStatus: body.fingerprintFailed ? 'Fingerprint failed' : 'Not tried',
      mobility: body.housebound ? 'Housebound' : 'Can travel with help',
      schemeRequiresNonRemarriage: !!body.widow,
      pensionStoppedOn: body.pensionStopped ? DEC1 : null,
      intakeChannel: 'Praman Saathi (keypad)',
      status: 'New',
      assignedChannel: 'Pending triage',
      consentConfirmed: true,
      wantsVolunteerCallback: option === 4,
      notes: option === 4 ? 'Asked for a volunteer callback' : option === 2 ? 'Asked for a doorstep visit' : 'Asked for life-certificate help',
      callbackPhone: body.callbackPhone ?? null,
      createdAt: new Date().toISOString(),
      history: [],
    };
    log(c, 'ivr', `Keypad call, option ${option} (${body.lang === 'hi' ? 'Hindi' : 'English'}); consent given by keypress`);
    await store.putCase(c);
    const { cases } = await enrichedCases();
    const rank = cases.findIndex((x) => x.id === c.id) + 1;
    const sms =
      body.lang === 'hi'
        ? `PramanSetu: ${name} जी, आपका अनुरोध ${c.id} दर्ज हो गया है। सुबह की ठंड में बैंक न जाएँ। हम दोपहर 11:30-2:30 के बीच संपर्क करेंगे। कोई OTP/PIN किसी को न बताएँ।`
        : `PramanSetu: ${name} ji, your request ${c.id} is registered. Do not go to the bank in the morning cold. We will contact you between 11:30 and 14:30. Never share any OTP/PIN.`;
    return json(201, { case: c, rank, sms });
  }

  if (method === 'GET' && path === '/api/ivr/status') {
    const phone = String(query.phone ?? '');
    const { cases } = await enrichedCases();
    const c = cases.filter((x) => x.callbackPhone && x.callbackPhone === phone).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    return json(200, { case: c ?? null });
  }

  // ----- doorstep afternoon rounds -----
  if (method === 'GET' && path === '/api/batches') {
    const [{ cases, districts }, claims] = await Promise.all([enrichedCases(), store.listClaims()]);
    return json(200, { batches: buildBatches(cases, districts, claims) });
  }

  if ((m = path.match(/^\/api\/batches\/([A-Z]+-\d{6}-[A-Z])\/claim$/)) && method === 'POST') {
    need(role, 'claimBatch');
    const [{ cases, districts }, claims] = await Promise.all([enrichedCases(), store.listClaims()]);
    const batch = buildBatches(cases, districts, claims).find((b) => b.id === m[1]);
    if (!batch) throw new HttpError(404, 'Batch not found');
    if (batch.claimedBy) throw new HttpError(409, `Already claimed by ${batch.claimedBy}`);
    const agent = String(body.agent ?? 'IPPB Postman').slice(0, 40);
    await store.putClaim({ id: batch.id, agent, claimedAt: new Date().toISOString() });
    for (const [i, s] of batch.stops.entries()) {
      const c = await store.getCase(s.caseId);
      c.batchId = batch.id;
      c.slot = s.slot ?? slotLabel(i);
      c.status = 'Scheduled';
      log(c, 'agent', `${agent} claimed round ${batch.id}, visit at ${c.slot}`);
      await store.putCase(c);
    }
    return json(200, { ok: true });
  }

  // ----- caregiver home-verify check (nothing stored) -----
  if (method === 'POST' && path === '/api/homecheck') {
    const profile = {
      name: String(body.name || 'your parent').slice(0, 40),
      age: Number(body.age) || 80,
      phoneType: body.phoneType,
      biometricStatus: body.biometricStatus,
      mobility: body.mobility,
      livingAlone: !!body.livingAlone,
      widow: !!body.widow,
      schemeRequiresNonRemarriage: !!body.widow,
      category: body.widow ? 'Widow family pensioner' : 'State pensioner',
      pensionStoppedOn: body.pensionStopped ? DEC1 : null,
      district: body.district ?? 'lucknow',
    };
    guard(profile.name);
    const districts = await store.listDistricts();
    const d = districts.find((x) => x.id === profile.district);
    const rec = recommendChannel(profile);
    const score = scoreCase(profile, d);
    const briefing = body.ai ? await aiBriefing(profile, rec, score, d?.name) : templateBriefing(profile, rec, score);
    return json(200, { recommendation: rec, score, briefing });
  }

  // ----- cold wave + demo controls -----
  if (method === 'POST' && path === '/api/districts/refresh') {
    need(role, 'refresh');
    return json(200, { results: await refreshDistricts() });
  }

  if (method === 'POST' && path === '/api/reset') {
    need(role, 'reset');
    await store.reset();
    return json(200, { ok: true });
  }

  if (method === 'POST' && path === '/api/tts') {
    const text = String(body.text ?? '');
    if (!text) throw new HttpError(400, 'text required');
    const audio = await synthesize(text, body.lang === 'hi' ? 'hi' : 'en');
    if (!audio) return json(501, { error: 'Polly not enabled here; use browser speech' });
    return json(200, { audio, format: 'mp3', voice: 'Kajal (Amazon Polly)' });
  }

  throw new HttpError(404, `No route for ${method} ${path}`);
}

export async function handler(event) {
  const method = event.requestContext?.http?.method ?? event.httpMethod ?? 'GET';
  if (method === 'OPTIONS') return { statusCode: 204, headers: {}, body: '' };
  const path = event.rawPath ?? event.path ?? '/';
  const headers = Object.fromEntries(Object.entries(event.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v]));
  const role = ROLES.includes(headers['x-demo-role']) ? headers['x-demo-role'] : 'volunteer';
  let body = {};
  try {
    const raw = event.isBase64Encoded ? Buffer.from(event.body ?? '', 'base64').toString() : event.body;
    body = raw ? JSON.parse(raw) : {};
  } catch {
    return json(400, { error: 'Body must be JSON' });
  }
  try {
    return await route(method, path, body, event.queryStringParameters ?? {}, role);
  } catch (e) {
    if (e instanceof HttpError) return json(e.status, { error: e.message });
    console.error(e);
    return json(500, { error: 'Something went wrong on our side.' });
  }
}
