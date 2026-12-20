// Scam SMS / call checker. Pensioners are targeted every winter with "your pension is
// blocked, share the OTP / install this app" messages.
// 1. Local red-flag rules in all 7 languages (always on, explainable).
// 2. The configured model (Bedrock, else Gemini) gives a second opinion and explains in the
//    elder's language. It only ever sees the message with every number and link masked.
// Nothing is stored: not the message, not phone numbers, OTPs, Aadhaar or account digits.
import { aiJson, aiMode, aiModel, LANG_NAME } from './triage.mjs';

// [code, weight, pattern]. weight 3 = a scam on its own; two weight-1 flags together are a scam too.
const RULES = [
  ['otp', 3, /\b(otp|o\.t\.p|cvv|upi ?pin|atm ?pin|mpin|password|one[- ]time)\b|share.{0,20}\b(pin|code)\b|ओटीपी|पिन (बताएं|बताइए|भेजें|शेयर)|ఓటీపీ|పిన్ (చెప్ప|పంప)|ஓடிபி|ಒಟಿಪಿ|ওটিপি|ओटीपी/i],
  ['remote_app', 3, /anydesk|any desk|teamviewer|team viewer|quick ?support|rustdesk|airdroid|screen ?shar|\.apk\b|apk file|install.{0,25}app|download.{0,25}app|ऐप (डाउनलोड|इंस्टॉल)|యాప్ (డౌన్‌లోడ్|ఇన్‌స్టాల్)|ஆப் (பதிவிறக்க|நிறுவ)|ಆ್ಯಪ್ (ಡೌನ್‌ಲೋಡ್|ಇನ್‌ಸ್ಟಾಲ್)|অ্যাপ (ডাউনলোড|ইনস্টল)|अ‍ॅप (डाउनलोड|इन्स्टॉल)/i],
  ['upi_collect', 3, /collect request|payment request|request money|scan.{0,15}qr|qr code|enter.{0,15}pin.{0,25}(receive|get|credit)|to receive.{0,25}(pay|pin)|processing fee|registration fee|pay.{0,10}(rs|₹|inr).{0,10}\d*.{0,20}(release|restart|activate|unblock)|शुल्क|फीस जमा|రుసుము|கட்டணம்|ಶುಲ್ಕ|ফি জমা|शुल्क भरा/i],
  ['threat', 1, /block|suspend|deactivat|stop(ped)?.{0,20}(today|tonight|hours)|within \d+ ?(hour|hr|minute)|in \d+ ?(hour|hr)s?|immediately|urgent|last (date|chance|warning)|legal action|arrest|police|fir\b|बंद (हो|कर) (जाएगी|जाएगा|दी|दिया)|तुरंत|गिरफ्तार|ఆపివేయ|బ్లాక్|వెంటనే|అరెస్ట్|முடக்க|உடனடியாக|கைது|ಸ್ಥಗಿತ|ತಕ್ಷಣ|ಬಂಧನ|বন্ধ (হয়ে|করে) (যাবে|দেওয়া)|এখনই|গ্রেফতার|बंद (होईल|केले)|ताबडतोब|अटक/i],
  ['link', 1, /https?:\/\/|www\.|bit\.ly|tinyurl|t\.me\/|wa\.me\/|\.(xyz|top|click|link|info|online|site|in\.net)\b|click (here|the link|below)|लिंक पर क्लिक|లింక్ (క్లిక్|నొక్క)|இணைப்பை (கிளிக்|அழுத்த)|ಲಿಂಕ್ ಕ್ಲಿಕ್|লিঙ্কে ক্লিক|लिंकवर क्लिक/i],
  ['kyc', 1, /\bkyc\b|update.{0,20}(aadhaar|aadhar|pan|details|life certificate|jeevan)|re-?verify|re-?activate|केवाईसी|అప్‌డేట్|கேஒய்சி|ಕೆವೈಸಿ|কেওয়াইসি|केवायसी/i],
  ['impersonation', 1, /pension (office|officer|department)|treasury officer|bank manager|rbi|cbi|customs|income tax|epfo officer|sbi (head|customer care)|customer care|helpdesk|पेंशन (अधिकारी|विभाग)|बैंक मैनेजर|పెన్షన్ (అధికారి|శాఖ)|బ్యాంక్ మేనేజర్|ஓய்வூதிய (அலுவலர்|துறை)|வங்கி மேலாளர்|ಪಿಂಚಣಿ (ಅಧಿಕಾರಿ|ಇಲಾಖೆ)|পেনশন (অফিসার|দপ্তর)|पेन्शन (अधिकारी|विभाग)/i],
  ['prize', 1, /lottery|prize|you (have )?won|cashback|refund of|bonus of|arrears of|diwali gift|लॉटरी|इनाम|लाख रुपये|బహుమతి|లాటరీ|பரிசு|லாட்டரி|ಬಹುಮಾನ|ಲಾಟರಿ|পুরস্কার|লটারি|बक्षीस|लॉटरी/i],
];

