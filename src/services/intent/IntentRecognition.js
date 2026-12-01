import { getLanguage, isSupportedLanguage } from '../../i18n/languages.js';

export const INTENTS = Object.freeze([
  'GREETING',
  'HELP',
  'DESCRIBE_SURROUNDINGS',
  'FIND_OBJECT',
  'READ_TEXT',
  'READ_LABEL',
  'READ_DOCUMENT',
  'READ_AGAIN',
  'READ_SLOWLY',
  'STOP_READING',
  'CONTINUE_READING',
  'REPEAT_RESPONSE',
  'STOP_SPEAKING',
  'STOP_LISTENING',
  'GO_TO_SLEEP',
  'WAKE_UP',
  'GOODBYE',
  'CHANGE_LANGUAGE',
  'START_CAMERA',
  'STOP_CAMERA',
  'SWITCH_CAMERA',
  'CANCEL_SEARCH',
  'UNKNOWN',
]);

const PHRASES = Object.freeze({
  'en-IN': [
    ['GREETING', 'hey comrade'],
    ['GREETING', 'hello comrade'],
    ['GREETING', 'hi comrade'],
    ['GREETING', 'hello'],
    ['HELP', 'help me'],
    ['HELP', 'help'],
    ['DESCRIBE_SURROUNDINGS', 'describe my surroundings'],
    ['DESCRIBE_SURROUNDINGS', 'describe the surroundings'],
    ['DESCRIBE_SURROUNDINGS', 'what is around me'],
    ['READ_TEXT', 'read this text'],
    ['READ_TEXT', 'read the text'],
    ['READ_TEXT', 'read this'],
    ['READ_LABEL', 'read this label'],
    ['READ_LABEL', 'read the label'],
    ['READ_DOCUMENT', 'read this document'],
    ['READ_DOCUMENT', 'read the document'],
    ['READ_AGAIN', 'read again'],
    ['READ_SLOWLY', 'read slowly'],
    ['STOP_READING', 'stop reading'],
    ['CONTINUE_READING', 'continue reading'],
    ['REPEAT_RESPONSE', 'say that again'],
    ['REPEAT_RESPONSE', 'repeat that'],
    ['REPEAT_RESPONSE', 'repeat'],
    ['STOP_SPEAKING', 'stop speaking'],
    ['STOP_SPEAKING', 'stop talking'],
    ['STOP_LISTENING', 'stop listening'],
    ['GO_TO_SLEEP', 'go to sleep'],
    ['WAKE_UP', 'wake up'],
    ['GOODBYE', 'goodbye'],
    ['GOODBYE', 'good bye'],
    ['GOODBYE', 'bye comrade'],
    ['CHANGE_LANGUAGE', 'speak in hindi', 'hi-IN'],
    ['CHANGE_LANGUAGE', 'speak in marathi', 'mr-IN'],
    ['CHANGE_LANGUAGE', 'speak in english', 'en-IN'],
    ['CHANGE_LANGUAGE', 'change language to hindi', 'hi-IN'],
    ['CHANGE_LANGUAGE', 'change language to marathi', 'mr-IN'],
    ['CHANGE_LANGUAGE', 'change language to english', 'en-IN'],
    ['START_CAMERA', 'start camera'],
    ['START_CAMERA', 'start the camera'],
    ['START_CAMERA', 'open camera'],
    ['START_CAMERA', 'open the camera'],
    ['START_CAMERA', 'turn on camera'],
    ['START_CAMERA', 'turn on the camera'],
    ['START_CAMERA', 'turn the camera on'],
    ['START_CAMERA', 'turn camera on'],
    ['STOP_CAMERA', 'stop camera'],
    ['STOP_CAMERA', 'close camera'],
    ['SWITCH_CAMERA', 'switch camera'],
    ['CANCEL_SEARCH', 'stop searching'],
    ['CANCEL_SEARCH', 'cancel search'],
    ['CANCEL_SEARCH', 'cancel the search'],
    ['CANCEL_SEARCH', 'stop looking'],
    ['CANCEL_SEARCH', 'stop the search'],
  ],
  'hi-IN': [
    ['GREETING', 'नमस्ते कॉमरेड'],
    ['GREETING', 'नमस्ते कॉम्रेड'],
    ['GREETING', 'नमस्ते कामरेड'],
    ['GREETING', 'नमस्ते'],
    ['HELP', 'मेरी मदद करो'],
    ['HELP', 'मदद करो'],
    ['DESCRIBE_SURROUNDINGS', 'मेरे आसपास क्या है'],
    ['DESCRIBE_SURROUNDINGS', 'मेरे आस पास क्या है'],
    ['DESCRIBE_SURROUNDINGS', 'आसपास क्या है'],
    ['DESCRIBE_SURROUNDINGS', 'आस पास क्या है'],
    ['READ_TEXT', 'यह टेक्स्ट पढ़ो'],
    ['READ_TEXT', 'यह पाठ पढ़ो'],
    ['READ_TEXT', 'टेक्स्ट पढ़ो'],
    ['READ_TEXT', 'इसे पढ़ो'],
    ['READ_LABEL', 'यह लेबल पढ़ो'],
    ['READ_DOCUMENT', 'यह दस्तावेज़ पढ़ो'],
    ['READ_DOCUMENT', 'यह दस्तावेज पढ़ो'],
    ['READ_AGAIN', 'फिर से पढ़ो'],
    ['READ_SLOWLY', 'धीरे पढ़ो'],
    ['STOP_READING', 'पढ़ना बंद करो'],
    ['CONTINUE_READING', 'पढ़ना जारी रखो'],
    ['REPEAT_RESPONSE', 'दोबारा बोलो'],
    ['REPEAT_RESPONSE', 'दोबारा बोल'],
    ['REPEAT_RESPONSE', 'फिर से बोलो'],
    ['STOP_SPEAKING', 'बोलना बंद करो'],
    ['STOP_SPEAKING', 'बोलना बंद कर'],
    ['STOP_LISTENING', 'सुनना बंद करो'],
    ['STOP_LISTENING', 'सुनना बंद कर'],
    ['GO_TO_SLEEP', 'सो जाओ'],
    ['WAKE_UP', 'जागो'],
    ['GOODBYE', 'अलविदा'],
    ['GOODBYE', 'बाय'],
    ['CHANGE_LANGUAGE', 'हिंदी में बोलो', 'hi-IN'],
    ['CHANGE_LANGUAGE', 'मराठी में बोलो', 'mr-IN'],
    ['CHANGE_LANGUAGE', 'अंग्रेजी में बोलो', 'en-IN'],
    ['START_CAMERA', 'कैमरा चालू करो'],
    ['START_CAMERA', 'कैमरा चालू कर'],
    ['START_CAMERA', 'कैमरा शुरू करो'],
    ['STOP_CAMERA', 'कैमरा बंद करो'],
    ['STOP_CAMERA', 'कैमरा बंद कर'],
    ['SWITCH_CAMERA', 'कैमरा बदलो'],
    ['CANCEL_SEARCH', 'खोज बंद करो'],
    ['CANCEL_SEARCH', 'खोजना बंद करो'],
    ['CANCEL_SEARCH', 'ढूंढना बंद करो'],
  ],
  'mr-IN': [
    ['GREETING', 'नमस्कार कॉम्रेड'],
    ['GREETING', 'नमस्कार कॉमरेड'],
    ['GREETING', 'नमस्कार'],
    ['HELP', 'मला मदत करा'],
    ['HELP', 'मदत करा'],
    ['DESCRIBE_SURROUNDINGS', 'माझ्या आजूबाजूला काय आहे'],
    ['DESCRIBE_SURROUNDINGS', 'आजूबाजूला काय आहे'],
    ['READ_TEXT', 'हा मजकूर वाचा'],
    ['READ_TEXT', 'मजकूर वाचा'],
    ['REPEAT_RESPONSE', 'पुन्हा सांगा'],
    ['REPEAT_RESPONSE', 'परत सांगा'],
    ['STOP_SPEAKING', 'बोलणे बंद करा'],
    ['STOP_LISTENING', 'ऐकणे बंद करा'],
    ['GO_TO_SLEEP', 'झोप जा'],
    ['WAKE_UP', 'उठ'],
    ['GOODBYE', 'निरोप'],
    ['CHANGE_LANGUAGE', 'हिंदीत बोला', 'hi-IN'],
    ['CHANGE_LANGUAGE', 'मराठीत बोला', 'mr-IN'],
    ['CHANGE_LANGUAGE', 'इंग्रजीत बोला', 'en-IN'],
    ['START_CAMERA', 'कॅमेरा सुरू करा'],
    ['STOP_CAMERA', 'कॅमेरा बंद करा'],
    ['SWITCH_CAMERA', 'कॅमेरा बदला'],
    ['CANCEL_SEARCH', 'शोध बंद करा'],
  ],
});

