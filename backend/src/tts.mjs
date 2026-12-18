// Spoken IVR prompts with Amazon Polly (neural voice Kajal speaks Hindi and Indian English).
// Locally, without TTS=polly, the browser's own speech synthesis is used instead.

export const ttsMode = process.env.TTS === 'polly' ? 'polly' : 'browser';

export async function synthesize(text, lang) {
  if (ttsMode !== 'polly') return null;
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
