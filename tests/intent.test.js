import { describe, expect, it } from 'vitest';
import { chooseMatch, IntentRecognition } from '../src/services/intent/IntentRecognition.js';
import { assistantResponse, RESPONSES, responseFor } from '../src/services/intent/responses.js';
import { assertTransition, canTransition } from '../src/services/voice/assistantStates.js';

const intent = new IntentRecognition();
const devanagari = /[\u0900-\u097F]/;

describe('intent recognition', () => {
  it.each([
    ['Hello Comrade.', 'en-IN', 'GREETING', null],
    ['Help me.', 'en-IN', 'HELP', null],
    ['Describe my surroundings.', 'en-IN', 'DESCRIBE_SURROUNDINGS', null],
    ['Find my bottle.', 'en-IN', 'FIND_OBJECT', 'bottle'],
    ['Where is my laptop?', 'en-IN', 'FIND_OBJECT', 'laptop'],
    ['Can you see a chair?', 'en-IN', 'FIND_OBJECT', 'chair'],
    ['Find my phone.', 'en-IN', 'FIND_OBJECT', 'phone'],
    ['Look for my bag.', 'en-IN', 'FIND_OBJECT', 'bag'],
    ['Find my water bottle.', 'en-IN', 'FIND_OBJECT', 'water bottle'],
    ['Stop searching.', 'en-IN', 'CANCEL_SEARCH', null],
    ['Read this text.', 'en-IN', 'READ_TEXT', null],
    ['Read this label.', 'en-IN', 'READ_LABEL', null],
    ['Read this document.', 'en-IN', 'READ_DOCUMENT', null],
    ['Read again.', 'en-IN', 'READ_AGAIN', null],
    ['Read slowly.', 'en-IN', 'READ_SLOWLY', null],
    ['Stop reading.', 'en-IN', 'STOP_READING', null],
    ['Continue reading.', 'en-IN', 'CONTINUE_READING', null],
    ['Repeat.', 'en-IN', 'REPEAT_RESPONSE', null],
    ['Stop speaking.', 'en-IN', 'STOP_SPEAKING', null],
    ['Stop listening.', 'en-IN', 'STOP_LISTENING', null],
    ['Go to sleep.', 'en-IN', 'GO_TO_SLEEP', null],
    ['Wake up.', 'en-IN', 'WAKE_UP', null],
    ['Start camera.', 'en-IN', 'START_CAMERA', null],
    ['START CAMERA!', 'en-IN', 'START_CAMERA', null],
    ['Open camera.', 'en-IN', 'START_CAMERA', null],
    ['Turn on camera.', 'en-IN', 'START_CAMERA', null],
    ['Turn the camera on.', 'en-IN', 'START_CAMERA', null],
    ['Stop camera.', 'en-IN', 'STOP_CAMERA', null],
    ['Close camera.', 'en-IN', 'STOP_CAMERA', null],
    ['Switch camera.', 'en-IN', 'SWITCH_CAMERA', null],
    ['Hey Comrade.', 'en-IN', 'GREETING', null],
    ['Speak in Hindi.', 'en-IN', 'CHANGE_LANGUAGE', 'Hindi'],
    ['Speak in Marathi.', 'en-IN', 'CHANGE_LANGUAGE', 'Marathi'],
    ['नमस्ते कॉमरेड।', 'hi-IN', 'GREETING', null],
    ['मेरी मदद करो।', 'hi-IN', 'HELP', null],
    ['मेरे आसपास क्या है?', 'hi-IN', 'DESCRIBE_SURROUNDINGS', null],
    ['मेरी बोतल ढूंढो।', 'hi-IN', 'FIND_OBJECT', 'बोतल'],
    ['मेरा लैपटॉप कहाँ है?', 'hi-IN', 'FIND_OBJECT', 'लैपटॉप'],
    ['मेरी कुर्सी खोजो।', 'hi-IN', 'FIND_OBJECT', 'कुर्सी'],
    ['मेरा फोन ढूंढो।', 'hi-IN', 'FIND_OBJECT', 'फोन'],
    ['खोज बंद करो।', 'hi-IN', 'CANCEL_SEARCH', null],
    ['मेरी बोतल ढूँढो।', 'hi-IN', 'FIND_OBJECT', 'बोतल'],
    ['नमस्ते कामरेड', 'hi-IN', 'GREETING', null],
    ['यह टेक्स्ट पढ़ो।', 'hi-IN', 'READ_TEXT', null],
    ['इसे पढ़ो।', 'hi-IN', 'READ_TEXT', null],
    ['यह लेबल पढ़ो।', 'hi-IN', 'READ_LABEL', null],
    ['यह दस्तावेज़ पढ़ो।', 'hi-IN', 'READ_DOCUMENT', null],
    ['फिर से पढ़ो।', 'hi-IN', 'READ_AGAIN', null],
    ['धीरे पढ़ो।', 'hi-IN', 'READ_SLOWLY', null],
    ['पढ़ना बंद करो।', 'hi-IN', 'STOP_READING', null],
    ['पढ़ना जारी रखो।', 'hi-IN', 'CONTINUE_READING', null],
    ['दोबारा बोलो।', 'hi-IN', 'REPEAT_RESPONSE', null],
    ['बोलना बंद करो।', 'hi-IN', 'STOP_SPEAKING', null],
    ['सुनना बंद करो।', 'hi-IN', 'STOP_LISTENING', null],
    ['सो जाओ।', 'hi-IN', 'GO_TO_SLEEP', null],
    ['जागो।', 'hi-IN', 'WAKE_UP', null],
    ['कैमरा चालू करो।', 'hi-IN', 'START_CAMERA', null],
    ['कैमरा बंद करो।', 'hi-IN', 'STOP_CAMERA', null],
    ['कैमरा बदलो।', 'hi-IN', 'SWITCH_CAMERA', null],
    ['नमस्कार कॉम्रेड।', 'mr-IN', 'GREETING', null],
    ['मला मदत करा।', 'mr-IN', 'HELP', null],
    ['माझ्या आजूबाजूला काय आहे?', 'mr-IN', 'DESCRIBE_SURROUNDINGS', null],
    ['माझी बाटली शोधा।', 'mr-IN', 'FIND_OBJECT', 'बाटली'],
    ['हा मजकूर वाचा।', 'mr-IN', 'READ_TEXT', null],
    ['पुन्हा सांगा।', 'mr-IN', 'REPEAT_RESPONSE', null],
    ['बोलणे बंद करा।', 'mr-IN', 'STOP_SPEAKING', null],
    ['ऐकणे बंद करा।', 'mr-IN', 'STOP_LISTENING', null],
    ['झोप जा।', 'mr-IN', 'GO_TO_SLEEP', null],
    ['उठ।', 'mr-IN', 'WAKE_UP', null],
    ['कॅमेरा सुरू करा.', 'mr-IN', 'START_CAMERA', null],
    ['कॅमेरा बंद करा.', 'mr-IN', 'STOP_CAMERA', null],
    ['कॅमेरा बदला.', 'mr-IN', 'SWITCH_CAMERA', null],
  ])('recognizes %s', (phrase, language, name, entity) => {
    const result = intent.recognize(phrase, language);
    expect(result.implemented).toBe(true);
    expect(result.intent).toBe(name);
    expect(result.language).toBe(language);
    expect(result.entity).toBe(entity);
  });

  it('asks for clarification when a command is ambiguous or unknown', () => {
    expect(intent.recognize('stop', 'en-IN')).toMatchObject({ intent: 'UNKNOWN', status: 'clarify' });
    expect(
      chooseMatch([
        { intent: 'STOP_SPEAKING', score: 4, phrase: 'stop' },
        { intent: 'STOP_LISTENING', score: 4, phrase: 'stop' },
      ]),
    ).toMatchObject({ intent: 'AMBIGUOUS' });
    expect(responseFor({ intent: 'UNKNOWN' }, 'en-IN')).toBe(assistantResponse('en-IN', 'clarify'));
  });

  it('selects the reply in the selected language and keeps its script', () => {
    expect(responseFor({ intent: 'GREETING' }, 'en-IN')).toBe('Hello! I am COMRADE. How can I help you?');
    expect(responseFor({ intent: 'GREETING' }, 'hi-IN')).toBe('नमस्ते! मैं COMRADE हूँ। मैं आपकी कैसे मदद कर सकता हूँ?');
    expect(responseFor({ intent: 'GREETING' }, 'mr-IN')).toBe('नमस्कार! मी COMRADE आहे. मी तुमची कशी मदत करू शकतो?');
    expect(responseFor({ intent: 'DESCRIBE_SURROUNDINGS' }, 'en-IN')).toBe('This feature is not available yet.');
    expect(responseFor({ intent: 'FIND_OBJECT' }, 'hi-IN')).toBeNull();
    expect(responseFor({ intent: 'READ_TEXT' }, 'mr-IN')).toBeNull();
    expect(responseFor({ intent: 'DESCRIBE_SURROUNDINGS' }, 'mr-IN')).toBe('हे वैशिष्ट्य अद्याप उपलब्ध नाही.');
    expect(responseFor({ intent: 'START_CAMERA' }, 'en-IN')).toBeNull();
    expect(responseFor({ intent: 'DESCRIBE_SURROUNDINGS' }, 'hi-IN')).toBe('यह सुविधा अभी उपलब्ध नहीं है।');
    expect(responseFor({ intent: 'CHANGE_LANGUAGE', targetLanguage: 'hi-IN' }, 'en-IN')).toBe(
      assistantResponse('hi-IN', 'languageChanged'),
    );

    for (const [key, values] of Object.entries(RESPONSES)) {
      expect(values['hi-IN'], key).toMatch(devanagari);
      expect(values['mr-IN'], key).toMatch(devanagari);
      expect(values['hi-IN']).not.toBe(values['en-IN']);
    }
  });

  it('does not match an English command with the Hindi dictionary', () => {
    expect(intent.recognize('Hello Comrade.', 'hi-IN').intent).toBe('UNKNOWN');
  });
});

