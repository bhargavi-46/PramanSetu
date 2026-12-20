// AI for:
//  1. preparation briefings written in the senior's or officer's language
//  2. turning a spoken sentence ("నా పెన్షన్ ఆగిపోయింది") into urgency flags
// Provider, first match wins: Amazon Bedrock (BEDROCK_MODEL_ID, the AWS deploy), then
// Google Gemini (GEMINI_API_KEY, handy on Render), then deterministic templates/keywords.
// When the model fails, both fall back to deterministic logic and the response says so. The template briefing itself is composed by the frontend from its
// translations, so it reads naturally in all 7 languages.
// No ID numbers (Aadhaar, PPO, account, OTP) are ever sent to the model: we never collect them.

// Placeholder values copied from .env.example count as not set.
const realKey = (v) => (v && !/^YOUR_/i.test(v.trim()) ? v.trim() : null);
const BEDROCK_MODEL = process.env.BEDROCK_MODEL_ID?.trim() || null;
const GEMINI_KEY = realKey(process.env.GEMINI_API_KEY);
// "gemini-flash-latest" is Google's alias for the current Flash model.
const GEMINI_MODEL = process.env.GEMINI_MODEL?.trim() || 'gemini-flash-latest';
export const aiMode = BEDROCK_MODEL ? 'bedrock' : GEMINI_KEY ? 'gemini' : 'template';
export const aiModel = BEDROCK_MODEL ?? (GEMINI_KEY ? GEMINI_MODEL : null);
const MODEL = aiModel;
export const aiStats = { ok: 0, failed: 0, lastError: null, lastOkAt: null };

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

// Short answers do not need the model's "thinking" step, which made calls time out on Render.
// If a model refuses the setting, retry once without it and remember.
let thinkingOff = true;
async function gemini(system, user, maxTokens) {
  try {
    return await geminiCall(system, user, maxTokens, thinkingOff);
  } catch (e) {
    if (thinkingOff && /thinking/i.test(String(e.message))) {
      thinkingOff = false;
      return geminiCall(system, user, maxTokens, false);
    }
    throw e;
  }
}
async function geminiCall(system, user, maxTokens, noThinking) {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': GEMINI_KEY },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: user }] }],
      // thinking models spend part of the budget before answering
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: noThinking ? maxTokens + 256 : maxTokens + 2048,
        responseMimeType: 'application/json',
        ...(noThinking ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
      },
    }),
    signal: AbortSignal.timeout(25000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(`Gemini ${r.status}: ${j?.error?.message ?? 'error'}`), { name: 'GeminiError' });
  return (j.candidates?.[0]?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? '').join('');
}

async function converse(system, user, maxTokens = 1400) {
  try {
    const out = aiMode === 'gemini' ? await gemini(system, user, maxTokens) : await bedrock(system, user, maxTokens);
    aiStats.ok++;
    aiStats.lastOkAt = new Date().toISOString();
    return out;
  } catch (e) {
    aiStats.failed++;
    aiStats.lastError = String(e.message ?? e).slice(0, 160);
    throw e;
  }
}

async function bedrock(system, user, maxTokens) {
  const { BedrockRuntimeClient, ConverseCommand } = await import('@aws-sdk/client-bedrock-runtime');
  const br = new BedrockRuntimeClient({});
  const r = await br.send(
    new ConverseCommand({
      modelId: BEDROCK_MODEL,
      system: [{ text: system }],
      messages: [{ role: 'user', content: [{ text: user }] }],
      inferenceConfig: { maxTokens, temperature: 0.2 },
    }),
  );
  return (r.output?.message?.content ?? []).map((p) => p.text ?? '').join('');
}

const strings = (x) => Array.isArray(x) && x.length > 0 && x.every((s) => typeof s === 'string');

