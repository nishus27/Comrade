/** Visible Home status. Wake and command labels are hidden unless capture is actually on. */
export function microphoneState(status) {
  if (status.state === 'ERROR') return 'unavailable';
  if (status.backgroundPaused) return 'background';
  if (status.state === 'WAITING_FOR_WAKE_WORD' || status.state === 'COMMAND_LISTENING' || status.state === 'SLEEPING') {
    return 'on';
  }
  if (status.state === 'SPEAKING' || status.state === 'PROCESSING') return 'paused';
  return 'off';
}

export function displayStateKey(status) {
  const capture = status.state === 'WAITING_FOR_WAKE_WORD' || status.state === 'COMMAND_LISTENING';
  if (capture && (status.backgroundPaused || microphoneState(status) !== 'on')) return 'CAPTURE_PAUSED';
  return status.state || 'IDLE';
}

export function displayDetailKey(status) {
  if (displayStateKey(status) !== 'CAPTURE_PAUSED') return status.state || 'IDLE';
  return status.backgroundPaused ? 'BACKGROUND' : 'CAPTURE_PAUSED';
}
