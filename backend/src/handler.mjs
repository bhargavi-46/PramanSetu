// PramanSetu API: one Lambda behind an API Gateway HTTP API (route /api/{proxy+}).
// The same handler runs on any Node host through dev-server.mjs (local, Render, ...).
import { store, storeMode } from './store.mjs';
import { scoreCase, recommendChannel, weatherRisk } from './scoring.mjs';
import { aiBriefing, aiMode, aiModel, aiStats, parseIntake } from './triage.mjs';
import { buildBatches } from './batches.mjs';
import { refreshDistricts } from './coldwave.mjs';
import { planDistrict } from './planner.mjs';
import { scamCheck } from './scam.mjs';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { synthesize, transcribe, ttsMode, ttsLangs, ttsModel, ttsSpeaker, ttsGuideSpeaker, sttMode, voiceStats } from './tts.mjs';
import { DEC1, DISTRICTS, DISTRICT_IDS, PINS as WARD_POINTS, pointFor, safetyCode } from './seed.mjs';

const LANGS = ['en', 'te', 'hi', 'ta', 'kn', 'bn', 'mr'];
const CHANNELS = ['doorstep', 'face', 'midday'];
const MISSED_REASONS = ['dry_finger', 'face_mismatch', 'not_home', 'low_light'];

// ---------- roles: demo sign-in with a badge PIN (production would use Cognito groups) ----------
const ROLES = ['coordinator', 'volunteer', 'agent'];
const PINS = {
  coordinator: process.env.COORDINATOR_PIN ?? '2580',
  agent: process.env.AGENT_PIN ?? '4826',
};
const CAN = {
  refer: ['coordinator', 'volunteer'],
  escalate: ['volunteer', 'coordinator'],
  note: ROLES,
  assign: ['coordinator'],
  confirm: ['coordinator'],
  outcome: ['coordinator'],
  payment: ['coordinator'],
  review: ['coordinator'],
  cancelVisit: ['coordinator'],
  claimBatch: ['agent'],
  verify: ['agent'],
  missed: ['agent'],
  wellness: ['volunteer', 'coordinator'],
  reset: ['coordinator'],
  refresh: ['coordinator'],
};

class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const need = (ctx, action) => {
  if (!CAN[action].includes(ctx.role)) throw new HttpError(403, 'FORBIDDEN', `Role ${ctx.role} cannot ${action}.`);
  if (PINS[ctx.role] && ctx.pin !== PINS[ctx.role]) throw new HttpError(401, 'PIN_REQUIRED', 'Sign in with your badge PIN first.');
};

// ---------- privacy guard: refuse anything that looks like Aadhaar / OTP / PIN / account ----------
const SENSITIVE = [
  [/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/, 'PRIVACY_AADHAAR', 'This looks like an Aadhaar number. PramanSetu never stores Aadhaar numbers.'],
  [/(otp|pin|ओटीपी|पिन|ఓటీపీ|పిన్|ஓடிபி|ಒಟಿಪಿ|ওটিপি)\D{0,12}\d{4,6}\b/i, 'PRIVACY_OTP', 'This looks like an OTP or PIN. Never share these, not even with us.'],
  [/\b\d{9,18}\b/, 'PRIVACY_ACCOUNT', 'This looks like a bank account or ID number. Please leave it out.'],
];
function guard(...texts) {
  for (const t of texts) {
    if (!t) continue;
    for (const [re, code, msg] of SENSITIVE) if (re.test(String(t))) throw new HttpError(422, code, msg);
  }
}

