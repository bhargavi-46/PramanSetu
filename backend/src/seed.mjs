// Demo data for the 7-district pilot. Every person here is fictional; names, ages and
// homes are invented, and coordinates are only approximate neighbourhood points.
//
// All enum-like fields are stable codes; the frontend translates them into 7 languages.
//   category:        family | super | state | central | epfo
//   phoneType:       keypad | own | family
//   biometricStatus: failed | not_tried | worked | face_failed
//   mobility:        housebound | with_help | can_travel
//   assignedChannel: pending | doorstep | face | midday
//   status:          new | guidance | dispatched | scheduled | verified
//   intakeChannel:   volunteer | ivr | voice | caregiver

export const SEED_VERSION = 5;

// hub = the head post office the IPPB postman starts the afternoon round from.
// Weather values are typical mid-December numbers, replaced by live Open-Meteo data.
export const DISTRICTS = [
  { id: 'lucknow', code: 'LKO', state: 'UP', lang: 'hi', lat: 26.8467, lon: 80.9462, hub: [26.85, 80.942], minTempC: 6.2, maxTempC: 19.4, rainMm: 0 },
  { id: 'kanpur', code: 'KNP', state: 'UP', lang: 'hi', lat: 26.4499, lon: 80.3319, hub: [26.464, 80.348], minTempC: 5.4, maxTempC: 18.6, rainMm: 0 },
  { id: 'patna', code: 'PAT', state: 'BR', lang: 'hi', lat: 25.5941, lon: 85.1376, hub: [25.611, 85.13], minTempC: 8.1, maxTempC: 21.2, rainMm: 0 },
  { id: 'hyderabad', code: 'HYD', state: 'TG', lang: 'te', lat: 17.385, lon: 78.4867, hub: [17.392, 78.474], minTempC: 13.6, maxTempC: 28.4, rainMm: 0 },
  { id: 'warangal', code: 'WGL', state: 'TG', lang: 'te', lat: 17.9689, lon: 79.5941, hub: [18.001, 79.565], minTempC: 14.1, maxTempC: 29.6, rainMm: 0 },
  { id: 'vijayawada', code: 'VJA', state: 'AP', lang: 'te', lat: 16.5062, lon: 80.648, hub: [16.516, 80.625], minTempC: 19.8, maxTempC: 29.9, rainMm: 3.2 },
  { id: 'chennai', code: 'MAA', state: 'TN', lang: 'ta', lat: 13.0827, lon: 80.2707, hub: [13.06, 80.26], minTempC: 22.4, maxTempC: 28.7, rainMm: 41.5 },
];

export const DISTRICT_IDS = DISTRICTS.map((d) => d.id);

// Ward pin code -> neighbourhood centre, so every senior gets a map point.
export const PINS = {
  '226004': [26.838, 80.923],
  '226010': [26.856, 81.004],
  '208001': [26.47, 80.35],
  '208012': [26.43, 80.322],
  '800020': [25.596, 85.159],
  '800001': [25.61, 85.141],
  '500002': [17.3616, 78.4747],
  '500016': [17.443, 78.464],
  '506002': [18.005, 79.56],
  '506001': [17.958, 79.6],
  '520002': [16.52, 80.61],
  '520010': [16.499, 80.655],
  '600004': [13.0339, 80.269],
  '600017': [13.0418, 80.2341],
};

const year = new Date().getFullYear();
// Central government pensions are held from 1 December when no life certificate
// reached the bank by 30 November.
export const DEC1 = `${new Date().getMonth() === 11 ? year : year - 1}-12-01`;

const DOOR = { assignedChannel: 'doorstep', status: 'dispatched' };

