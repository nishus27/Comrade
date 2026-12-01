/** States for the spoken assistant. Command listening is only used after the wake phrase. */
export const ASSISTANT_STATES = Object.freeze([
  'IDLE',
  'REQUESTING_PERMISSION',
  'LOADING_MODEL',
  'WAITING_FOR_WAKE_WORD',
  'COMMAND_LISTENING',
  'PROCESSING',
  'SPEAKING',
  'SLEEPING',
  'ERROR',
]);

const TRANSITIONS = Object.freeze({
  IDLE: ['REQUESTING_PERMISSION', 'PROCESSING', 'SPEAKING', 'ERROR'],
  REQUESTING_PERMISSION: ['LOADING_MODEL', 'IDLE', 'ERROR'],
  LOADING_MODEL: ['WAITING_FOR_WAKE_WORD', 'COMMAND_LISTENING', 'IDLE', 'ERROR'],
  WAITING_FOR_WAKE_WORD: ['SPEAKING', 'PROCESSING', 'SLEEPING', 'LOADING_MODEL', 'IDLE', 'ERROR'],
  COMMAND_LISTENING: ['PROCESSING', 'SPEAKING', 'SLEEPING', 'LOADING_MODEL', 'IDLE', 'ERROR'],
  PROCESSING: ['SPEAKING', 'COMMAND_LISTENING', 'WAITING_FOR_WAKE_WORD', 'SLEEPING', 'LOADING_MODEL', 'IDLE', 'ERROR'],
  SPEAKING: ['WAITING_FOR_WAKE_WORD', 'COMMAND_LISTENING', 'SLEEPING', 'LOADING_MODEL', 'IDLE', 'ERROR'],
  SLEEPING: ['SPEAKING', 'PROCESSING', 'WAITING_FOR_WAKE_WORD', 'IDLE', 'ERROR'],
  ERROR: ['IDLE', 'REQUESTING_PERMISSION'],
});

export function canTransition(from, to) {
  return TRANSITIONS[from]?.includes(to) ?? false;
}

export function assertTransition(from, to) {
  if (!canTransition(from, to)) {
    throw new Error(`Invalid assistant transition: ${from} -> ${to}`);
  }
}