// ---------- helpers ----------
const json = (status, body) => ({
  statusCode: status,
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

const platform = process.env.AWS_LAMBDA_FUNCTION_NAME
  ? 'aws-lambda'
  : process.env.RENDER
    ? 'render'
    : process.env.VERCEL
      ? 'vercel'
      : 'local';

async function enrichedCases() {
  const [cases, districts] = await Promise.all([store.listCases(), store.listDistricts()]);
  const dmap = Object.fromEntries(districts.map((d) => [d.id, d]));
  const now = Date.now();
  return {
    districts: districts.map((d) => ({ ...d, risk: weatherRisk(d) })),
    cases: cases
      .map((c) => ({ ...c, score: scoreCase(c, dmap[c.district], now), recommendation: recommendChannel(c) }))
      .sort((a, b) => b.score.total - a.score.total || a.createdAt.localeCompare(b.createdAt)),
  };
}

// Safety codes belong to the senior (on their Trust Pass) and the coordinator who issued it.
// The agent must get the code from the senior at the door, so agents never receive it.
// Family members get a read-only tracking link. Agents never see it.
const visible = (c, role) => {
  if (role === 'coordinator') return { ...c, trackToken: trackToken(c.id) };
  const { safetyCode: _hidden, ...rest } = c;
  return role === 'agent' ? rest : { ...rest, trackToken: trackToken(c.id) };
};

// ---------- family tracking link: <case id>.<signature>, no login, no stored secret per case ----------
const TRACK_SECRET = process.env.TRACK_SECRET || 'pramansetu-demo-track-secret';
const sign = (id) => createHmac('sha256', TRACK_SECRET).update(id).digest('base64url').slice(0, 12);
export const trackToken = (id) => `${id}.${sign(id)}`;
function caseIdFromToken(token) {
  const [id, sig] = String(token).split('.');
  if (!/^PS-\d+$/.test(id ?? '') || !sig) return null;
  const a = Buffer.from(sig);
  const b = Buffer.from(sign(id));
  return a.length === b.length && timingSafeEqual(a, b) ? id : null;
}

const lastAt = (c, event) => c.history?.filter((h) => h.event === event).at(-1)?.at ?? null;

/** What a family member may see: first name, district, milestones and times. No IDs, no phone, no code. */
function familyView(c, district) {
  const door = c.assignedChannel === 'doorstep';
  const done = c.status === 'verified';
  const stages = door
    ? [
        { key: 'requested', at: c.createdAt },
        { key: 'postman', at: c.batchId ? lastAt(c, 'claimed') : done ? lastAt(c, 'claimed') ?? c.verifiedAt : null },
        { key: 'matched', at: done ? lastAt(c, 'code_matched') ?? c.verifiedAt : null },
        { key: 'submitted', at: done ? c.verifiedAt : null },
        { key: 'accepted', at: c.certificate === 'accepted' ? c.acceptedAt : null },
      ]
    : [
        { key: 'requested', at: c.createdAt },
        { key: 'path', at: c.assignedChannel !== 'pending' ? c.assignedAt ?? null : null },
        { key: 'submitted', at: done ? c.verifiedAt : null },
        { key: 'accepted', at: c.certificate === 'accepted' ? c.acceptedAt : null },
      ];
  const cold = district && typeof district.minTempC === 'number' && district.minTempC < COLD_WAVE_C;
  return {
    firstName: c.name.split(' ')[0],
    district: c.district,
    lang: c.lang,
    channel: c.assignedChannel,
    slot: c.status === 'scheduled' ? c.slot ?? null : null,
    window: door ? '11:30–14:30' : null,
    retry: !!c.priorityRetry && !done,
    rejected: c.certificate === 'rejected',
    stages,
    coldWave: cold ? { minTempC: district.minTempC, source: district.source, updatedAt: district.updatedAt ?? null } : null,
    payment: c.payment?.status ?? null,
    wellness: c.wellness?.status === 'open' ? 'open' : c.wellness?.status === 'resolved' ? 'resolved' : null,
  };
}
export const COLD_WAVE_C = 6;

function stats(cases) {
  const assignedTimes = cases.filter((c) => c.assignedAt).map((c) => Date.parse(c.assignedAt) - Date.parse(c.createdAt));
  return {
    total: cases.length,
    critical: cases.filter((c) => c.status !== 'verified' && c.score.band === 'critical').length,
    // Honest outcomes: a certificate only counts as done once the pension office accepts it.
    certificatesSubmitted: cases.filter((c) => c.status === 'verified').length,
    acceptancePending: cases.filter((c) => c.status === 'verified' && c.certificate !== 'accepted').length,
    rejected: cases.filter((c) => c.certificate === 'rejected').length,
    overdue: cases.filter((c) => overdue(c)).length,
    doorstepQueued: cases.filter((c) => c.assignedChannel === 'doorstep' && ['dispatched', 'scheduled'].includes(c.status)).length,
    faceAuth: cases.filter((c) => c.assignedChannel === 'face').length,
    midday: cases.filter((c) => c.assignedChannel === 'midday').length,
    awaitingTriage: cases.filter((c) => c.assignedChannel === 'pending').length,
    certificatesAccepted: cases.filter((c) => c.certificate === 'accepted').length,
    // Payment is tracked apart from the certificate: only a confirmed credit counts as restored.
    pensionsRestored: cases.filter((c) => c.payment?.status === 'restored').length,
    paymentPending: cases.filter((c) => c.certificate === 'accepted' && c.payment?.status !== 'restored').length,
    requests: cases.length,
    waiting: cases.filter((c) => c.status !== 'verified').length,
    appointments: cases.filter((c) => c.assignedChannel === 'doorstep' && c.status === 'scheduled').length,
    ...outcomeMetrics(cases),
    avgResponseMin: assignedTimes.length ? Math.round(assignedTimes.reduce((a, b) => a + b, 0) / assignedTimes.length / 60000) : null,
  };
}

// Operational metrics that measure service, not vanity: each one is a plain count or ratio.
const pct = (a, b) => (b ? Math.round((a / b) * 100) : null);
function outcomeMetrics(cases) {
  const done = cases.filter((c) => c.status === 'verified');
  const firstTry = done.filter((c) => !c.history?.some((h) => h.event === 'missed'));
  // Fingerprint failed at least once (on intake or at the door), yet the certificate was made by face or iris.
  const fpFailed = cases.filter((c) => c.biometricStatus === 'failed' || c.history?.some((h) => h.event === 'missed' && h.params?.reason === 'dry_finger'));
  const fpSaved = fpFailed.filter((c) => c.status === 'verified');
  const acc = cases.filter((c) => c.certificate === 'accepted' && c.acceptedAt);
  const hours = acc.map((c) => (Date.parse(c.acceptedAt) - Date.parse(c.createdAt)) / 3600_000);
  return {
    firstAttemptRate: pct(firstTry.length, done.length),
    firstAttemptOf: done.length,
    fallbackRate: pct(fpSaved.length, fpFailed.length),
    fallbackSaved: fpSaved.length,
    fallbackOf: fpFailed.length,
    avgHoursToAccepted: hours.length ? Math.round((hours.reduce((a, b) => a + b, 0) / hours.length) * 10) / 10 : null,
    missedVisits: cases.reduce((n, c) => n + (c.history?.filter((h) => h.event === 'missed').length ?? 0), 0),
    wellnessOpen: cases.filter((c) => c.wellness?.status === 'open').length,
    wellnessResolved: cases.filter((c) => c.wellness?.status === 'resolved').length,
  };
}

// A doorstep request nobody has claimed within this time is past its escalation deadline.
export const ESCALATE_AFTER_H = 48;
const overdue = (c, now = Date.now()) =>
  c.assignedChannel === 'doorstep' && c.status === 'dispatched' && !c.batchId && c.assignedAt && now - Date.parse(c.assignedAt) > ESCALATE_AFTER_H * 3600_000;

const PHONES = ['keypad', 'own', 'family', 'none'];
const PENSION = ['active', 'delayed', 'stopped', 'unknown'];
// Older clients send pensionStopped: true/false; newer ones say exactly what is happening.
const pensionStatusOf = (b) => oneOf(b.pensionStatus, PENSION, b.pensionStopped === false ? 'active' : b.pensionStopped ? 'stopped' : 'unknown');

const REVIEW_REASONS = ['field_report', 'medical', 'family_help', 'already_done', 'duplicate', 'other'];
const OUTCOMES = ['accepted', 'rejected'];

async function newId() {
  const cases = await store.listCases();
  const max = Math.max(1000, ...cases.map((c) => Number(c.id.split('-')[1]) || 0));
  return `PS-${max + 1}`;
}

const log = (c, ctx, event, params) => {
  const entry = { at: new Date().toISOString(), role: ctx.role, lang: ctx.lang, event };
  if (params) entry.params = params;
  if (ctx.agent && ctx.role === 'agent') entry.actor = ctx.agent;
  c.history = [...(c.history ?? []), entry];
};

async function locationFor(district, pin) {
  const cases = await store.listCases();
  const n = cases.filter((c) => c.wardPin === pin).length;
  const known = pointFor(pin, n);
  if (known) return known;
  const d = (await store.listDistricts()).find((x) => x.id === district);
  if (!d) return null;
  const angle = (n * 137.5 * Math.PI) / 180;
  return [Math.round((d.lat + 0.01 * Math.cos(angle)) * 1e5) / 1e5, Math.round((d.lon + 0.01 * Math.sin(angle)) * 1e5) / 1e5];
}

function validateNewCase(b) {
  const name = String(b.name ?? '').trim();
  if (name.length < 2 || name.length > 60) throw new HttpError(400, 'VALIDATION', 'Name is required (2–60 characters).');
  const age = Number(b.age);
  if (!Number.isInteger(age) || age < 50 || age > 115) throw new HttpError(400, 'VALIDATION', 'Age must be between 50 and 115.');
  if (!DISTRICT_IDS.includes(b.district)) throw new HttpError(400, 'VALIDATION', 'Choose a district.');
  if (!/^\d{6}$/.test(String(b.wardPin ?? ''))) throw new HttpError(400, 'VALIDATION', 'Ward pin code must be 6 digits.');
  if (!b.consentConfirmed) throw new HttpError(400, 'CONSENT', 'The senior (or their family) must agree to the referral first.');
  guard(name, b.notes);
  return { name, age };
}

const oneOf = (v, list, dflt) => (list.includes(v) ? v : dflt);

// The nearest known ward pin code to a district centre (used when a caller names a district).
function defaultPin(district) {
  const d = DISTRICTS.find((x) => x.id === district);
  const near = Object.entries(WARD_POINTS)
    .map(([pin, [la, lo]]) => [pin, Math.hypot(la - d.lat, lo - d.lon)])
    .sort((a, b) => a[1] - b[1])[0];
  return near?.[0] ?? '000000';
}

// A caller's own spoken or keypad request: create the case and its Trust Pass safety code.
// The code goes back to the caller once, as the SMS they receive; staff other than the
// coordinator never see it.
async function phoneIntake(body, ctx, voice, extraLog) {
  const c = await createCase(
    {
      ...body,
      consentConfirmed: true,
      phoneType: 'keypad',
      biometricStatus: body.fingerprintFailed ? 'failed' : 'not_tried',
      mobility: body.housebound ? 'housebound' : 'with_help',
      notes: '',
    },
    ctx,
    voice ? 'voice' : 'ivr',
  );
  c.safetyCode = safetyCode();
  c.wantsVolunteerCallback = body.option === 4;
  c.ivrOption = body.option;
  log(c, { ...ctx, role: 'ivr', lang: c.lang }, voice ? 'voice_call' : 'ivr_call', { option: body.option, ...extraLog });
  await store.putCase(c);
  const { cases } = await enrichedCases();
  const rank = cases.findIndex((x) => x.id === c.id) + 1;
  const full = cases.find((x) => x.id === c.id);
  return { case: visible(full, ctx.role), rank, smsCode: c.safetyCode };
}

async function createCase(body, ctx, intakeChannel) {
  const { name, age } = validateNewCase(body);
  const wardPin = String(body.wardPin);
  return {
    id: await newId(),
    name,
    age,
    district: body.district,
    wardPin,
    lang: oneOf(body.lang, LANGS, ctx.lang),
    category: oneOf(body.category, ['family', 'super', 'state', 'central', 'epfo'], body.widow ? 'family' : age >= 80 ? 'super' : 'state'),
    widow: !!body.widow,
    livingAlone: !!body.livingAlone,
    phoneType: oneOf(body.phoneType, PHONES, 'keypad'),
    biometricStatus: oneOf(body.biometricStatus, ['failed', 'not_tried', 'worked', 'face_failed'], 'not_tried'),
    mobility: oneOf(body.mobility, ['housebound', 'with_help', 'can_travel'], 'with_help'),
    schemeRequiresNonRemarriage: !!body.widow,
    pensionStatus: pensionStatusOf(body),
    pensionStoppedOn: ['stopped', 'delayed'].includes(pensionStatusOf(body)) ? DEC1 : null,
    intakeChannel,
    status: 'new',
    assignedChannel: 'pending',
    consentConfirmed: true,
    notes: String(body.notes ?? '').slice(0, 500),
    callbackPhone: body.callbackPhone ? String(body.callbackPhone).slice(0, 14) : null,
    location: await locationFor(body.district, wardPin),
    createdAt: new Date().toISOString(),
    history: [],
  };
}

// ---------- routes ----------
async function route(method, path, body, query, ctx) {
  await store.ensureSeeded();

  if (method === 'GET' && path === '/api/health') {
    const districts = await store.listDistricts();
    const live = districts.filter((d) => d.source === 'open-meteo' || d.source === 'met-no');
    return json(200, {
      ok: true,
      platform,
      region: process.env.AWS_REGION ?? null,
      store: storeMode,
      storeDurable: storeMode === 'dynamodb' || (storeMode === 'file' && platform === 'local'),
      ai: aiMode,
      model: aiModel,
      aiCalls: aiStats,
      tts: ttsMode,
      ttsLangs,
      ttsModel,
      ttsSpeaker,
      ttsGuideSpeaker,
      stt: sttMode,
      voiceCalls: voiceStats,
      weather: {
        source: live.length ? live[0].source : 'seed',
        live: live.length,
        total: districts.length,
        updatedAt: live.map((d) => d.updatedAt).sort().at(-1) ?? null,
      },
      time: new Date().toISOString(),
    });
  }

  if (method === 'POST' && path === '/api/auth/check') {
    const role = oneOf(body.role, ROLES, null);
    if (!role) throw new HttpError(400, 'VALIDATION', 'Unknown role');
    if (PINS[role] && String(body.pin ?? '') !== PINS[role]) throw new HttpError(401, 'BAD_PIN', 'Wrong badge PIN.');
    return json(200, { ok: true, role });
  }

  if (method === 'GET' && path === '/api/cases') {
    const { cases, districts } = await enrichedCases();
    return json(200, { cases: cases.map((c) => visible(c, ctx.role)), districts, stats: stats(cases) });
  }

  if (method === 'POST' && path === '/api/cases') {
    need(ctx, 'refer');
    const c = await createCase(body, ctx, ctx.role === 'volunteer' ? 'volunteer' : 'caregiver');
    log(c, ctx, 'referred');
    await store.putCase(c);
    return json(201, { case: visible(c, ctx.role) });
  }

  let m;
  if ((m = path.match(/^\/api\/cases\/(PS-\d+)$/)) && method === 'PATCH') {
    const c = await store.getCase(m[1]);
    if (!c) throw new HttpError(404, 'NOT_FOUND', 'Case not found');
    let extra = {};
    switch (body.action) {
      case 'escalate':
        need(ctx, 'escalate');
        c.escalated = true;
        log(c, ctx, 'escalated');
        break;
      case 'note':
        need(ctx, 'note');
        guard(body.text);
        c.notes = String(body.text ?? '').slice(0, 500);
        log(c, ctx, 'note');
        break;
      case 'assign': {
        need(ctx, 'assign');
        const ch = body.channel;
        if (!CHANNELS.includes(ch)) throw new HttpError(400, 'VALIDATION', 'Unknown channel');
        c.assignedChannel = ch;
        c.status = ch === 'doorstep' ? 'dispatched' : 'guidance';
        c.assignedAt ??= new Date().toISOString();
        delete c.batchId;
        delete c.slot;
        delete c.priorityRetry;
        if (ch === 'doorstep') c.safetyCode ??= safetyCode();
        log(c, ctx, 'assigned', { channel: ch });
        break;
      }
      case 'confirm':
        need(ctx, 'confirm');
        if (c.assignedChannel === 'doorstep' || c.assignedChannel === 'pending') {
          throw new HttpError(409, 'CONFIRM_DOORSTEP', 'Doorstep visits are confirmed by the agent with the safety code.');
        }
        c.status = 'verified';
        c.verifiedAt = new Date().toISOString();
        c.certificate = 'pending';
        log(c, ctx, 'confirmed', { channel: c.assignedChannel });
        break;
      // The pension office's answer, read from Jeevan Pramaan or the bank. Only "accepted"
      // counts as a restored pension; "rejected" goes back to the queue as an escalation.
      case 'outcome': {
        need(ctx, 'outcome');
        if (c.status !== 'verified') throw new HttpError(409, 'NOT_SUBMITTED', 'No certificate has been generated for this case yet.');
        const result = oneOf(body.result, OUTCOMES, null);
        if (!result) throw new HttpError(400, 'VALIDATION', 'Choose accepted or rejected.');
        if (result === 'accepted') {
          c.certificate = 'accepted';
          c.acceptedAt = new Date().toISOString();
        } else {
          c.certificate = 'rejected';
          c.escalated = true;
          c.status = c.assignedChannel === 'doorstep' ? 'dispatched' : 'guidance';
          c.priorityRetry = true;
          delete c.batchId;
          delete c.slot;
          if (c.assignedChannel === 'doorstep') c.safetyCode = safetyCode();
        }
        log(c, ctx, result);
        break;
      }
      // Pension payment, tracked apart from the certificate: recorded when the bank shows the credit.
      case 'payment': {
        need(ctx, 'payment');
        if (c.certificate !== 'accepted') throw new HttpError(409, 'NOT_ACCEPTED', 'The certificate must be accepted before the payment can be confirmed.');
        const st = oneOf(body.status, ['restored', 'still_stopped'], null);
        if (!st) throw new HttpError(400, 'VALIDATION', 'Choose restored or still stopped.');
        c.payment = { status: st, at: new Date().toISOString() };
        log(c, ctx, st === 'restored' ? 'payment_restored' : 'payment_still_stopped');
        break;
      }
      // Coordinator review: raise or lower the rank with a recorded reason (audited).
      case 'review': {
        need(ctx, 'review');
        const delta = Number(body.delta);
        if (![-20, -10, 0, 10, 20].includes(delta)) throw new HttpError(400, 'VALIDATION', 'Choose a priority change.');
        const reason = oneOf(body.reason, REVIEW_REASONS, null);
        if (delta !== 0 && !reason) throw new HttpError(400, 'VALIDATION', 'Choose a reason.');
        guard(body.note);
        if (delta === 0) delete c.review;
        else c.review = { delta, reason, note: String(body.note ?? '').slice(0, 200), at: new Date().toISOString() };
        log(c, ctx, 'reviewed', { delta, reason: reason ?? 'cleared' });
        break;
      }
      // Cancel a planned visit: the old safety code stops working and a new one is issued.
      case 'cancelVisit': {
        need(ctx, 'cancelVisit');
        if (c.assignedChannel !== 'doorstep' || c.status === 'verified') throw new HttpError(409, 'VALIDATION', 'Only planned doorstep visits can be cancelled.');
        c.status = 'dispatched';
        c.safetyCode = safetyCode();
        delete c.batchId;
        delete c.slot;
        log(c, ctx, 'visit_cancelled');
        break;
      }
      case 'verify': {
        need(ctx, 'verify');
        if (c.assignedChannel !== 'doorstep' || !c.batchId) throw new HttpError(409, 'CLAIM_FIRST', "Claim this visit's round first.");
        if (c.status === 'verified') throw new HttpError(409, 'ALREADY_DONE', 'Already verified.');
        const offline = body.offlineAt ? { offlineAt: String(body.offlineAt).slice(0, 30) } : undefined;
        if (String(body.safetyCode ?? '') !== c.safetyCode) {
          log(c, ctx, 'code_failed');
          await store.putCase(c);
          throw new HttpError(422, 'BAD_CODE', 'The safety code does not match the senior’s Trust Pass.');
        }
        log(c, ctx, 'code_matched');
        c.status = 'verified';
        c.verifiedAt = new Date().toISOString();
        c.certificate = 'pending';
        delete c.priorityRetry;
        log(c, ctx, 'verified', offline);
        // Winter wellness check at the door: a "no" opens a referral for volunteers / ASHA / blanket drives.
        if (body.wellness && typeof body.wellness === 'object') {
          const warm = body.wellness.warm === false ? false : body.wellness.warm === true ? true : null;
          const meds = body.wellness.meds === false ? false : body.wellness.meds === true ? true : null;
          const open = warm === false || meds === false;
          c.wellness = { warm, meds, status: open ? 'open' : 'ok', at: new Date().toISOString() };
          if (open) log(c, ctx, 'wellness_referral', { needs: [warm === false && 'warm', meds === false && 'meds'].filter(Boolean).join('+') });
        }
        break;
      }
      case 'missed': {
        need(ctx, 'missed');
        if (c.assignedChannel !== 'doorstep') throw new HttpError(409, 'VALIDATION', 'Only doorstep visits can be marked missed.');
        const reason = oneOf(body.reason, MISSED_REASONS, null);
        if (!reason) throw new HttpError(400, 'VALIDATION', 'Choose a reason.');
        const plan = reason === 'not_home' ? 'next_day' : 'iris_face';
        c.status = 'dispatched';
        c.priorityRetry = true;
        c.retryPlan = plan;
        c.missedReason = reason;
        if (reason !== 'not_home') c.biometricStatus = 'failed';
        delete c.batchId;
        delete c.slot;
        log(c, ctx, 'missed', { reason, plan });
        extra = { plan };
        break;
      }
      case 'wellnessResolve': {
        need(ctx, 'wellness');
        if (c.wellness?.status !== 'open') throw new HttpError(409, 'VALIDATION', 'No open wellness referral for this senior.');
        guard(body.note);
        c.wellness = { ...c.wellness, status: 'resolved', resolvedAt: new Date().toISOString(), resolvedNote: String(body.note ?? '').slice(0, 120) };
        log(c, ctx, 'wellness_resolved');
        break;
      }
      default:
        throw new HttpError(400, 'VALIDATION', 'Unknown action');
    }
    await store.putCase(c);
    return json(200, { case: visible(c, ctx.role), ...extra });
  }

  if ((m = path.match(/^\/api\/cases\/(PS-\d+)\/briefing$/)) && method === 'POST') {
    const { cases } = await enrichedCases();
    const c = cases.find((x) => x.id === m[1]);
    if (!c) throw new HttpError(404, 'NOT_FOUND', 'Case not found');
    const briefing = await aiBriefing(c, c.recommendation, c.score, c.district, oneOf(body.lang, LANGS, ctx.lang));
    return json(200, { briefing });
  }

  // ----- family tracking link (read-only, no login) -----
  if ((m = path.match(/^\/api\/track\/([A-Za-z0-9._-]{6,40})$/)) && method === 'GET') {
    const id = caseIdFromToken(m[1]);
    const c = id && (await store.getCase(id));
    if (!c) throw new HttpError(404, 'NOT_FOUND', 'This tracking link is not valid.');
    const d = (await store.listDistricts()).find((x) => x.id === c.district);
    return json(200, { track: familyView(c, d), time: new Date().toISOString() });
  }

  // ----- scam SMS / call checker: nothing is stored -----
  if (method === 'POST' && path === '/api/scamcheck') {
    const text = String(body.text ?? '').trim();
    if (text.length < 4) throw new HttpError(400, 'VALIDATION', 'Paste or say the message first.');
    return json(200, await scamCheck(text, oneOf(body.lang, LANGS, ctx.lang)));
  }

  // ----- Praman Saathi: keypad or voice call intake -----
  if (method === 'POST' && path === '/api/ivr') {
    const option = Number(body.option);
    if (![1, 2, 4].includes(option)) throw new HttpError(400, 'VALIDATION', 'Unknown IVR option');
    return json(201, await phoneIntake({ ...body, option }, ctx, !!body.voice));
  }

  // Speak naturally: one sentence in any of the 7 languages -> urgency fields -> a new case.
  if (method === 'POST' && path === '/api/voice-parse') {
    const text = String(body.text ?? '').trim().slice(0, 400);
    if (!text) throw new HttpError(400, 'VALIDATION', 'text required');
    guard(text);
    const lang = oneOf(body.lang, LANGS, ctx.lang);
    const parsed = await parseIntake(text, lang);
    const f = parsed.flags;
    const districtId = f.districtId && f.districtId !== body.district ? f.districtId : oneOf(body.district, DISTRICT_IDS, null);
    const fields = {
      livingAlone: f.livingAlone,
      fingerprintFailed: f.fingerprintFailed,
      housebound: f.housebound,
      pensionStopped: f.pensionStopped,
      widow: f.widow || !!body.widow,
      districtId,
    };
    if (body.create === false) return json(200, { source: parsed.source, fields, summary: parsed.summary ?? null });
    if (!districtId) throw new HttpError(400, 'VALIDATION', 'Choose a district.');
    const wardPin = districtId === body.district && /^\d{6}$/.test(String(body.wardPin ?? '')) ? String(body.wardPin) : defaultPin(districtId);
    const out = await phoneIntake(
      { ...body, ...fields, age: f.age ?? body.age, district: districtId, wardPin, lang, option: 2, pensionStopped: true },
      ctx,
      true,
      { parsedBy: parsed.source },
    );
    return json(201, { source: parsed.source, fields, summary: parsed.summary ?? null, ...out });
  }

  if (method === 'GET' && path === '/api/ivr/status') {
    const phone = String(query.phone ?? '');
    const { cases } = await enrichedCases();
    // The caller's own registered phone may hear their own safety code, like an SMS.
    const c = cases.filter((x) => x.callbackPhone && x.callbackPhone === phone).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    return json(200, { case: c ?? null });
  }

  if (method === 'POST' && path === '/api/intake/parse') {
    const text = String(body.text ?? '').slice(0, 400);
    if (!text.trim()) throw new HttpError(400, 'VALIDATION', 'text required');
    guard(text);
    return json(200, await parseIntake(text, oneOf(body.lang, LANGS, 'en')));
  }

  // ----- doorstep afternoon rounds -----
  if (method === 'GET' && path === '/api/batches') {
    const [{ cases, districts }, claims] = await Promise.all([enrichedCases(), store.listClaims()]);
    return json(200, { batches: buildBatches(cases, districts, claims) });
  }

  if ((m = path.match(/^\/api\/batches\/([A-Z]+-\d{6}-[A-Z])\/claim$/)) && method === 'POST') {
    need(ctx, 'claimBatch');
    const [{ cases, districts }, claims] = await Promise.all([enrichedCases(), store.listClaims()]);
    const batch = buildBatches(cases, districts, claims).find((b) => b.id === m[1]);
    if (!batch) throw new HttpError(404, 'NOT_FOUND', 'Round not found');
    if (batch.claimedBy) throw new HttpError(409, 'ALREADY_CLAIMED', `Already claimed by ${batch.claimedBy}`);
    const agent = String(body.agent ?? ctx.agent ?? 'IPPB Postman').slice(0, 40);
    await store.putClaim({ id: batch.id, agent, claimedAt: new Date().toISOString() });
    for (const s of batch.stops) {
      const c = await store.getCase(s.caseId);
      c.batchId = batch.id;
      c.slot = s.slot;
      c.status = 'scheduled';
      log(c, { ...ctx, agent }, 'claimed', { batch: batch.id, slot: s.slot });
      await store.putCase(c);
    }
    return json(200, { ok: true });
  }

  // ----- caregiver home-verify check (nothing stored) -----
  if (method === 'POST' && path === '/api/homecheck') {
    const profile = {
      name: String(body.name || '').slice(0, 40),
      age: Number(body.age) || 80,
      phoneType: oneOf(body.phoneType, PHONES, 'keypad'),
      biometricStatus: oneOf(body.biometricStatus, ['failed', 'not_tried', 'worked', 'face_failed'], 'not_tried'),
      mobility: oneOf(body.mobility, ['housebound', 'with_help', 'can_travel'], 'with_help'),
      livingAlone: !!body.livingAlone,
      widow: !!body.widow,
      schemeRequiresNonRemarriage: !!body.widow,
      category: body.widow ? 'family' : 'state',
      pensionStatus: pensionStatusOf(body),
      pensionStoppedOn: ['stopped', 'delayed'].includes(pensionStatusOf(body)) ? DEC1 : null,
      district: oneOf(body.district, DISTRICT_IDS, 'lucknow'),
      notes: '',
    };
    guard(profile.name);
    const districts = await store.listDistricts();
    const d = districts.find((x) => x.id === profile.district);
    const rec = recommendChannel(profile);
    const score = scoreCase(profile, d);
    const briefing = body.ai ? await aiBriefing(profile, rec, score, profile.district, oneOf(body.lang, LANGS, ctx.lang)) : { source: 'template' };
    return json(200, { recommendation: rec, score, briefing });
  }

  // ----- district capacity planner (simulated district, fictional seniors, nothing stored) -----
  if (method === 'POST' && path === '/api/planner') {
    const clamp = (v, lo, hi, d) => (Number.isFinite(Number(v)) ? Math.max(lo, Math.min(hi, Math.round(Number(v)))) : d);
    const districts = await store.listDistricts();
    const d = districts.find((x) => x.id === oneOf(body.district, DISTRICT_IDS, 'lucknow'));
    return json(200, planDistrict({ district: d, agents: clamp(body.agents, 1, 12, 5), perAgent: clamp(body.perAgent, 1, 10, 6), requests: clamp(body.requests, 20, 400, 200) }));
  }

  // ----- weather + demo controls -----
  if (method === 'POST' && path === '/api/districts/refresh') {
    need(ctx, 'refresh');
    return json(200, { results: await refreshDistricts() });
  }

  if (method === 'POST' && path === '/api/reset') {
    need(ctx, 'reset');
    await store.reset();
    return json(200, { ok: true });
  }

  if (method === 'POST' && path === '/api/tts') {
    const text = String(body.text ?? '').trim();
    if (!text) throw new HttpError(400, 'VALIDATION', 'text required');
    guard(text);
    return json(200, await synthesize(text, oneOf(body.lang, LANGS, 'en'), body.voice === 'guide' ? 'guide' : 'calm'));
  }

  if (method === 'POST' && path === '/api/stt') {
    const audio = String(body.audioBase64 ?? '');
    if (!audio) throw new HttpError(400, 'VALIDATION', 'audioBase64 required');
    if (audio.length > 3_000_000) throw new HttpError(413, 'VALIDATION', 'Recording too long; keep it under 20 seconds.');
    const r = await transcribe(audio, body.mimeType, oneOf(body.lang, LANGS, 'en'));
    if (r.ok) guard(r.transcript);
    return json(200, r);
  }

  throw new HttpError(404, 'NOT_FOUND', `No route for ${method} ${path}`);
}

export async function handler(event) {
  const method = event.requestContext?.http?.method ?? event.httpMethod ?? 'GET';
  if (method === 'OPTIONS') return { statusCode: 204, headers: {}, body: '' };
  const path = event.rawPath ?? event.path ?? '/';
  const headers = Object.fromEntries(Object.entries(event.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v]));
  const ctx = {
    role: oneOf(headers['x-demo-role'], ROLES, 'volunteer'),
    pin: String(headers['x-demo-pin'] ?? ''),
    lang: oneOf(headers['x-lang'], LANGS, 'en'),
    agent: headers['x-demo-agent'] ? String(headers['x-demo-agent']).slice(0, 40) : null,
  };
  let body = {};
  try {
    const raw = event.isBase64Encoded ? Buffer.from(event.body ?? '', 'base64').toString() : event.body;
    body = raw ? JSON.parse(raw) : {};
  } catch {
    return json(400, { error: 'Body must be JSON', code: 'VALIDATION' });
  }
  try {
    return await route(method, path, body, event.queryStringParameters ?? {}, ctx);
  } catch (e) {
    if (e instanceof HttpError) return json(e.status, { error: e.message, code: e.code });
    console.error(e);
    return json(500, { error: 'Something went wrong on our side.', code: 'SERVER' });
  }
}