// [name, age, district, pin, category, lang, extra]
const people = [
  ['Kamla Devi', 82, 'lucknow', '226004', 'family', 'hi', { widow: true, livingAlone: true, phoneType: 'keypad', biometricStatus: 'failed', mobility: 'with_help', intakeChannel: 'volunteer' }],
  ['Abdul Rahim', 87, 'lucknow', '226004', 'epfo', 'hi', { livingAlone: true, phoneType: 'keypad', biometricStatus: 'failed', mobility: 'housebound', intakeChannel: 'volunteer', ...DOOR }],
  ['Leela Srivastava', 85, 'lucknow', '226004', 'family', 'hi', { widow: true, livingAlone: true, phoneType: 'keypad', biometricStatus: 'not_tried', mobility: 'housebound', intakeChannel: 'ivr', ...DOOR, ageH: 57 }],
  ['Harbans Singh', 84, 'lucknow', '226010', 'state', 'hi', { phoneType: 'family', biometricStatus: 'failed', mobility: 'with_help', intakeChannel: 'caregiver', assignedChannel: 'face', status: 'guidance' }],
  ['Ram Prasad Verma', 91, 'kanpur', '208001', 'super', 'hi', { phoneType: 'keypad', biometricStatus: 'failed', mobility: 'housebound', intakeChannel: 'volunteer', ...DOOR }],
  ['Gomti Yadav', 81, 'kanpur', '208012', 'family', 'hi', { widow: true, livingAlone: true, phoneType: 'keypad', biometricStatus: 'not_tried', mobility: 'with_help', intakeChannel: 'ivr' }],
  ['Mohan Lal Gupta', 73, 'kanpur', '208001', 'state', 'hi', { phoneType: 'own', biometricStatus: 'worked', mobility: 'can_travel', intakeChannel: 'caregiver', assignedChannel: 'midday', status: 'verified', certificate: 'accepted', paid: true, pensionStoppedOn: null }],
  ['Parvati Kumari', 88, 'patna', '800020', 'super', 'hi', { widow: true, livingAlone: true, phoneType: 'keypad', biometricStatus: 'failed', mobility: 'housebound', intakeChannel: 'volunteer', ...DOOR }],
  ['Bhola Nath Sinha', 78, 'patna', '800001', 'epfo', 'hi', { phoneType: 'keypad', biometricStatus: 'failed', mobility: 'with_help', intakeChannel: 'volunteer' }],
  ['Shanti Bai', 79, 'patna', '800001', 'family', 'hi', { widow: true, livingAlone: true, phoneType: 'keypad', biometricStatus: 'not_tried', mobility: 'with_help', intakeChannel: 'ivr' }],
  ['Padmavathi Reddy', 81, 'hyderabad', '500002', 'family', 'te', { widow: true, livingAlone: true, phoneType: 'keypad', biometricStatus: 'failed', mobility: 'housebound', intakeChannel: 'volunteer', ...DOOR }],
  ['Syed Ahmed Ali', 86, 'hyderabad', '500002', 'central', 'hi', { livingAlone: true, phoneType: 'keypad', biometricStatus: 'failed', mobility: 'housebound', intakeChannel: 'volunteer', ...DOOR }],
  ['Ramana Murthy', 77, 'hyderabad', '500016', 'central', 'te', { phoneType: 'family', biometricStatus: 'not_tried', mobility: 'can_travel', intakeChannel: 'caregiver' }],
  ['Sarojini Devi', 90, 'hyderabad', '500016', 'family', 'te', { widow: true, phoneType: 'keypad', biometricStatus: 'not_tried', mobility: 'with_help', intakeChannel: 'ivr' }],
  ['Komuravelli Yellaiah', 88, 'warangal', '506002', 'super', 'te', { phoneType: 'keypad', biometricStatus: 'failed', mobility: 'housebound', intakeChannel: 'volunteer', ...DOOR }],
  ['Anasuya Bai', 85, 'warangal', '506002', 'family', 'te', { widow: true, livingAlone: true, phoneType: 'keypad', biometricStatus: 'not_tried', mobility: 'housebound', intakeChannel: 'ivr', ...DOOR }],
  ['Gaddam Chandraiah', 80, 'warangal', '506002', 'state', 'te', { livingAlone: true, phoneType: 'keypad', biometricStatus: 'failed', mobility: 'with_help', intakeChannel: 'volunteer', ...DOOR }],
  ['Sita Mahalakshmi', 76, 'warangal', '506001', 'family', 'te', { widow: true, phoneType: 'family', biometricStatus: 'failed', mobility: 'with_help', intakeChannel: 'caregiver', assignedChannel: 'face', status: 'verified' }],
  ['Subba Rao Chowdary', 82, 'vijayawada', '520002', 'central', 'te', { livingAlone: true, phoneType: 'keypad', biometricStatus: 'failed', mobility: 'with_help', intakeChannel: 'volunteer' }],
  ['Nagamani', 87, 'vijayawada', '520002', 'family', 'te', { widow: true, livingAlone: true, phoneType: 'keypad', biometricStatus: 'not_tried', mobility: 'housebound', intakeChannel: 'ivr' }],
  ['Krishna Murthy', 71, 'vijayawada', '520010', 'state', 'te', { phoneType: 'own', biometricStatus: 'worked', mobility: 'can_travel', intakeChannel: 'caregiver', assignedChannel: 'face', status: 'guidance' }],
  ['Meenakshi Ammal', 89, 'chennai', '600004', 'family', 'ta', { widow: true, livingAlone: true, phoneType: 'keypad', biometricStatus: 'failed', mobility: 'housebound', intakeChannel: 'volunteer', ...DOOR }],
  ['Ramaswamy Iyer', 84, 'chennai', '600004', 'central', 'ta', { livingAlone: true, phoneType: 'keypad', biometricStatus: 'not_tried', mobility: 'housebound', intakeChannel: 'volunteer', ...DOOR }],
  ['Kamatchi', 79, 'chennai', '600017', 'family', 'ta', { widow: true, phoneType: 'family', biometricStatus: 'not_tried', mobility: 'with_help', intakeChannel: 'caregiver' }],
  // Completed doorstep visits, so the outcome metrics and wellness referrals have real rows.
  ['Lakshmamma', 83, 'hyderabad', '500016', 'family', 'te', { widow: true, livingAlone: true, phoneType: 'keypad', biometricStatus: 'not_tried', mobility: 'housebound', intakeChannel: 'volunteer', assignedChannel: 'doorstep', status: 'verified', ageH: 30, story: 'retry', wellness: { warm: false, meds: true, status: 'open' } }],
  ['Baldev Raj', 86, 'lucknow', '226010', 'central', 'hi', { livingAlone: true, phoneType: 'keypad', biometricStatus: 'failed', mobility: 'housebound', intakeChannel: 'ivr', assignedChannel: 'doorstep', status: 'verified', certificate: 'accepted', ageH: 40, story: 'first', wellness: { warm: true, meds: false, status: 'resolved' } }],
];