// Returns {source:'bedrock'|'gemini', ...} or {source:'template', note?}. The frontend renders the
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
      source: aiMode,
      model: MODEL,
      lang,
      urgencySummary: j.urgencySummary,
      checklist: j.checklist.slice(0, 6),
      tips: j.tips.slice(0, 4),
      script: j.script,
      scriptEnglish: typeof j.scriptEnglish === 'string' ? j.scriptEnglish : null,
    };
  } catch (e) {
    console.error(`${aiMode} briefing failed, using template`, e);
    return { source: 'template', note: `${aiMode === 'gemini' ? 'Gemini' : 'Bedrock'} unavailable: ${e.name ?? 'error'}` };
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

// District names as people say them, in the scripts of the pilot states.
const DISTRICT_WORDS = {
  lucknow: /lucknow|लखनऊ|लखनउ|లక్నో|லக்னோ/i,
  kanpur: /kanpur|कानपुर|కాన్పూర్|கான்பூர்/i,
  patna: /patna|पटना|పాట్నా|பாட்னா|পাটনা/i,
  hyderabad: /hyderabad|हैदराबाद|హైదరాబాద్|హైదరాబాదు|ஹைதராபாத்|ಹೈದರಾಬಾದ್/i,
  warangal: /warangal|वारंगल|వరంగల్|వరంగల్లు|வாரங்கல்/i,
  vijayawada: /vijayawada|bezawada|विजयवाड़ा|విజయవాడ|బెజవాడ|விஜயவாடா/i,
  chennai: /chennai|madras|चेन्नई|చెన్నై|சென்னை|மெட்ராஸ்|ಚೆನ್ನೈ/i,
};
export const detectDistrict = (text) => Object.entries(DISTRICT_WORDS).find(([, re]) => re.test(text))?.[0] ?? null;

export function keywordIntake(text) {
  const flags = Object.fromEntries(Object.entries(KEYWORDS).map(([k, re]) => [k, re.test(text)]));
  const ageMatch = text.match(/\b(6\d|7\d|8\d|9\d|10\d)\b/);
  return { ...flags, age: ageMatch ? Number(ageMatch[1]) : null, districtId: detectDistrict(text) };
}

export async function parseIntake(text, lang = 'en') {
  const fallback = { source: 'keywords', flags: keywordIntake(text) };
  if (!MODEL) return fallback;
  const system =
    'You read one sentence spoken by an elderly Indian pensioner (or a family member) to a pension helpline, ' +
    'in any Indian language, and extract facts as JSON. Never guess; use false or null when not said. Reply with JSON only.';
  const user =
    `Language hint: ${LANG_NAME[lang] ?? 'unknown'}\nSentence: ${JSON.stringify(text)}\n\n` +
    `Districts (use the id, or null if no place is named): ${Object.keys(DISTRICT_WORDS).join(', ')}\n` +
    'Return {"pensionStopped": boolean, "fingerprintFailed": boolean, "housebound": boolean, "livingAlone": boolean, "widow": boolean, "age": number|null, "districtId": string|null, "summaryEnglish": string}';
  try {
    const j = extractJson(await converse(system, user, 300));
    const flags = {
      pensionStopped: !!j.pensionStopped,
      fingerprintFailed: !!j.fingerprintFailed,
      housebound: !!j.housebound,
      livingAlone: !!j.livingAlone,
      widow: !!j.widow,
      age: Number.isInteger(j.age) && j.age >= 50 && j.age <= 115 ? j.age : null,
      districtId: j.districtId in DISTRICT_WORDS ? j.districtId : detectDistrict(text),
    };
    return { source: aiMode, model: MODEL, flags, summary: typeof j.summaryEnglish === 'string' ? j.summaryEnglish : null };
  } catch (e) {
    console.error(`${aiMode} intake failed, using keywords`, e);
    return fallback;
  }
}

/** Any small JSON task for the configured model. Throws when no model is set or the reply is bad. */
export async function aiJson(system, user, maxTokens = 500) {
  if (!MODEL) throw new Error('no model configured');
  return extractJson(await converse(system, user, maxTokens));
}
