import { getLanguage, LANGUAGES } from '../i18n/languages.js';
import { translate } from '../i18n/translate.js';
import { useAnnounce } from '../a11y/Announcer.jsx';
import { useAppState } from '../state/AppStateProvider.jsx';
import { ChoiceGroup } from './ChoiceGroup.jsx';

export function LanguageField({ legend, hint }) {
  const { preferences, setLanguage } = useAppState();
  const announce = useAnnounce();

  const options = LANGUAGES.map((item) => ({
    value: item.id,
    label: (
      <span className="language-option">
        <span className="language-option__name" lang={item.id}>
          {item.nativeName}
        </span>
        {item.id === 'en-IN' ? null : (
          <span className="language-option__english" lang="en">
            ({item.englishName})
          </span>
        )}
      </span>
    ),
  }));

  return (
    <ChoiceGroup
      name="language"
      legend={legend}
      hint={hint}
      value={preferences.language}
      onChange={(languageId) => {
        setLanguage(languageId);
        const selected = getLanguage(languageId);
        announce(translate(languageId, 'language.changed', { language: selected.nativeName }));
      }}
      options={options}
    />
  );
}
