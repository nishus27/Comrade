export function ChoiceGroup({ name, legend, labelledBy, hint, value, onChange, options }) {
  const hintId = hint ? `${name}-hint` : undefined;

  return (
    <fieldset className="choice-group" aria-describedby={hintId}>
      <legend className={labelledBy ? 'visually-hidden' : undefined} id={labelledBy ? undefined : `${name}-legend`}>
        {legend}
      </legend>
      {hint ? (
        <p id={hintId} className="hint">
          {hint}
        </p>
      ) : null}
      <div className="choice-group__options" role="presentation">
        {options.map((option) => {
          const selected = value === option.value;
          return (
            <label key={option.value} className={selected ? 'choice choice--selected' : 'choice'}>
              <input
                type="radio"
                name={name}
                value={option.value}
                checked={selected}
                onChange={() => onChange(option.value)}
              />
              <span className="choice__label">{option.label}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
