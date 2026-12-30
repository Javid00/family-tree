import { useState } from 'react';
import { gregorianToPersian, persianMonths, persianToGregorian, toLatinDigits } from '../lib/persianDate';

type Props = { label: string; value: string; onChange: (isoDate: string) => void };
type Draft = { year: string; month: string; day: string };

function toDraft(iso: string): Draft {
  const date = iso ? gregorianToPersian(iso) : null;
  return date
    ? { year: String(date.year), month: String(date.month), day: String(date.day) }
    : { year: '', month: '', day: '' };
}

function convert({ year, month, day }: Draft) {
  // The year range also catches a Gregorian year typed by mistake.
  if (!/^1[1-4]\d\d$/.test(year) || !month || !/^\d{1,2}$/.test(day)) return null;
  return persianToGregorian({ year: Number(year), month: Number(month), day: Number(day) });
}

export function DateField({ label, value, onChange }: Props) {
  const [persian, setPersian] = useState(false);
  const [typed, setTyped] = useState<{ draft: Draft; value: string } | null>(null);
  // Typed parts are discarded when the parent changes the value, e.g. when the form is cleared.
  const draft = typed && typed.value === value ? typed.draft : toDraft(value);
  const started = Boolean(draft.year || draft.month || draft.day);
  const converted = convert(draft);
  const problem = started && !converted ? `${label}: enter a valid Hejri Shamsi year, month and day.` : '';

  function update(part: keyof Draft, text: string) {
    const next = { ...draft, [part]: toLatinDigits(text).trim() };
    const iso = convert(next) ?? '';
    setTyped({ draft: next, value: iso });
    onChange(iso);
  }

  return (
    <fieldset className="date-field">
      <legend>{label}</legend>
      <select
        aria-label={`${label} calendar`}
        value={persian ? 'persian' : 'gregorian'}
        onChange={(event) => {
          setPersian(event.target.value === 'persian');
          setTyped(null);
        }}
      >
        <option value="gregorian">Gregorian</option>
        <option value="persian">Hejri Shamsi (هجری شمسی)</option>
      </select>
      {persian ? (
        <>
          <div className="persian-date">
            <input
              aria-label={`${label} day`}
              placeholder="Day"
              inputMode="numeric"
              maxLength={2}
              required={started}
              value={draft.day}
              onChange={(event) => update('day', event.target.value)}
              ref={(input) => input?.setCustomValidity(problem)}
            />
            <select aria-label={`${label} month`} required={started} value={draft.month} onChange={(event) => update('month', event.target.value)}>
              <option value="">Month</option>
              {persianMonths.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}
            </select>
            <input
              aria-label={`${label} year`}
              placeholder="Year"
              inputMode="numeric"
              maxLength={4}
              required={started}
              value={draft.year}
              onChange={(event) => update('year', event.target.value)}
            />
          </div>
          {started && <small role="status">{converted ? `Gregorian: ${converted}` : 'Not a complete, valid date yet.'}</small>}
        </>
      ) : (
        <input type="date" aria-label={label} value={value} onChange={(event) => onChange(event.target.value)} />
      )}
      {(started || value) && (
        <button
          type="button"
          className="clear-date"
          aria-label={`Clear ${label.toLowerCase()}`}
          onClick={() => {
            setTyped(null);
            onChange('');
          }}
        >Clear date</button>
      )}
    </fieldset>
  );
}
