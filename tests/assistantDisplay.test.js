import { describe, expect, it } from 'vitest';
import { displayStateKey } from '../src/screens/assistantDisplay.js';

describe('home status labels', () => {
  it('hides wake and command labels when the microphone is off or recognition is paused', () => {
    expect(displayStateKey({ state: 'IDLE' })).toBe('IDLE');
    expect(displayStateKey({ state: 'LOADING_MODEL' })).toBe('LOADING_MODEL');
    expect(displayStateKey({ state: 'SPEAKING' })).toBe('SPEAKING');
    expect(displayStateKey({ state: 'PROCESSING' })).toBe('PROCESSING');
    expect(displayStateKey({ state: 'SLEEPING' })).toBe('SLEEPING');
    expect(displayStateKey({ state: 'ERROR' })).toBe('ERROR');
    expect(displayStateKey({ state: 'WAITING_FOR_WAKE_WORD' })).toBe('WAITING_FOR_WAKE_WORD');
    expect(displayStateKey({ state: 'COMMAND_LISTENING' })).toBe('COMMAND_LISTENING');
    expect(displayStateKey({ state: 'WAITING_FOR_WAKE_WORD', backgroundPaused: true })).toBe('CAPTURE_PAUSED');
    expect(displayStateKey({ state: 'COMMAND_LISTENING', backgroundPaused: true })).toBe('CAPTURE_PAUSED');
  });
});