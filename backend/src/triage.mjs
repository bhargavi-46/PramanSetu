// AI on Amazon Bedrock (Converse API):
//  1. preparation briefings written in the senior's or officer's language
//  2. turning a spoken sentence ("నా పెన్షన్ ఆగిపోయింది") into urgency flags
// When Bedrock is not configured (or fails), both fall back to deterministic logic and the
// response says so. The template briefing itself is composed by the frontend from its
// translations, so it reads naturally in all 7 languages.
// No ID numbers (Aadhaar, PPO, account, OTP) are ever sent to the model: we never collect them.

const MODEL = process.env.BEDROCK_MODEL_ID;
export const aiMode = MODEL ? 'bedrock' : 'template';
export const aiModel = MODEL ?? null;

export const LANG_NAME = {
  en: 'English',
  te: 'Telugu',
  hi: 'Hindi',
  ta: 'Tamil',
  kn: 'Kannada',
  bn: 'Bengali',
  mr: 'Marathi',
};

function extractJson(text) {
  const a = text.indexOf('{');
  const b = text.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('no JSON in model output');
  return JSON.parse(text.slice(a, b + 1));
}

async function converse(system, user, maxTokens = 1400) {
  const { BedrockRuntimeClient, ConverseCommand } = await import('@aws-sdk/client-bedrock-runtime');
  const br = new BedrockRuntimeClient({});
  const r = await br.send(
    new ConverseCommand({
      modelId: MODEL,
      system: [{ text: system }],
      messages: [{ role: 'user', content: [{ text: user }] }],
      inferenceConfig: { maxTokens, temperature: 0.2 },
    }),
  );
  return (r.output?.message?.content ?? []).map((p) => p.text ?? '').join('');
}

const strings = (x) => Array.isArray(x) && x.length > 0 && x.every((s) => typeof s === 'string');

// Returns {source:'bedrock', ...} or {source:'template', note?}. The frontend renders the
// template itself when source is 'template'.
export async function aiBriefing(c, rec, score, districtName, lang = 'en') {
  if (!MODEL) return { source: 'template' };
  const language = LANG_NAME[lang] ?? 'English';

  const profile = {
    nameForGreeting: c.name,
    age: c.age,
    pensionCategory: c.category,
    district: districtName,
    livesAlone: !!c.livingAlone,
    widow: !!c.widow,
    phone: c.phoneType,
    mobility: c.mobility,
    biometricHistory: c.biometricStatus,
    hardOfHearing: /hear|deaf|सुन|విన/i.test(c.notes ?? ''),
    daysWithoutPension: score.daysWithoutPension,
    weatherHazard: score.parts.find((p) => ['cold', 'heat', 'rain'].includes(p.key)) ?? null,
    schemeRequiresNonRemarriageDeclaration: !!c.schemeRequiresNonRemarriage,
    recommendedChannel: rec.channel,
    reasonCodes: rec.reasons,
  };

  const system =
    'You prepare short, practical briefings for authorized pension field agents (IPPB postmen) and family caregivers in India ' +
    'who help elderly pensioners submit their annual life certificate (Jeevan Pramaan). ' +
    'Rules: never ask for or include Aadhaar numbers, PPO numbers, bank account numbers, OTPs or PINs. ' +
    'Do not claim to generate the certificate; authorized agents do that on authorized devices. ' +
    'Mention a non-remarriage declaration only if the profile says the scheme requires it, and say "where applicable". ' +
    'Match the tone to the person: slower and simpler if they live alone or are hard of hearing; reassuring if fingerprints failed before. ' +
    'Adapt the advice to the weather hazard (cold: warm the hands; heat: water and shade; rain: keep documents dry). ' +
    `Write every string in ${language}, using respectful forms of address suitable for elders. Reply with JSON only.`;

  const user =
    `Pensioner profile:\n${JSON.stringify(profile, null, 2)}\n\n` +
    'Return JSON with exactly these keys:\n' +
    '{"urgencySummary": string (2 sentences),\n' +
    ' "checklist": string[] (4-6 things to keep ready),\n' +
    ' "tips": string[] (2-4 tips for fingerprint/face/iris on the day),\n' +
    ' "script": string (what the agent says on arrival, warm and respectful, 3 sentences),\n' +
    ' "scriptEnglish": string (the same script in English, for the officer)}';

  try {
    const j = extractJson(await converse(system, user));
    if (typeof j.urgencySummary !== 'string' || !strings(j.checklist) || !strings(j.tips) || typeof j.script !== 'string') {
      throw new Error('model reply missing fields');
    }
    return {
      source: 'bedrock',
      model: MODEL,
      lang,
      urgencySummary: j.urgencySummary,
      checklist: j.checklist.slice(0, 6),
      tips: j.tips.slice(0, 4),
      script: j.script,
      scriptEnglish: typeof j.scriptEnglish === 'string' ? j.scriptEnglish : null,
    };
  } catch (e) {
    console.error('bedrock briefing failed, using template', e);
    return { source: 'template', note: `Bedrock unavailable: ${e.name ?? 'error'}` };
  }
}