describe('assistant state machine', () => {
  it('allows the listening cycle and rejects skipped permission', () => {
    expect(canTransition('IDLE', 'REQUESTING_PERMISSION')).toBe(true);
    expect(canTransition('REQUESTING_PERMISSION', 'LOADING_MODEL')).toBe(true);
    expect(canTransition('LOADING_MODEL', 'WAITING_FOR_WAKE_WORD')).toBe(true);
    expect(canTransition('WAITING_FOR_WAKE_WORD', 'SPEAKING')).toBe(true);
    expect(canTransition('SPEAKING', 'COMMAND_LISTENING')).toBe(true);
    expect(canTransition('COMMAND_LISTENING', 'PROCESSING')).toBe(true);
    expect(canTransition('PROCESSING', 'SPEAKING')).toBe(true);
    expect(canTransition('SPEAKING', 'WAITING_FOR_WAKE_WORD')).toBe(true);
    expect(canTransition('WAITING_FOR_WAKE_WORD', 'SLEEPING')).toBe(true);
    expect(canTransition('SLEEPING', 'WAITING_FOR_WAKE_WORD')).toBe(true);
    expect(canTransition('IDLE', 'WAITING_FOR_WAKE_WORD')).toBe(false);
    expect(canTransition('IDLE', 'COMMAND_LISTENING')).toBe(false);
    expect(() => assertTransition('SPEAKING', 'PROCESSING')).toThrow(/Invalid assistant transition/);
  });
});
