import { describe, expect, it, vi } from 'vitest';
import { DETECTION_MODEL } from '../src/services/vision/modelCard.js';
import { ObjectSearchService } from '../src/services/vision/ObjectSearchService.js';
import {
  aliasTargets,
  confirmationAnswer,
  matchObjectQuery,
  suggestionTargets,
} from '../src/services/vision/objectLabels.js';
import { SpeechSynthesisAdapter } from '../src/services/voice/SpeechSynthesisAdapter.js';
import { VoiceAssistant } from '../src/services/voice/VoiceAssistant.js';

function box(originX, width = 40) {
  return { originX, originY: 20, width, height: 80 };
}

function detection(label, originX, score = 0.9) {
  return { label, score, position: 'center', box: box(originX) };
}

function visionDouble(initial = {}) {
  let status = {
    cameraActive: true,
    modelStatus: 'ready',
    error: null,
    detections: [],
    imageWidth: 300,
    imageHeight: 200,
    ...initial,
  };
  const listeners = new Set();
  return {
    getStatus: () => status,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    emit(next) {
      status = { ...status, ...next };
      for (const listener of listeners) listener(status);
    },
  };
}

function cameraDouble(active = true) {
  let status = { active };
  const listeners = new Set();
  return {
    getStatus: () => status,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    stop() {
      status = { active: false };
      for (const listener of listeners) listener(status);
      return status;
    },
  };
}

function trackAnnouncements(search) {
  const messages = [];
  let seen = 0;
  search.subscribe((status) => {
    if (status.announcement && status.announcement.id !== seen) {
      seen = status.announcement.id;
      messages.push(status.announcement.text);
    }
  });
  return messages;
}

function speakingAssistant({ search, camera, language = 'en-IN' }) {
  const spoken = [];
  const assistant = new VoiceAssistant({
    language,
    camera,
    objectSearch: search,
    synthesis: new SpeechSynthesisAdapter({
      Utterance: class FakeUtterance {
        constructor(text) {
          this.text = text;
        }
      },
      synthesis: {
        getVoices: () => [
          { name: 'English', lang: 'en-US' },
          { name: 'Hindi', lang: 'hi-IN' },
        ],
        speak(utterance) {
          spoken.push(utterance);
          utterance.onend?.();
        },
        cancel() {},
      },
      speakDelay: 0,
    }),
  });
  return { assistant, spoken };
}

describe('object label matching', () => {
  it('maps everyday names onto model labels and leaves unrelated names unmatched', () => {
    expect(matchObjectQuery('water bottle')).toEqual({ kind: 'match', requested: 'water bottle', label: 'bottle' });
    expect(matchObjectQuery('mobile phone')).toEqual({ kind: 'match', requested: 'mobile phone', label: 'cell phone' });
    expect(matchObjectQuery('phone')).toMatchObject({ kind: 'match', label: 'cell phone' });
    expect(matchObjectQuery('chair')).toEqual({ kind: 'match', requested: 'chair', label: 'chair' });
    expect(matchObjectQuery('laptop')).toMatchObject({ kind: 'match', label: 'laptop' });
    expect(matchObjectQuery('backpack')).toMatchObject({ kind: 'match', label: 'backpack' });
    expect(matchObjectQuery('बोतल')).toMatchObject({ kind: 'match', label: 'bottle' });
    expect(matchObjectQuery('कुर्सी')).toMatchObject({ kind: 'match', label: 'chair' });
    expect(matchObjectQuery('फोन')).toMatchObject({ kind: 'match', label: 'cell phone' });
    expect(matchObjectQuery('लैपटॉप')).toMatchObject({ kind: 'match', label: 'laptop' });
    expect(matchObjectQuery('bag')).toMatchObject({ kind: 'unsupported', label: null });
    expect(matchObjectQuery('couch')).toMatchObject({ kind: 'match', label: 'couch' });
    expect(matchObjectQuery('chair').label).not.toBe('couch');
    expect(matchObjectQuery('computer')).toEqual({ kind: 'confirm', requested: 'computer', label: 'laptop' });
    expect(matchObjectQuery('dragon')).toMatchObject({ kind: 'unsupported' });

    for (const label of [...aliasTargets(), ...suggestionTargets()]) {
      expect(DETECTION_MODEL.labels).toContain(label);
    }
    expect(confirmationAnswer('yes')).toBe('yes');
    expect(confirmationAnswer('हाँ')).toBe('yes');
    expect(confirmationAnswer('no')).toBe('no');
    expect(confirmationAnswer('find my bottle')).toBeNull();
  });
});

