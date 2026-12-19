// Client-side privacy guard. The server runs the same checks and refuses with 422, but
// catching it here means nothing sensitive leaves the browser, not even to an AI or voice API.
export type PrivacyHit = 'aadhaar' | 'otp' | 'account';

const RULES: [RegExp, PrivacyHit][] = [
  // 12 digits, optionally in groups of 4 (Aadhaar)
  [/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/, 'aadhaar'],
  // "OTP 123456", "PIN: 4826", in English and Indian scripts
  [/(otp|pin|password|ओटीपी|पिन|ఓటీపీ|పిన్|ஓடிபி|பின்|ಒಟಿಪಿ|ಪಿನ್|ওটিপি|পিন)\D{0,12}\d{4,6}\b/i, 'otp'],
  // 9-18 digit runs: bank accounts, PPO and other ID numbers
  [/\b\d{9,18}\b/, 'account'],
];

export function privacyHit(text: string | null | undefined): PrivacyHit | null {
  if (!text) return null;
  for (const [re, hit] of RULES) if (re.test(text)) return hit;
  return null;
}

/** Fields that legitimately hold numbers (phone, the 4-digit safety code, a demo badge PIN). */
export function privacyExempt(el: Element): boolean {
  if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) return true;
  if (el instanceof HTMLInputElement && ['tel', 'number', 'password', 'range', 'checkbox', 'radio'].includes(el.type)) return true;
  return !!el.closest('[data-privacy-ok]');
}