// ---------- spoken intake ----------
// Keyword fallback in all 7 languages. Deliberately simple and explainable.
const KEYWORDS = {
  pensionStopped: /pension.{0,20}(stop|not (come|received|credited)|band|held)|पेंशन.{0,15}(रुक|बंद|नहीं आ)|పెన్షన్.{0,15}(ఆగ|రాలే)|ఆగిపోయింది|ஓய்வூதியம்.{0,15}(நின்|வரவில்லை)|ಪಿಂಚಣಿ.{0,15}(ನಿಂತ|ಬಂದಿಲ್ಲ)|পেনশন.{0,15}(বন্ধ|আসেনি|পাইনি)|पेन्शन.{0,15}(बंद|थांब|आली नाही)/i,
  fingerprintFailed: /finger|thumb|biometric|अंगूठ|उंगली|उँगली|फिंगर|వేలిముద్ర|బొటనవేలు|వేలి|கைரேகை|விரல்|ಬೆರಳಚ್ಚು|ಹೆಬ್ಬೆರಳು|আঙুল|অঙ্গুলি|बोटांचे|अंगठा|ठसे/i,
  housebound: /can'?t walk|cannot walk|bed ?ridden|housebound|can'?t go|cannot go|चल नहीं|बिस्तर|नहीं जा सक|నడవలే|మంచం|వెళ్లలే|బయటకు రాలే|நடக்க முடிய|படுக்கை|போக முடிய|ನಡೆಯಲು ಆಗ|ಹಾಸಿಗೆ|ಹೋಗಲು ಆಗ|হাঁটতে পারি না|শয্যা|যেতে পারি না|चालता येत नाही|अंथरुण|जाऊ शकत नाही/i,
  livingAlone: /alone|by myself|no one (at|with)|अकेल|ఒంటరి|ఒక్కదాన్న|ఒక్కడిన|தனியாக|தனிமை|ಒಬ್ಬಂಟಿ|ಒಬ್ಬಳೇ|ಒಬ್ಬನೇ|একা|एकट/i,
  widow: /widow|husband (died|passed|is no more)|विधवा|पति.{0,10}(नहीं|गुज़र|गुजर)|వితంతు|భర్త.{0,10}(చనిపో|పోయారు|లేరు)|விதவை|கணவர்.{0,10}(இறந்|இல்லை)|ವಿಧವೆ|ಪತಿ.{0,10}(ತೀರಿ|ನಿಧನ)|বিধবা|স্বামী.{0,10}(মারা|নেই)|पती.{0,10}(वारले|गेले)/i,
};

export function keywordIntake(text) {
  const flags = Object.fromEntries(Object.entries(KEYWORDS).map(([k, re]) => [k, re.test(text)]));
  const ageMatch = text.match(/\b(6\d|7\d|8\d|9\d|10\d)\b/);
  return { ...flags, age: ageMatch ? Number(ageMatch[1]) : null };
}

export async function parseIntake(text, lang = 'en') {
  const fallback = { source: 'keywords', flags: keywordIntake(text) };
  if (!MODEL) return fallback;
  const system =
    'You read one sentence spoken by an elderly Indian pensioner (or a family member) to a pension helpline, ' +
    'in any Indian language, and extract facts as JSON. Never guess; use false or null when not said. Reply with JSON only.';
  const user =
    `Language hint: ${LANG_NAME[lang] ?? 'unknown'}\nSentence: ${JSON.stringify(text)}\n\n` +
    'Return {"pensionStopped": boolean, "fingerprintFailed": boolean, "housebound": boolean, "livingAlone": boolean, "widow": boolean, "age": number|null, "summaryEnglish": string}';
  try {
    const j = extractJson(await converse(system, user, 300));
    const flags = {
      pensionStopped: !!j.pensionStopped,
      fingerprintFailed: !!j.fingerprintFailed,
      housebound: !!j.housebound,
      livingAlone: !!j.livingAlone,
      widow: !!j.widow,
      age: Number.isInteger(j.age) && j.age >= 50 && j.age <= 115 ? j.age : null,
    };
    return { source: 'bedrock', model: MODEL, flags, summary: typeof j.summaryEnglish === 'string' ? j.summaryEnglish : null };
  } catch (e) {
    console.error('bedrock intake failed, using keywords', e);
    return fallback;
  }
}