describe('object search service', () => {
  it('reports left, center, or right from the box and does not claim a distance', () => {
    const detector = visionDouble({
      detections: [detection('bottle', 10, 0.91), detection('bottle', 220, 0.4)],
    });
    const search = new ObjectSearchService({ detector });
    const result = search.start('water bottle', 'en-IN');

    expect(result.text).toBe('I can see a bottle on your left.');
    expect(search.getStatus()).toMatchObject({
      active: true,
      phase: 'visible',
      requested: 'water bottle',
      label: 'bottle',
      position: 'left',
      found: true,
    });
    expect(search.getStatus()).not.toHaveProperty('distance');
    expect(result.text).not.toMatch(/meter|distance|feet/i);
  });

  it('says when the object is absent and does not repeat that on later frames', () => {
    const detector = visionDouble();
    const search = new ObjectSearchService({ detector });
    const messages = trackAnnouncements(search);

    expect(search.start('chair', 'en-IN').text).toBe('I cannot find a chair in the current camera view.');
    expect(search.getStatus().active).toBe(true);
    detector.emit({ detections: [] });
    detector.emit({ detections: [detection('person', 10)] });
    expect(messages).toEqual([]);
    expect(search.getStatus().phase).toBe('missing');
  });

  it('announces the first appearance and the later disappearance once each', () => {
    const detector = visionDouble();
    const search = new ObjectSearchService({ detector });
    const messages = trackAnnouncements(search);
    search.start('laptop', 'en-IN');

    detector.emit({ detections: [detection('laptop', 140)] });
    detector.emit({ detections: [detection('laptop', 140, 0.95)] });
    detector.emit({ detections: [detection('laptop', 230, 0.96)] });
    expect(messages).toEqual(['I can see a laptop in the center.']);
    expect(search.getStatus().position).toBe('right');
    expect(search.getStatus().message).toBe('I can see a laptop on your right.');

    detector.emit({ detections: [] });
    detector.emit({ detections: [] });
    expect(messages).toEqual([
      'I can see a laptop in the center.',
      'The laptop is no longer in the camera view.',
    ]);
    expect(search.getStatus()).toMatchObject({ active: true, phase: 'missing', found: false, position: null });
  });

  it('keeps looking while the model loads, then reports the real result', () => {
    const detector = visionDouble({ modelStatus: 'loading', detections: [] });
    const search = new ObjectSearchService({ detector });
    const messages = trackAnnouncements(search);

    expect(search.start('cell phone', 'en-IN').text).toMatch(/still loading/);
    expect(search.getStatus().active).toBe(true);
    expect(messages).toEqual([]);

    detector.emit({ modelStatus: 'ready', detections: [detection('cell phone', 230)] });
    expect(messages).toEqual(['I can see a cell phone on your right.']);
  });

  it('refuses an unsupported name and waits for acceptance before using a suggestion', () => {
    const detector = visionDouble({ detections: [detection('laptop', 140)] });
    const search = new ObjectSearchService({ detector });

    expect(search.start('dragon', 'en-IN').text).toBe('I cannot currently identify that object.');
    expect(search.getStatus()).toMatchObject({ active: false, phase: 'unsupported', label: null });

    expect(search.start('bag', 'en-IN').text).toBe('I cannot currently identify that object.');
    expect(search.getStatus().label).toBeNull();

    const suggestion = search.start('computer', 'en-IN');
    expect(suggestion.text).toBe('I cannot identify computer. I can look for a laptop instead. Say yes to accept that.');
    expect(search.getStatus()).toMatchObject({ active: false, phase: 'confirm', label: 'laptop' });
    expect(search.getStatus().message).not.toMatch(/I can see/);

    expect(search.decline().text).toBe('Okay. I will not look for a laptop.');
    expect(search.getStatus().active).toBe(false);

    search.start('computer', 'en-IN');
    expect(search.accept().text).toBe('I can see a laptop in the center.');
    expect(search.getStatus()).toMatchObject({ active: true, label: 'laptop', found: true });
  });

  it('stops when the camera stops and can be cancelled without another announcement', () => {
    const detector = visionDouble({ detections: [detection('backpack', 10)] });
    const camera = cameraDouble(true);
    const search = new ObjectSearchService({ detector, camera });
    const messages = trackAnnouncements(search);

    expect(search.start('backpack', 'en-IN').text).toBe('I can see a backpack on your left.');
    camera.stop();
    detector.emit({ cameraActive: false, detections: [] });
    expect(search.getStatus()).toMatchObject({ active: false, phase: 'stopped' });
    expect(messages).toEqual(['The camera stopped, so I stopped searching.']);

    detector.emit({ cameraActive: true, detections: [] });
    camera.getStatus = () => ({ active: true });
    search.start('bottle', 'en-IN');
    expect(search.cancel().text).toBe('I stopped searching.');
    expect(search.getStatus()).toMatchObject({ active: false, phase: 'idle' });
    expect(messages).toEqual(['The camera stopped, so I stopped searching.']);
  });

  it('does not start when the camera is off', () => {
    const detector = visionDouble({ cameraActive: false });
    const search = new ObjectSearchService({ detector });
    expect(search.start('bottle', 'en-IN').text).toMatch(/camera is off/i);
    expect(search.getStatus().active).toBe(false);
  });
});

