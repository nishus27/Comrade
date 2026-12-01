/** Development trace for the voice pipeline. It never includes microphone samples. */
export function voiceLog(event, details = {}) {
  if (import.meta.env?.DEV === false) return;
  const safe = {};
  for (const [key, value] of Object.entries(details)) {
    if (key === 'buffer' || key === 'audio' || key === 'samples') continue;
    safe[key] = value;
  }
  console.info('[comrade-voice]', event, safe);
}
