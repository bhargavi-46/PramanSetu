// Demo data. Every person here is fictional.

export const DISTRICTS = [
  { id: 'lucknow', code: 'LKO', name: 'Lucknow', lat: 26.8467, lon: 80.9462, minTempC: 6.2 },
  { id: 'kanpur', code: 'KNP', name: 'Kanpur Nagar', lat: 26.4499, lon: 80.3319, minTempC: 5.4 },
  { id: 'patna', code: 'PAT', name: 'Patna Sadar', lat: 25.5941, lon: 85.1376, minTempC: 8.1 },
];

const year = new Date().getFullYear();
// Central government pensions are held from 1 December when no life certificate
// reached the bank by 30 November.
const DEC1 = `${new Date().getMonth() === 11 ? year : year - 1}-12-01`;

const base = {
  status: 'New',
  assignedChannel: 'Pending triage',
  consentConfirmed: true,
  notes: '',
  history: [],
};

const DOOR = { assignedChannel: 'IPPB Doorstep', status: 'Dispatched' };

const people = [
  ['Kamla Devi', 82, 'lucknow', '226004', 'Widow family pensioner', { widow: true, livingAlone: true, phoneType: 'Keypad', biometricStatus: 'Fingerprint failed', mobility: 'Can travel with help', intakeChannel: 'Volunteer referral' }],
  ['Ram Prasad Verma', 91, 'kanpur', '208001', 'Super senior 80+', { livingAlone: false, phoneType: 'Keypad', biometricStatus: 'Fingerprint failed', mobility: 'Housebound', intakeChannel: 'Volunteer referral', ...DOOR }],
  ['Shanti Bai', 79, 'patna', '800001', 'Widow family pensioner', { widow: true, livingAlone: true, phoneType: 'Keypad', biometricStatus: 'Not tried', mobility: 'Can travel with help', intakeChannel: 'Praman Saathi (keypad)' }],
  ['Harbans Singh', 84, 'lucknow', '226004', 'State pensioner', { livingAlone: false, phoneType: 'Family smartphone', biometricStatus: 'Fingerprint failed', mobility: 'Can travel with help', intakeChannel: 'Caregiver web', assignedChannel: 'Caregiver Face Auth', status: 'Guidance sent' }],
  ['Sushila Mishra', 76, 'lucknow', '226010', 'Widow family pensioner', { widow: true, livingAlone: false, phoneType: 'Family smartphone', biometricStatus: 'Not tried', mobility: 'Can travel', intakeChannel: 'Caregiver web' }],
  ['Abdul Rahim', 87, 'lucknow', '226004', 'EPFO retiree', { livingAlone: true, phoneType: 'Keypad', biometricStatus: 'Fingerprint failed', mobility: 'Housebound', intakeChannel: 'Volunteer referral', ...DOOR }],
  ['Gomti Yadav', 81, 'kanpur', '208012', 'Widow family pensioner', { widow: true, livingAlone: true, phoneType: 'Keypad', biometricStatus: 'Not tried', mobility: 'Can travel with help', intakeChannel: 'Praman Saathi (keypad)' }],
  ['Mohan Lal Gupta', 73, 'kanpur', '208001', 'State pensioner', { livingAlone: false, phoneType: 'Own smartphone', biometricStatus: 'Worked before', mobility: 'Can travel', intakeChannel: 'Caregiver web', pensionStoppedOn: null }],
  ['Parvati Kumari', 88, 'patna', '800020', 'Super senior 80+', { widow: true, livingAlone: true, phoneType: 'Keypad', biometricStatus: 'Fingerprint failed', mobility: 'Housebound', intakeChannel: 'Volunteer referral', ...DOOR }],
  ['Bhola Nath Sinha', 78, 'patna', '800001', 'EPFO retiree', { livingAlone: false, phoneType: 'Keypad', biometricStatus: 'Fingerprint failed', mobility: 'Can travel with help', intakeChannel: 'Volunteer referral' }],
  ['Leela Srivastava', 85, 'lucknow', '226004', 'Widow family pensioner', { widow: true, livingAlone: true, phoneType: 'Keypad', biometricStatus: 'Not tried', mobility: 'Housebound', intakeChannel: 'Praman Saathi (keypad)', ...DOOR }],
  ['Jagdish Tiwari', 83, 'kanpur', '208001', 'State pensioner', { livingAlone: true, phoneType: 'Keypad', biometricStatus: 'Fingerprint failed', mobility: 'Can travel with help', intakeChannel: 'Volunteer referral' }],
];

export function seedCases() {
  return people.map(([name, age, district, wardPin, category, extra], i) => ({
    ...base,
    id: `PS-${String(1001 + i)}`,
    name,
    age,
    district,
    wardPin,
    category,
    widow: false,
    pensionStoppedOn: DEC1,
    schemeRequiresNonRemarriage: !!extra.widow,
    callbackPhone: `98XXXX${String(1100 + i)}`,
    createdAt: new Date(Date.now() - (people.length - i) * 3600_000).toISOString(),
    ...extra,
  }));
}

export { DEC1 };