const ENGLISH_FIND =
  /(?:^|\s)(?:please\s+)?(?:find|look for|search for|where is|can you see|do you see)\s+(?:my\s+|the\s+|a\s+|an\s+)?(\S(?:.*\S)?)$/;
const HINDI_OWNED_FIND =
  /(?:मेरी|मेरा|मेरे)\s+(\S(?:.*\S)?)\s+(?:ढूंढो|ढूंढें|ढूंढ|खोजो|खोजें|खोज|कहां है|कहां हैं)$/;
const HINDI_BARE_FIND =
  /^(?:कृपया\s+)?(\S(?:.*\S)?)\s+(?:ढूंढो|ढूंढें|ढूंढ|खोजो|खोजें|खोज|कहां है|कहां हैं)$/;
const MARATHI_FIND = /^(?:माझी|माझा|माझे)\s+(.+?)\s+(?:शोधा|शोधावे|बघा|कुठे आहे)$/;

function matchFindEntity(text, language) {
  if (!text) return null;
  if (language === 'hi-IN') {
    return text.match(HINDI_OWNED_FIND)?.[1]?.trim() ?? text.match(HINDI_BARE_FIND)?.[1]?.trim() ?? null;
  }
  if (language === 'mr-IN') return text.match(MARATHI_FIND)?.[1]?.trim() ?? null;
  return text.match(ENGLISH_FIND)?.[1]?.trim() ?? null;
}

