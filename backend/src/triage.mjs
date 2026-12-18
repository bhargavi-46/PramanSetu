// AI preparation briefing on Amazon Bedrock (Converse API), with a deterministic
// template when Bedrock is not configured. The response always says which one made it.
// No ID numbers (Aadhaar, PPO, account, OTP) are ever sent to the model: we never collect them.

const MODEL = process.env.BEDROCK_MODEL_ID;
export const aiMode = MODEL ? 'bedrock' : 'template';

const CHANNEL_HI = {
  'IPPB Doorstep': 'अधिकृत IPPB एजेंट घर पर आएँगे',
  'Caregiver Face Auth': 'परिवार के फ़ोन से चेहरा पहचान (Face Auth)',
  'Midday Bank Slot': 'दोपहर 12 से 3 बजे बैंक का समय',
};

export function templateBriefing(c, rec, score) {
  const checklist = [
    'PPO number written on paper (read it out to the agent; never send it by SMS or chat)',
    'Pension bank passbook or account details',
    'Aadhaar card in hand (the agent\'s device reads biometrics; do not share the number by phone)',
    'A mobile phone nearby, for the agent\'s verification step done in person',
  ];
  if (c.schemeRequiresNonRemarriage) {
    checklist.push('Non-remarriage declaration, where applicable under family-pension rules');
  }
  if (c.category === 'State pensioner' || c.category === 'EPFO retiree') {
    checklist.push('Re-employment declaration, only if the pension office asks for it');
  }

  const biometricTips =
    c.biometricStatus === 'Fingerprint failed' || c.biometricStatus === 'Not tried'
      ? [
          'Warm the hands for 3–4 minutes before the scan (warm water, then dry well)',
          'A little moisturiser the night before helps cracked winter skin; wipe fingers dry before scanning',
          'Try the thumb and index finger of both hands',
          'If fingerprints fail twice, ask for iris or face authentication',
        ]
      : ['Keep hands warm and dry before scanning'];

  const urgency =
    `${c.name} (${c.age}) — ${score.band.toLowerCase()} priority, score ${score.total}/100. ` +
    score.parts
      .slice()
      .sort((a, b) => b.pts - a.pts)
      .slice(0, 3)
      .map((p) => p.label)
      .join('; ') +
    '.';

  const hi =
    `नमस्ते ${c.name} जी। मैं पेंशन के जीवन प्रमाण पत्र के लिए आया/आई हूँ। ` +
    `आपको कहीं जाने की ज़रूरत नहीं है। कृपया अपना आधार कार्ड और पेंशन पासबुक पास रखें। ` +
    `स्कैन से पहले हाथ गुनगुने पानी से गर्म कर लें। आपका कोई OTP या PIN किसी को फ़ोन पर न बताएँ।`;
  const en =
    `Namaste ${c.name} ji. I am here for your pension life certificate. ` +
    `You do not need to go anywhere. Please keep your Aadhaar card and pension passbook with you. ` +
    `Warm your hands in lukewarm water before the scan. Never tell anyone your OTP or PIN over the phone.`;

  return {
    source: 'template',
    recommendedPath: rec.channel,
    recommendedPathHi: CHANNEL_HI[rec.channel] ?? rec.channel,
    urgencySummary: urgency,
    schemeChecklist: checklist,
    biometricTips,
    bilingualScript: { hi, en },
  };
}

function extractJson(text) {
  const a = text.indexOf('{');
  const b = text.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('no JSON in model output');
  return JSON.parse(text.slice(a, b + 1));
}

export async function aiBriefing(c, rec, score, districtName) {
  const fallback = templateBriefing(c, rec, score);
  if (!MODEL) return fallback;

  const profile = {
    firstNameForGreeting: c.name,
    age: c.age,
    category: c.category,
    district: districtName,
    livesAlone: !!c.livingAlone,
    widow: !!c.widow,
    phone: c.phoneType,
    mobility: c.mobility,
    biometricHistory: c.biometricStatus,
    daysWithoutPension: score.daysWithoutPension,
    tonightMinTempC: score.parts.find((p) => p.label.startsWith('Cold wave'))?.label,
    schemeRequiresNonRemarriageDeclaration: !!c.schemeRequiresNonRemarriage,
    recommendedChannel: rec.channel,
    reasons: rec.reasons,
  };

  const system =
    'You prepare short, practical briefings for authorized pension field agents and family caregivers in India ' +
    'who help elderly pensioners submit their annual life certificate (Jeevan Pramaan) in winter. ' +
    'Rules: never ask for or include Aadhaar numbers, PPO numbers, bank account numbers, OTPs or PINs. ' +
    'Do not claim to generate the certificate; authorized agents do that on authorized devices. ' +
    'Mention a non-remarriage declaration only if the profile says the scheme requires it, and say "where applicable". ' +
    'Reply with JSON only.';

  const user =
    `Pensioner profile:\n${JSON.stringify(profile, null, 2)}\n\n` +
    'Return JSON with exactly these keys:\n' +
    '{"urgencySummary": string (2 sentences, English),\n' +
    ' "recommendedPathHi": string (the recommended channel in simple Hindi),\n' +
    ' "schemeChecklist": string[] (4-6 items to keep ready),\n' +
    ' "biometricTips": string[] (2-4 winter tips for fingerprint/face/iris),\n' +
    ' "bilingualScript": {"hi": string, "en": string} (what the agent says on arrival, warm and respectful, 3 sentences each)}';

  try {
    const { BedrockRuntimeClient, ConverseCommand } = await import('@aws-sdk/client-bedrock-runtime');
    const br = new BedrockRuntimeClient({});
    const r = await br.send(
      new ConverseCommand({
        modelId: MODEL,
        system: [{ text: system }],
        messages: [{ role: 'user', content: [{ text: user }] }],
        inferenceConfig: { maxTokens: 1200, temperature: 0.2 },
      }),
    );
    const text = (r.output?.message?.content ?? []).map((p) => p.text ?? '').join('');
    const j = extractJson(text);
    return {
      source: 'bedrock',
      model: MODEL,
      recommendedPath: rec.channel,
      recommendedPathHi: j.recommendedPathHi || fallback.recommendedPathHi,
      urgencySummary: j.urgencySummary || fallback.urgencySummary,
      schemeChecklist: Array.isArray(j.schemeChecklist) && j.schemeChecklist.length ? j.schemeChecklist : fallback.schemeChecklist,
      biometricTips: Array.isArray(j.biometricTips) && j.biometricTips.length ? j.biometricTips : fallback.biometricTips,
      bilingualScript: j.bilingualScript?.hi && j.bilingualScript?.en ? j.bilingualScript : fallback.bilingualScript,
    };
  } catch (e) {
    console.error('bedrock briefing failed, using template', e);
    return { ...fallback, source: 'template', note: `Bedrock unavailable: ${e.name ?? 'error'}` };
  }
}
