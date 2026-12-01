import { Fragment } from 'react';
import { WAKE_PHRASE } from '../services/voice/wakePhrase.js';

export function RichText({ text }) {
  if (!text?.includes(WAKE_PHRASE)) return text;
  const parts = text.split(WAKE_PHRASE);
  return parts.map((part, index) => (
    <Fragment key={`${index}-${part.slice(0, 16)}`}>
      {index > 0 ? <span lang="en">{WAKE_PHRASE}</span> : null}
      {part}
    </Fragment>
  ));
}