export function normalizeUtterance(text) {
  return String(text ?? '')
    .normalize('NFC')
    .replace(/\u0901/g, '\u0902')
    .replace(/\u093c/g, '')
    .replace(/[।॥!?.,;:“”‘’"'()[\]{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[A-Za-z]+/g, (word) => word.toLowerCase());
}

export function chooseMatch(matches) {
  if (!matches.length) {
    return { intent: 'UNKNOWN', confidence: 'none', alternatives: [] };
  }
  const best = Math.max(...matches.map((item) => item.score));
  const top = matches.filter((item) => item.score === best);
  const alternatives = [...new Set(top.map((item) => item.intent))];
  if (alternatives.length > 1) {
    return { intent: 'AMBIGUOUS', confidence: 'ambiguous', alternatives };
  }
  return { ...top[0], confidence: 'match', alternatives };
}

function containsPhrase(utterance, phrase) {
  const expected = normalizeUtterance(phrase);
  return utterance === expected || ` ${utterance} `.includes(` ${expected} `);
}

export class IntentRecognition {
  getAvailability() {
    return {
      implemented: true,
      local: true,
      intents: INTENTS,
    };
  }

  getPlannedIntents() {
    return INTENTS;
  }

  recognize(utterance, language = 'en-IN') {
    const selected = isSupportedLanguage(language) ? language : 'en-IN';
    const text = normalizeUtterance(utterance);
    const matches = [];

    const entity = matchFindEntity(text, selected);
    if (entity) {
      matches.push({
        intent: 'FIND_OBJECT',
        score: text.length,
        entity,
        targetLanguage: null,
        phrase: text,
      });
    }

    for (const [intent, phrase, targetLanguage = null] of PHRASES[selected] ?? []) {
      if (!text || !containsPhrase(text, phrase)) continue;
      matches.push({
        intent,
        score: phrase.length,
        entity: targetLanguage ? getLanguage(targetLanguage).englishName : null,
        targetLanguage,
        phrase,
      });
    }

    const chosen = chooseMatch(matches);
    const clarify = chosen.intent === 'UNKNOWN' || chosen.intent === 'AMBIGUOUS';
    return {
      implemented: true,
      status: clarify ? 'clarify' : 'recognized',
      intent: chosen.intent,
      confidence: chosen.confidence,
      entity: chosen.entity ?? null,
      targetLanguage: chosen.targetLanguage ?? null,
      alternatives: chosen.alternatives,
      language: selected,
      text,
      originalText: String(utterance ?? ''),
    };
  }
}
