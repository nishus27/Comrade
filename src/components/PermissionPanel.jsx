import { useState } from 'react';
import { useAnnounce } from '../a11y/Announcer.jsx';
import { useI18n } from '../i18n/useI18n.js';
import { useAppState } from '../state/AppStateProvider.jsx';
import { Button } from './Button.jsx';
import { RichText } from './RichText.jsx';

const PERMISSION_KINDS = [
  {
    kind: 'microphone',
    actionKey: 'onboarding.allowMic',
    whyKey: 'permissions.micWhy',
    useKey: 'permissions.micUse',
  },
  {
    kind: 'camera',
    actionKey: 'onboarding.allowCamera',
    whyKey: 'permissions.cameraWhy',
    useKey: 'permissions.cameraUse',
  },
];

export function PermissionPanel() {
  const { t } = useI18n();
  const announce = useAnnounce();
  const { permissionStatus, permissionPending, requestPermission } = useAppState();
  const [notes, setNotes] = useState({});

  async function onRequest(kind) {
    announce(t('permissions.requesting'));
    const result = await requestPermission(kind);
    const permission = t(`permissions.${kind}`);
    if (result.state === 'granted') {
      setNotes((current) => ({ ...current, [kind]: 'granted' }));
      announce(t('announce.permissionGranted', { permission }));
      return;
    }
    setNotes((current) => ({ ...current, [kind]: result.state }));
    if (result.state === 'denied') {
      announce(t('announce.permissionDenied', { permission }), { priority: 'assertive' });
      return;
    }
    announce(t('announce.permissionUnavailable', { permission }), { priority: 'assertive' });
  }

  return (
    <div className="permission-panel">
      <p className="permission-panel__note">{t('permissions.testNote')}</p>
      <ul className="permission-list">
        {PERMISSION_KINDS.map(({ kind, actionKey, whyKey, useKey }) => {
          const state = permissionStatus[kind] || 'unknown';
          const note = notes[kind];
          return (
            <li key={kind} className="permission-item">
              <h3>{t(`permissions.${kind}`)}</h3>
              <p>
                <RichText text={t(whyKey)} />
              </p>
              <p>
                <RichText text={t(useKey)} />
              </p>
              <p>
                <span className="status-kicker">{t('permissions.statusLabel')}</span>{' '}
                <strong>{t(stateKey(state))}</strong>
              </p>
              {permissionPending === kind ? <p>{t('permissions.requesting')}</p> : null}
              {note === 'granted' ? <p>{t('permissions.grantedNote')}</p> : null}
              {state === 'denied' ? (
                <p className="message message--error" role="alert">
                  {t('permissions.deniedHelp')}
                </p>
              ) : null}
              {state === 'unsupported' || state === 'unavailable' ? <p>{t('permissions.unsupportedHelp')}</p> : null}
              <Button
                variant="secondary"
                onClick={() => onRequest(kind)}
                aria-busy={permissionPending === kind}
                disabled={permissionPending !== null}
              >
                {t(actionKey)}
              </Button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function stateKey(state) {
  const known = ['unknown', 'prompt', 'granted', 'denied', 'unsupported', 'unavailable'];
  return known.includes(state) ? `permissions.${state}` : 'permissions.unknown';
}