// Small fixed offsets so homes in the same pin code are spread out on the map.
const OFFSETS = [
  [0, 0], [0.006, 0.004], [-0.005, 0.006], [0.004, -0.006], [-0.006, -0.003], [0.008, -0.002],
];

export function pointFor(pin, i = 0) {
  const base = PINS[pin];
  if (!base) return null;
  const [dy, dx] = OFFSETS[i % OFFSETS.length];
  return [Math.round((base[0] + dy) * 1e5) / 1e5, Math.round((base[1] + dx) * 1e5) / 1e5];
}

export function safetyCode() {
  return String(1000 + Math.floor(Math.random() * 9000));
}

export function seedCases(now = Date.now()) {
  const perPin = {};
  return people.map(([name, age, district, wardPin, category, lang, extra], i) => {
    perPin[wardPin] = (perPin[wardPin] ?? 0) + 1;
    // ageH: a request that has waited this many hours (to show the escalation deadline)
    const created = new Date(extra.ageH ? now - extra.ageH * 3600_000 : now - (people.length - i) * 47 * 60_000).toISOString();
    const c = {
      id: `PS-${1001 + i}`,
      name,
      age,
      district,
      wardPin,
      category,
      lang,
      widow: false,
      livingAlone: false,
      pensionStoppedOn: DEC1,
      schemeRequiresNonRemarriage: !!extra.widow,
      callbackPhone: `98XXXX${1100 + i}`,
      location: pointFor(wardPin, perPin[wardPin] - 1),
      status: 'new',
      assignedChannel: 'pending',
      consentConfirmed: true,
      notes: '',
      createdAt: created,
      ...extra,
    };
    delete c.ageH;
    c.history = [{ at: created, role: c.intakeChannel === 'ivr' ? 'ivr' : 'volunteer', lang, event: c.intakeChannel === 'ivr' ? 'ivr_call' : 'referred' }];
    if (c.assignedChannel !== 'pending') {
      c.history.push({ at: new Date(Date.parse(created) + 25 * 60_000).toISOString(), role: 'coordinator', lang: 'en', event: 'assigned', params: { channel: c.assignedChannel } });
      c.assignedAt = c.history[1].at;
    }
    if (c.assignedChannel === 'doorstep') c.safetyCode = safetyCode();
    const story = c.story;
    delete c.story;
    const H = (h) => new Date(Date.parse(created) + h * 3600_000).toISOString();
    if (story) {
      const agent = { role: 'agent', lang: 'en', actor: 'IPPB Postman' };
      if (story === 'retry') {
        c.history.push({ at: H(3), ...agent, event: 'claimed', params: { batch: 'HYD-500016-A', slot: '12:10' } });
        c.history.push({ at: H(4), ...agent, event: 'missed', params: { reason: 'dry_finger', plan: 'iris_face' } });
        c.history.push({ at: H(26), ...agent, event: 'claimed', params: { batch: 'HYD-500016-B', slot: '11:40' } });
        c.biometricStatus = 'failed';
      } else c.history.push({ at: H(20), ...agent, event: 'claimed', params: { batch: 'LKO-226010-A', slot: '12:30' } });
      const v = story === 'retry' ? 27 : 21;
      c.verifiedAt = H(v);
      c.history.push({ at: H(v - 0.05), ...agent, event: 'code_matched' }, { at: c.verifiedAt, ...agent, event: 'verified' });
      c.wellness = { ...c.wellness, at: c.verifiedAt };
      if (c.wellness.status !== 'ok') c.history.push({ at: c.verifiedAt, ...agent, event: 'wellness_referral', params: { needs: c.wellness.warm === false ? 'warm' : 'meds' } });
      if (c.wellness.status === 'resolved') {
        c.wellness.resolvedAt = H(v + 6);
        c.history.push({ at: c.wellness.resolvedAt, role: 'volunteer', lang: 'en', event: 'wellness_resolved' });
      }
      c.certificate ??= 'pending';
      if (c.certificate === 'accepted') {
        c.acceptedAt = H(v + 15);
        c.history.push({ at: c.acceptedAt, role: 'coordinator', lang: 'en', event: 'accepted' });
      }
      c.history.sort((a, b) => a.at.localeCompare(b.at));
      return c;
    }
    if (c.status === 'verified') {
      c.verifiedAt = new Date(Date.parse(created) + 3 * 3600_000).toISOString();
      c.history.push({ at: c.verifiedAt, role: 'coordinator', lang: 'en', event: 'confirmed', params: { channel: c.assignedChannel } });
      c.certificate ??= 'pending';
      if (c.certificate === 'accepted') {
        c.acceptedAt = new Date(Math.min(now - 60_000, Date.parse(c.verifiedAt) + 2 * 3600_000)).toISOString();
        c.history.push({ at: c.acceptedAt, role: 'coordinator', lang: 'en', event: 'accepted' });
        if (c.paid) {
          c.payment = { status: 'restored', at: new Date(Math.min(now - 30_000, Date.parse(c.acceptedAt) + 3600_000)).toISOString() };
          c.history.push({ at: c.payment.at, role: 'coordinator', lang: 'en', event: 'payment_restored' });
        }
      }
      delete c.paid;
    }
    return c;
  });
}
