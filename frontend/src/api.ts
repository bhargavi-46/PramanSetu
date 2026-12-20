import type { Lang } from './i18n';

export type Role = 'coordinator' | 'volunteer' | 'agent';
export type Channel = 'pending' | 'doorstep' | 'face' | 'midday';
export type Status = 'new' | 'guidance' | 'dispatched' | 'scheduled' | 'verified';
export type Band = 'critical' | 'high' | 'routine';
export type Hazard = 'cold' | 'heat' | 'rain' | 'calm';
export type PhoneType = 'keypad' | 'own' | 'family' | 'none';
export type PensionStatus = 'active' | 'delayed' | 'stopped' | 'unknown';
export type Factor = 'need' | 'time' | 'travel';
export type Biometric = 'failed' | 'not_tried' | 'worked' | 'face_failed';
export type Mobility = 'housebound' | 'with_help' | 'can_travel';
export type Category = 'family' | 'super' | 'state' | 'central' | 'epfo';
export type LatLon = [number, number];

export interface ScorePart {
  key: 'cold' | 'heat' | 'rain' | 'age' | 'fp_failed' | 'not_tried' | 'housebound' | 'with_help' | 'alone' | 'widow' | 'keypad' | 'no_phone' | 'days' | 'waiting' | 'failed_visits' | 'deadline' | 'review';
  pts: number;
  v?: number;
  /** which of the three factors this point belongs to */
  f?: Factor;
}

export interface Score {
  total: number;
  band: Band;
  parts: ScorePart[];
  factors?: Record<Factor, number>;
  weatherPts: number;
  daysWithoutPension: number;
  review?: { delta: number; reason: ReviewReason } | null;
}

export type ReviewReason = 'field_report' | 'medical' | 'family_help' | 'already_done' | 'duplicate' | 'other';
export type Certificate = 'pending' | 'accepted' | 'rejected';

export interface AuditEntry {
  at: string;
  role: Role | 'ivr';
  lang: Lang;
  event: string;
  params?: Record<string, string | number>;
  actor?: string;
}

export interface Case {
  id: string;
  name: string;
  age: number;
  district: string;
  wardPin: string;
  lang: Lang;
  category: Category;
  widow: boolean;
  livingAlone: boolean;
  phoneType: PhoneType;
  biometricStatus: Biometric;
  mobility: Mobility;
  schemeRequiresNonRemarriage: boolean;
  intakeChannel: 'volunteer' | 'ivr' | 'voice' | 'caregiver';
  status: Status;
  assignedChannel: Channel;
  escalated?: boolean;
  wantsVolunteerCallback?: boolean;
  priorityRetry?: boolean;
  retryPlan?: 'next_day' | 'iris_face';
  batchId?: string;
  slot?: string;
  safetyCode?: string;
  notes: string;
  callbackPhone: string | null;
  location: LatLon | null;
  createdAt: string;
  assignedAt?: string;
  verifiedAt?: string;
  /** the pension office's answer after a certificate is generated */
  certificate?: Certificate;
  acceptedAt?: string;
  review?: { delta: number; reason: ReviewReason; note: string; at: string };
  /** read-only family tracking link token (never sent to agents) */
  trackToken?: string;
  /** winter wellness check at the door; "open" means a volunteer/ASHA referral is waiting */
  wellness?: Wellness;
  pensionStatus?: PensionStatus;
  payment?: { status: 'restored' | 'still_stopped'; at: string };
  history: AuditEntry[];
  score: Score;
  recommendation: { channel: Exclude<Channel, 'pending'>; reasons: string[] };
}

export interface District {
  id: string;
  code: string;
  state: string;
  lang: Lang;
  lat: number;
  lon: number;
  hub: LatLon;
  minTempC: number;
  maxTempC: number;
  rainMm: number;
  source: 'seed' | 'open-meteo' | 'met-no';
  updatedAt: string;
  risk: { hazard: Hazard; pts: number; value: number | null };
}

