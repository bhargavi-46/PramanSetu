export type Role = 'coordinator' | 'volunteer' | 'agent';
export type Channel = 'Pending triage' | 'IPPB Doorstep' | 'Caregiver Face Auth' | 'Midday Bank Slot';
export type Status = 'New' | 'Guidance sent' | 'Dispatched' | 'Scheduled' | 'Verified' | 'Retry';
export type Band = 'Critical' | 'High' | 'Routine';

export interface Score {
  total: number;
  band: Band;
  parts: { label: string; pts: number }[];
  daysWithoutPension: number;
}

export interface Case {
  id: string;
  name: string;
  age: number;
  district: string;
  districtName: string;
  wardPin: string;
  category: string;
  widow: boolean;
  livingAlone: boolean;
  phoneType: 'Keypad' | 'Own smartphone' | 'Family smartphone';
  biometricStatus: string;
  mobility: string;
  schemeRequiresNonRemarriage: boolean;
  intakeChannel: string;
  status: Status;
  assignedChannel: Channel;
  escalated?: boolean;
  batchId?: string;
  slot?: string;
  notes: string;
  createdAt: string;
  history: { at: string; role: string; text: string }[];
  score: Score;
  recommendation: { channel: Exclude<Channel, 'Pending triage'>; reasons: string[] };
}

export interface District {
  id: string;
  code: string;
  name: string;
  minTempC: number;
  source: string;
  updatedAt: string;
}

export interface Stats {
  critical: number;
  doorstepQueued: number;
  faceAuthDiverted: number;
  pensionsRestored: number;
  total: number;
}

export interface Briefing {
  source: 'bedrock' | 'template';
  model?: string;
  note?: string;
  recommendedPath: string;
  recommendedPathHi: string;
  urgencySummary: string;
  schemeChecklist: string[];
  biometricTips: string[];
  bilingualScript: { hi: string; en: string };
}

export interface Batch {
  id: string;
  district: string;
  districtName: string;
  wardPin: string;
  window: string;
  claimedBy: string | null;
  stops: { caseId: string; name: string; age: number; slot: string | null; status: Status; score: number; band: Band; biometricStatus: string }[];
}

export interface Health {
  ok: boolean;
  store: 'dynamodb' | 'memory';
  ai: 'bedrock' | 'template';
  tts: 'polly' | 'browser';
  region: string;
  model: string | null;
}

const BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? '';

let currentRole: Role = 'coordinator';
export const setApiRole = (r: Role) => {
  currentRole = r;
};

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function api<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const r = await fetch(`${BASE}${path}`, {
    method: init?.method ?? 'GET',
    headers: { 'content-type': 'application/json', 'x-demo-role': currentRole },
    body: init?.body ? JSON.stringify(init.body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(r.status, j.error ?? `Request failed (${r.status})`);
  return j as T;
}

export const ROLE_LABEL: Record<Role, string> = {
  coordinator: 'District Coordinator',
  volunteer: 'Referral Volunteer',
  agent: 'Authorized Agent',
};
