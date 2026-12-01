import { DETECTION_MODEL } from './modelCard.js';

/**
 * Maps a spoken object name to an EfficientDet-Lite0 category.
 * Direct aliases are the same category. A suggestion is never applied until the user accepts it.
 * Unrelated categories are left unmatched.
 */

const LABEL_BY_KEY = new Map(DETECTION_MODEL.labels.map((label) => [normalizeObjectName(label), label]));

/** Everyday names that mean one model category and no other. */
const ALIASES = new Map([
  ['water bottle', 'bottle'],
  ['waterbottle', 'bottle'],
  ['plastic bottle', 'bottle'],
  ['mobile phone', 'cell phone'],
  ['mobile', 'cell phone'],
  ['phone', 'cell phone'],
  ['cellphone', 'cell phone'],
  ['smart phone', 'cell phone'],
  ['smartphone', 'cell phone'],
  ['rucksack', 'backpack'],
  ['knapsack', 'backpack'],
  ['purse', 'handbag'],
  ['television', 'tv'],
  ['sofa', 'couch'],
  ['बोतल', 'bottle'],
  ['वाटर बोतल', 'bottle'],
  ['लैपटॉप', 'laptop'],
  ['लैपटाप', 'laptop'],
  ['लैपटोप', 'laptop'],
  ['कुर्सी', 'chair'],
  ['फोन', 'cell phone'],
  ['मोबाइल', 'cell phone'],
  ['मोबाइल फोन', 'cell phone'],
  ['सेल फोन', 'cell phone'],
  ['बैकपैक', 'backpack'],
  ['बाटली', 'bottle'],
  ['खुर्ची', 'chair'],
]);

/**
 * Close names that are not the model label.
 * These stay inactive until the user accepts the substitution.
 * "bag" is not here: backpack and handbag are different categories.
 */
const SUGGESTIONS = new Map([
  ['computer', 'laptop'],
  ['pc', 'laptop'],
  ['personal computer', 'laptop'],
  ['कंप्यूटर', 'laptop'],
  ['कम्प्यूटर', 'laptop'],
  ['संगणक', 'laptop'],
]);

const YES = new Set([
  'yes',
  'yeah',
  'yep',
  'ok',
  'okay',
  'sure',
  'accept',
  'yes please',
  'हां',
  'हा',
  'जी',
  'जी हां',
  'ठीक',
  'ठीक है',
  'हो',
  'होय',
]);

const NO = new Set(['no', 'nope', 'nah', 'decline', 'नहीं', 'ना', 'नाही', 'नको']);

export function normalizeObjectName(value) {
  return String(value ?? '')
    .normalize('NFC')
    .replace(/\u0901/g, '\u0902')
    .replace(/\u093c/g, '')
    .replace(/[।॥!?.,;:“”‘’"'()\-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function canonicalQuery(value) {
  let text = normalizeObjectName(value);
  text = text.replace(/^(?:please|my|the|a|an|मेरी|मेरा|मेरे|माझी|माझा|माझे)\s+/, '');
  text = text.replace(/\s+please$/, '');
  return text.trim();
}

export function matchObjectQuery(value) {
  const requested = canonicalQuery(value);
  if (!requested) return { kind: 'empty', requested: '' };
  if (LABEL_BY_KEY.has(requested)) {
    return { kind: 'match', requested, label: LABEL_BY_KEY.get(requested) };
  }
  if (ALIASES.has(requested)) {
    return { kind: 'match', requested, label: ALIASES.get(requested) };
  }
  if (SUGGESTIONS.has(requested)) {
    return { kind: 'confirm', requested, label: SUGGESTIONS.get(requested) };
  }
  return { kind: 'unsupported', requested, label: null };
}

export function confirmationAnswer(value) {
  const text = normalizeObjectName(value);
  if (YES.has(text)) return 'yes';
  if (NO.has(text)) return 'no';
  return null;
}

export function supportedObjectLabels() {
  return DETECTION_MODEL.labels;
}

export function aliasTargets() {
  return [...ALIASES.values()];
}

export function suggestionTargets() {
  return [...SUGGESTIONS.values()];
}