export interface Stats {
  total: number;
  critical: number;
  doorstepQueued: number;
  faceAuth: number;
  midday: number;
  awaitingTriage: number;
  pensionsRestored: number;
  certificatesAccepted: number;
  paymentPending: number;
  requests: number;
  waiting: number;
  appointments: number;
  certificatesSubmitted: number;
  acceptancePending: number;
  rejected: number;
  overdue: number;
  avgResponseMin: number | null;
  firstAttemptRate: number | null;
  firstAttemptOf: number;
  fallbackRate: number | null;
  fallbackSaved: number;
  fallbackOf: number;
  avgHoursToAccepted: number | null;
  missedVisits: number;
  wellnessOpen: number;
  wellnessResolved: number;
}

export interface Wellness {
  warm: boolean | null;
  meds: boolean | null;
  status: 'ok' | 'open' | 'resolved';
  at: string;
  resolvedAt?: string;
  resolvedNote?: string;
}

export type PlanDecision = 'allocated' | 'alternative' | 'waiting' | 'escalated';
export interface PlanPerson {
  id: string;
  rank: number;
  age: number;
  mobility: Mobility;
  phoneType: PhoneType;
  biometricStatus: Biometric;
  livingAlone: boolean;
  pensionStatus: PensionStatus;
  deadlineDays: number | null;
  stoppedDays: number;
  waited: number;
  failedVisits: number;
  ward: number;
  need: 'doorstep' | 'face' | 'midday' | 'volunteer';
  reasons: string[];
  decision: PlanDecision;
  escalation: 'waited' | 'deadline' | 'stopped_long' | null;
  agent: number | null;
  slot: string | null;
  position: number | null;
  etaDays: number | null;
  score: Pick<Score, 'total' | 'band' | 'parts'> & { factors: Record<Factor, number> };
}
export interface Plan {
  simulated: true;
  district: string;
  weather: { hazard: Hazard; value: number | null; pts: number; minTempC: number; maxTempC: number; rainMm: number; source: 'seed' | 'open-meteo' | 'met-no'; updatedAt: string | null } | null;
  agents: number;
  perAgent: number;
  summary: {
    requests: number;
    capacity: number;
    needDoorstep: number;
    allocated: number;
    alternatives: { face: number; midday: number; volunteer: number };
    waiting: number;
    escalated: number;
    extraAgents: number;
    cutoff: number | null;
  };
  rounds: { agent: number; wards: number[]; visits: number }[];
  people: PlanPerson[];
}

export type ScamFlag = 'otp' | 'remote_app' | 'upi_collect' | 'threat' | 'link' | 'kyc' | 'impersonation' | 'prize';
export interface ScamResult {
  verdict: 'scam' | 'suspicious' | 'no_flags';
  flags: ScamFlag[];
  /** the model's own two reasons, in the chosen language (null when only the rules ran) */
  reasons: string[] | null;
  source: 'rules' | 'bedrock' | 'gemini';
  model?: string;
  note?: string;
}

export type TrackStageKey = 'requested' | 'postman' | 'path' | 'matched' | 'submitted' | 'accepted';
export interface TrackView {
  firstName: string;
  district: string;
  lang: Lang;
  channel: Channel;
  slot: string | null;
  window: string | null;
  retry: boolean;
  rejected: boolean;
  stages: { key: TrackStageKey; at: string | null }[];
  coldWave: { minTempC: number; source: 'seed' | 'open-meteo' | 'met-no'; updatedAt: string | null } | null;
  wellness: 'open' | 'resolved' | null;
  payment: 'restored' | 'still_stopped' | null;
}

export interface Stop {
  caseId: string;
  name: string;
  age: number;
  lang: Lang;
  slot: string;
  status: Status;
  score: number;
  band: Band;
  biometricStatus: Biometric;
  location: LatLon;
  priorityRetry: boolean;
}

export interface Batch {
  id: string;
  district: string;
  wardPin: string;
  hub: LatLon;
  window: string;
  claimedBy: string | null;
  claimedAt: string | null;
  stops: Stop[];
  routeKm: number;
  separateKm: number;
  savedKm: number;
  durationMin: number;
  endsAt: string;
  withinWindow: boolean;
}