describe('find command voice integration', () => {
  it('speaks a found bottle, then appearance, disappearance, and no repeats', async () => {
    const detector = visionDouble();
    const camera = cameraDouble(true);
    const search = new ObjectSearchService({ detector, camera });
    const { assistant, spoken } = speakingAssistant({ search, camera });

    const missing = await assistant.handleUtterance('Find my bottle.');
    expect(missing.lastResponse).toBe('I cannot find a bottle in the current camera view.');
    expect(spoken).toHaveLength(1);

    detector.emit({ detections: [detection('bottle', 10)] });
    await vi.waitFor(() => expect(spoken).toHaveLength(2));
    expect(spoken[1].text).toBe('I can see a bottle on your left.');

    detector.emit({ detections: [detection('bottle', 10, 0.99)] });
    detector.emit({ detections: [detection('bottle', 20, 0.8)] });
    await Promise.resolve();
    expect(spoken).toHaveLength(2);

    detector.emit({ detections: [] });
    await vi.waitFor(() => expect(spoken).toHaveLength(3));
    expect(spoken[2].text).toBe('The bottle is no longer in the camera view.');
    detector.emit({ detections: [] });
    expect(spoken).toHaveLength(3);
    expect(search.getStatus().active).toBe(true);
  });

  it('handles Hindi find commands and keeps the model label in English', async () => {
    const detector = visionDouble({ detections: [detection('chair', 140)] });
    const search = new ObjectSearchService({ detector, language: 'hi-IN' });
    const { assistant } = speakingAssistant({ search, language: 'hi-IN' });

    const status = await assistant.handleUtterance('मेरी कुर्सी खोजो।', { language: 'hi-IN' });
    expect(status.lastResponse).toBe('मैं बीच में एक chair देख रहा हूँ।');
    expect(status.lastResponse).toMatch(/[\u0900-\u097F]/);
    expect(search.getStatus().label).toBe('chair');
  });

  it('cancels by voice, rejects an unsupported object, and stops with the camera', async () => {
    const detector = visionDouble({ detections: [detection('cell phone', 230)] });
    const camera = cameraDouble(true);
    const search = new ObjectSearchService({ detector, camera });
    const { assistant } = speakingAssistant({ search, camera });

    const unsupported = await assistant.handleUtterance('Find my dragon.');
    expect(unsupported.lastResponse).toBe('I cannot currently identify that object.');
    expect(search.getStatus().active).toBe(false);

    const found = await assistant.handleUtterance('Find my phone.');
    expect(found.lastResponse).toBe('I can see a cell phone on your right.');

    const cancelled = await assistant.handleUtterance('Stop searching.');
    expect(cancelled.lastResponse).toBe('I stopped searching.');
    expect(search.getStatus().active).toBe(false);

    await assistant.handleUtterance('Find my phone.');
    const stopped = await assistant.handleUtterance('Stop camera.');
    expect(stopped.lastResponse).toBe('The camera stopped, so I stopped searching.');
    expect(search.getStatus().active).toBe(false);

    const unread = await assistant.handleUtterance('Read this text.');
    expect(unread.lastResponse).toBe('This feature is not available yet.');
  });

  it('requires a yes before searching for a laptop when the person said computer', async () => {
    const detector = visionDouble({ detections: [detection('laptop', 140)] });
    const search = new ObjectSearchService({ detector });
    const { assistant } = speakingAssistant({ search });

    const asked = await assistant.handleUtterance('Find my computer.');
    expect(asked.lastResponse).toMatch(/Say yes to accept that/);
    expect(search.getStatus()).toMatchObject({ active: false, label: 'laptop' });

    const accepted = await assistant.handleUtterance('yes');
    expect(accepted.lastResponse).toBe('I can see a laptop in the center.');
    expect(search.getStatus().active).toBe(true);
  });
});
