import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { Person } from '../types';

type Props = {
  people: Person[];
  onPick: (person: Person) => void;
};

export function SearchBox({ people, onPick }: Props) {
  const [query, setQuery] = useState('');
  const [showResults, setShowResults] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const results = useMemo(() => {
    const value = query.trim().toLowerCase();
    if (!value) return [];
    return people.filter((person) =>
      person.name.toLowerCase().includes(value) || (person.notes ?? '').toLowerCase().includes(value),
    ).slice(0, 8);
  }, [people, query]);

  useEffect(() => {
    if (!showResults) return;
    function dismissOutside(event: PointerEvent) {
      if (event.target instanceof Node && !formRef.current?.contains(event.target)) setShowResults(false);
    }
    document.addEventListener('pointerdown', dismissOutside);
    return () => document.removeEventListener('pointerdown', dismissOutside);
  }, [showResults]);

  function pick(person: Person) {
    setQuery('');
    setShowResults(false);
    inputRef.current?.focus({ preventScroll: true });
    onPick(person);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (results[0]) pick(results[0]);
  }

  return (
    <form ref={formRef} className="search" role="search" onSubmit={submit}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setShowResults(false);
      }}
      onKeyDown={(event) => { if (event.key === 'Escape') setShowResults(false); }}
    >
      <label htmlFor="person-search">Search people</label>
      <input
        id="person-search"
        ref={inputRef}
        type="search"
        value={query}
        onChange={(event) => { setQuery(event.target.value); setShowResults(true); }}
        onFocus={() => setShowResults(true)}
        placeholder="Search people"
        autoComplete="off"
        enterKeyHint="search"
        aria-controls="search-results"
        aria-expanded={showResults && Boolean(query)}
      />
      {showResults && query && (
        <ul id="search-results" className="search-results">
          {results.map((person) => (
            <li key={person.id}>
              <button type="button" onClick={() => pick(person)}>{person.name}</button>
            </li>
          ))}
          {results.length === 0 && <li className="muted">No matches</li>}
        </ul>
      )}
    </form>
  );
}