export type Briefing =
  | { source: 'template'; note?: string }
  | {
      source: 'bedrock' | 'gemini';
      model: string;
      lang: Lang;
      urgencySummary: string;
      checklist: string[];
      tips: string[];
      script: string;
      scriptEnglish: string | null;
    };

export interface Health {
  ok: boolean;
  platform: 'aws-lambda' | 'render' | 'vercel' | 'local';
  region: string | null;
  store: 'dynamodb' | 'file' | 'memory';
  storeDurable: boolean;
  ai: 'bedrock' | 'gemini' | 'template';
  model: string | null;
  aiCalls?: CallStats;
  tts: 'sarvam' | 'polly' | 'browser';
  ttsLangs: string[];
  ttsModel?: string | null;
  ttsSpeaker?: string | null;
  ttsGuideSpeaker?: string | null;
  stt?: 'sarvam' | 'browser';
  voiceCalls?: CallStats & { cacheHits: number };
  weather: { source: 'open-meteo' | 'met-no' | 'seed'; live: number; total: number; updatedAt: string | null };
  time: string;
}

export interface CallStats {
  ok: number;
  failed: number;
  lastError: string | null;
  lastOkAt: string | null;
}

export const isAiBriefing = (b: Briefing | null | undefined): b is Exclude<Briefing, { source: 'template' }> => !!b && b.source !== 'template';

/** A caller's own phone intake (keypad or spoken): the case, its queue rank, and the SMS code. */
export interface PhoneIntake {
  case: Case;
  rank: number;
  smsCode: string;
}

export interface VoiceFields {
  livingAlone: boolean;
  fingerprintFailed: boolean;
  housebound: boolean;
  pensionStopped: boolean;
  widow: boolean;
  districtId: string | null;
}

export interface IntakeFlags {
  pensionStopped: boolean;
  fingerprintFailed: boolean;
  housebound: boolean;
  livingAlone: boolean;
  widow: boolean;
  age: number | null;
}

// ---------- client ----------
const BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? '';

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export interface Session {
  role: Role;
  pin: string;
  agentName: string;
  lang: Lang;
}

let session: Session = { role: 'coordinator', pin: '', agentName: '', lang: 'en' };
export const setApiSession = (s: Session) => {
  session = s;
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * fetch wrapper: sends role, PIN and language; retries network failures and 502/503/504
 * (free hosts wake up from sleep) with backoff, reporting each retry to onRetry.
 */
export async function api<T>(
  path: string,
  init: RequestInit & { json?: unknown; retries?: number; onRetry?: (n: number) => void } = {},
): Promise<T> {
  const { json, retries = 0, onRetry, ...rest } = init;
  const headers: Record<string, string> = {
    'x-demo-role': session.role,
    'x-lang': session.lang,
    ...(session.pin ? { 'x-demo-pin': session.pin } : {}),
    ...(session.agentName ? { 'x-demo-agent': session.agentName } : {}),
  };
  if (json !== undefined) headers['content-type'] = 'application/json';
  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try {
      res = await fetch(`${BASE}${path}`, { ...rest, headers: { ...headers, ...(rest.headers as Record<string, string>) }, body: json !== undefined ? JSON.stringify(json) : rest.body });
    } catch {
      if (attempt < retries) {
        onRetry?.(attempt + 1);
        await sleep(Math.min(8000, 1500 * (attempt + 1)));
        continue;
      }
      throw new ApiError(0, 'NETWORK', 'Network problem');
    }
    if ([502, 503, 504].includes(res.status) && attempt < retries) {
      onRetry?.(attempt + 1);
      await sleep(Math.min(8000, 1500 * (attempt + 1)));
      continue;
    }
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      // the server's privacy guard refused something: let the guide warn the user
      if (String(body.code).startsWith('PRIVACY')) window.dispatchEvent(new CustomEvent('saathi', { detail: { kind: 'privacy' } }));
      throw new ApiError(res.status, body.code ?? 'SERVER', body.error ?? res.statusText);
    }
    return body as T;
  }
}
