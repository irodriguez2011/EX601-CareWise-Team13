import { useEffect, useState } from 'react';

// − [ n ] + with a box you can type in (FR-14, FR-16), never below 1.
// To drop a planned product the plan row's × removes it (domain rule: "Remove the
// purchase instead").
// - live: every valid keystroke is reported (a draft quantity, nothing is saved yet).
// - otherwise: a typed number is reported on Enter or when the box loses focus, so typing
//   "12" does not save "1" first. +/− are always reported at once.
// An invalid entry (empty, 0, letters) puts the last good value back.
export default function QuantityStepper({ name, value, onChange, live = false, disabled = false, testId }) {
  const [text, setText] = useState(String(value));
  useEffect(() => { setText(String(value)); }, [value]);

  const parse = (raw) => (/^\d+$/.test(raw) ? Number(raw) : NaN);

  const commit = () => {
    const n = parse(text);
    if (!(n >= 1)) { setText(String(value)); return; }
    if (n !== value) onChange(n);
  };

  const type = (raw) => {
    const digits = raw.replace(/\D/g, '').slice(0, 3);
    setText(digits);
    const n = parse(digits);
    if (live && n >= 1) onChange(n);
  };

  return (
    <div className="products-stepper" role="group" aria-label={`Quantity for ${name}`}>
      <button type="button" onClick={() => onChange(value - 1)}
        disabled={disabled || value <= 1} aria-label={`Decrease quantity of ${name}`}>−</button>
      <input type="text" inputMode="numeric" value={text} disabled={disabled}
        aria-label={`Quantity of ${name}`} data-testid={testId}
        onChange={(e) => type(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } }} />
      <button type="button" onClick={() => onChange(value + 1)}
        disabled={disabled} aria-label={`Increase quantity of ${name}`}>+</button>
    </div>
  );
}
