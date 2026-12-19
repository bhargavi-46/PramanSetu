// Spoken IVR prompts with Amazon Polly. Polly's neural voice Kajal speaks Hindi and
// Indian English. For Telugu, Tamil, Kannada, Bengali and Marathi Polly has no voice yet,
// so the frontend uses the browser's own voice for that language, or large read-aloud
// subtitles when the device has none.

export const ttsMode = process.env.TTS === 'polly' ? 'polly' : 'browser';
export const POLLY_LANGS = ['hi', 'en'];

export async function synthesize(text, lang) {
  if (ttsMode !== 'polly' || !POLLY_LANGS.includes(lang)) return null;
  const { PollyClient, SynthesizeSpeechCommand } = await import('@aws-sdk/client-polly');
  const polly = new PollyClient({});
  const r = await polly.send(
    new SynthesizeSpeechCommand({
      Engine: 'neural',
      VoiceId: 'Kajal',
      LanguageCode: lang === 'hi' ? 'hi-IN' : 'en-IN',
      OutputFormat: 'mp3',
      Text: text.slice(0, 1500),
    }),
  );
  const bytes = await r.AudioStream.transformToByteArray();
  return Buffer.from(bytes).toString('base64');
}