export const SCAM_FLAGS = RULES.map(([code]) => code);

/** Every number of 4+ digits, link and email becomes a placeholder before the model sees it. */
export function mask(text) {
  return String(text)
    .replace(/https?:\/\/\S+|www\.\S+/gi, '[link]')
    .replace(/\S+@\S+\.\S+/g, '[email]')
    .replace(/\+?\d[\d\s-]{3,}\d/g, '[number]');
}

export function localCheck(text) {
  const flags = RULES.filter(([, , re]) => re.test(text)).map(([code, w]) => ({ code, w }));
  const score = flags.reduce((s, f) => s + f.w, 0);
  const verdict = score >= 2 ? 'scam' : score >= 1 ? 'suspicious' : 'no_flags';
  return { verdict, flags: flags.sort((a, b) => b.w - a.w).map((f) => f.code) };
}

const RANK = { no_flags: 0, suspicious: 1, scam: 2 };

export async function scamCheck(text, lang = 'en') {
  const clean = String(text).slice(0, 1200);
  const local = localCheck(clean);
  if (aiMode === 'template') return { ...local, reasons: null, source: 'rules' };
  const language = LANG_NAME[lang] ?? 'English';
  const system =
    'You protect elderly Indian pensioners from fraud. Real banks, IPPB, treasuries and pension offices never ask for an OTP, PIN, ' +
    'CVV or password, never ask to install a screen-sharing app or APK, never send a UPI collect request to pay you, and never threaten ' +
    'to stop a pension within hours. Judge the message below (numbers and links are masked). Be cautious: if unsure, say "suspicious". ' +
    `Write the reasons in ${language}, in very simple words an 80-year-old understands, at most 14 words each. Reply with JSON only.`;
  const user = `Message:\n${JSON.stringify(mask(clean))}\n\nReturn {"verdict": "scam" | "suspicious" | "no_flags", "reasons": [string, string]}`;
  try {
    const j = await aiJson(system, user, 300);
    const ai = j.verdict in RANK ? j.verdict : 'suspicious';
    const reasons = Array.isArray(j.reasons) ? j.reasons.filter((r) => typeof r === 'string' && r.trim()).slice(0, 2) : [];
    // The stricter of the two wins: the model can raise a warning, never clear a red flag.
    const verdict = RANK[ai] > RANK[local.verdict] ? ai : local.verdict;
    return { verdict, flags: local.flags, reasons: ai === verdict && reasons.length ? reasons : null, source: aiMode, model: aiModel };
  } catch (e) {
    console.error(`${aiMode} scam check failed, using rules`, e.message);
    return { ...local, reasons: null, source: 'rules', note: `${aiMode === 'gemini' ? 'Gemini' : 'Bedrock'} unavailable` };
  }
}
