// Transparent, deterministic urgency score (0-100) and channel recommendation.
// Every point is explained so a coordinator can see *why* someone is at the top.

export const DAY_MS = 24 * 60 * 60 * 1000;

export function daysWithoutPension(c, now = Date.now()) {
  if (!c.pensionStoppedOn) return 0;
  const d = Math.floor((now - new Date(c.pensionStoppedOn + 'T00:00:00+05:30').getTime()) / DAY_MS);
  return Math.max(0, d);
}

export function scoreCase(c, district, now = Date.now()) {
  const parts = [];
  const add = (label, pts) => {
    if (pts > 0) parts.push({ label, pts });
  };

  const t = district?.minTempC ?? null;
  if (t !== null) {
    add(`Cold wave: ${t.toFixed(1)}°C tonight in ${district.name}`, t <= 4 ? 25 : t <= 7 ? 18 : t <= 10 ? 10 : 0);
  }
  add(`Age ${c.age}`, c.age >= 90 ? 20 : c.age >= 80 ? 15 : c.age >= 70 ? 6 : 0);
  add('Lives alone', c.livingAlone ? 12 : 0);
  add('Widow on family pension', c.widow ? 6 : 0);
  add(
    c.biometricStatus === 'Fingerprint failed' ? 'Fingerprint failed at bank' : 'Biometrics not tried yet',
    c.biometricStatus === 'Fingerprint failed' ? 15 : c.biometricStatus === 'Not tried' ? 4 : 0,
  );
  add('Keypad phone, no internet', c.phoneType === 'Keypad' ? 8 : 0);
  const d = daysWithoutPension(c, now);
  add(`${d} days without pension`, Math.min(14, Math.round(d * 0.75)));

  const total = Math.min(100, parts.reduce((s, p) => s + p.pts, 0));
  const band = total >= 65 ? 'Critical' : total >= 40 ? 'High' : 'Routine';
  return { total, band, parts, daysWithoutPension: d };
}

// Which way out of the winter queue fits this person?
export function recommendChannel(c) {
  const reasons = [];
  const smartphone = c.phoneType === 'Own smartphone' || c.phoneType === 'Family smartphone';

  if (c.mobility === 'Housebound') {
    reasons.push('Cannot travel to a bank or post office');
    reasons.push('An authorized IPPB agent can generate the certificate at home');
    return { channel: 'IPPB Doorstep', reasons };
  }
  if (smartphone && c.biometricStatus !== 'Face auth failed') {
    reasons.push('A smartphone is available at home');
    reasons.push('Jeevan Pramaan face authentication needs no fingerprint and no travel');
    if (c.biometricStatus === 'Fingerprint failed') reasons.push('Face scan avoids the worn-fingerprint problem');
    return { channel: 'Caregiver Face Auth', reasons };
  }
  if (c.phoneType === 'Keypad' && (c.age >= 80 || c.livingAlone)) {
    reasons.push('No smartphone for face authentication');
    reasons.push(c.livingAlone ? 'Lives alone, nobody to take them to the bank' : 'Aged 80+, early-morning queues are risky');
    return { channel: 'IPPB Doorstep', reasons };
  }
  reasons.push('Can travel with help');
  reasons.push('Book the 12:00–15:00 window, the warmest part of the day');
  if (c.biometricStatus === 'Fingerprint failed') reasons.push('Ask the bank for iris or face authentication instead of fingerprint');
  return { channel: 'Midday Bank Slot', reasons };
}
