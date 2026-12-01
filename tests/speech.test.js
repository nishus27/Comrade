import { describe, expect, it } from 'vitest';
import { SpeechSynthesisAdapter } from '../src/services/voice/SpeechSynthesisAdapter.js';

class FakeUtterance {
  constructor(text) {
    this.text = text;
    this.rate = 1;
    this.lang = '';
    this.voice = null;
  }
}

const ENGLISH = { name: 'Microsoft David - English (United States)', lang: 'en-US', voiceURI: 'david' };
const HINDI = { name: 'Microsoft Hemant - Hindi (India)', lang: 'hi-IN', voiceURI: 'hemant' };

function createSynthesis(initialVoices, { manual = false } = {}) {
  let voices = [...initialVoices];
  const listeners = new Set();
  const spoken = [];
  let active = null;
  return {
    spoken,
    get voices() {
      return voices;
    },
    setVoices(next) {
      voices = [...next];
      for (const listener of listeners) listener();
    },
    getVoices: () => voices,
    addEventListener(type, listener) {
      if (type === 'voiceschanged') listeners.add(listener);
    },
    removeEventListener(type, listener) {
      if (type === 'voiceschanged') listeners.delete(listener);
    },
    speak(utterance) {
      spoken.push(utterance);
      active = utterance;
      if (!manual) utterance.onend?.();
    },
    cancel() {
      active?.onerror?.({ error: 'canceled' });
      active = null;
    },
    finish() {
      active?.onend?.();
      active = null;
    },
  };
}

function createAdapter(synthesis, options = {}) {
  return new SpeechSynthesisAdapter({
    synthesis,
    Utterance: FakeUtterance,
    speakDelay: 0,
    voiceWaitMs: 40,
    ...options,
  });
}

describe('device speech synthesis', () => {
  it('speaks Hindi with a voice whose language code begins with hi', async () => {
    const synthesis = createSynthesis([ENGLISH, HINDI]);
    const adapter = createAdapter(synthesis);
    const result = await adapter.speak({ text: 'नमस्ते! मैं COMRADE हूँ।', language: 'hi-IN', rate: 1 });

    expect(result).toMatchObject({
      spoken: true,
      voiceName: 'Microsoft Hemant - Hindi (India)',
      voiceLang: 'hi-IN',
    });
    expect(synthesis.spoken).toHaveLength(1);
    expect(synthesis.spoken[0].voice).toBe(HINDI);
    expect(synthesis.spoken[0].lang).toBe('hi-IN');
    expect(synthesis.spoken[0].text).toBe('नमस्ते! मैं COMRADE हूँ।');
  });

  it('does not speak Hindi with an English voice', async () => {
    const synthesis = createSynthesis([{ name: 'Hindi voice', lang: 'en-US', voiceURI: 'not-hindi' }]);
    const adapter = createAdapter(synthesis);
    const pending = adapter.speak({ text: 'नमस्ते', language: 'hi-IN', rate: 1 });
    synthesis.setVoices(synthesis.voices);
    const result = await pending;

    expect(result).toMatchObject({ spoken: false, reason: 'voice_unavailable', text: 'नमस्ते' });
    expect(synthesis.spoken).toHaveLength(0);
  });

  it('uses a Hindi voice that arrives on voiceschanged', async () => {
    const synthesis = createSynthesis([ENGLISH]);
    const adapter = createAdapter(synthesis);
    const pending = adapter.speak({ text: 'मेरी मदद करो', language: 'hi-IN', rate: 1 });
    expect(synthesis.spoken).toHaveLength(0);

    synthesis.setVoices([ENGLISH, { name: 'Microsoft Kalpana - Hindi (India)', lang: 'hi-IN', voiceURI: 'kalpana' }]);
    const result = await pending;

    expect(result.spoken).toBe(true);
    expect(result.voiceName).toBe('Microsoft Kalpana - Hindi (India)');
    expect(synthesis.spoken[0].lang).toBe('hi-IN');
    expect(synthesis.spoken[0].voice.lang).toBe('hi-IN');
    expect(synthesis.spoken[0].text).toBe('मेरी मदद करो');
  });

  it('keeps the English voice for English replies', async () => {
    const indianEnglish = { name: 'English India', lang: 'en-IN', voiceURI: 'en-in' };
    const synthesis = createSynthesis([HINDI, ENGLISH, indianEnglish]);
    const adapter = createAdapter(synthesis);
    const result = await adapter.speak({ text: 'Hello! I am COMRADE.', language: 'en-IN', rate: 1.2 });

    expect(result.spoken).toBe(true);
    expect(synthesis.spoken[0].voice).toBe(indianEnglish);
    expect(synthesis.spoken[0].lang).toBe('en-IN');
    expect(synthesis.spoken[0].text).toBe('Hello! I am COMRADE.');
    expect(synthesis.spoken[0].rate).toBe(1.2);
  });

  it('does not use an online Hindi voice', async () => {
    const online = { name: 'Microsoft स्वरा Online (Natural) - Hindi (India)', lang: 'hi-IN', localService: false, voiceURI: 'swara' };
    const local = { name: 'Microsoft Hemant - Hindi (India)', lang: 'hi-IN', localService: true, voiceURI: 'hemant' };
    const synthesis = createSynthesis([ENGLISH, online, local]);
    const adapter = createAdapter(synthesis);
    const result = await adapter.speak({ text: 'नमस्ते', language: 'hi-IN', rate: 1 });

    expect(result.voiceName).toBe('Microsoft Hemant - Hindi (India)');
    expect(synthesis.spoken[0].voice).toBe(local);
    expect(synthesis.spoken[0].lang).toBe('hi-IN');
  });

  it('reports Hindi speech unavailable when every Hindi voice is online', async () => {
    const synthesis = createSynthesis([
      ENGLISH,
      { name: 'Microsoft स्वरा Online (Natural) - Hindi (India)', lang: 'hi-IN', localService: false, voiceURI: 'swara' },
    ]);
    const adapter = createAdapter(synthesis);
    const result = await adapter.speak({ text: 'नमस्ते', language: 'hi-IN', rate: 1 });
    expect(result).toMatchObject({ spoken: false, reason: 'voice_unavailable' });
    expect(synthesis.spoken).toHaveLength(0);
  });

  it('keeps the detected language code when it is hi rather than hi-IN', async () => {
    const voice = { name: 'Hindi', lang: 'hi', voiceURI: 'hi' };
    const synthesis = createSynthesis([ENGLISH, voice]);
    const adapter = createAdapter(synthesis);
    await adapter.speak({ text: 'नमस्ते', language: 'hi-IN', rate: 1 });
    expect(synthesis.spoken[0].lang).toBe('hi');
    expect(synthesis.spoken[0].voice).toBe(voice);
  });

  it('cancels an utterance that has not started before speaking the next one', async () => {
    const synthesis = createSynthesis([HINDI]);
    const adapter = createAdapter(synthesis, { speakDelay: 50 });
    const first = adapter.speak({ text: 'नमस्ते', language: 'hi-IN', rate: 1 });
    const second = adapter.speak({ text: 'मेरी मदद करो', language: 'hi-IN', rate: 1 });
    const [firstResult, secondResult] = await Promise.all([first, second]);

    expect(firstResult.reason).toBe('cancelled');
    expect(secondResult).toMatchObject({ spoken: true, text: 'मेरी मदद करो' });
    expect(synthesis.spoken.map((utterance) => utterance.text)).toEqual(['मेरी मदद करो']);
  });
});
