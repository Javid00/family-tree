import { useMemo, useState, type FormEvent } from 'react';
import type { Person } from '../types';

type Props = {
  people: Person[];
  onPick: (person: Person) => void;
};

export function SearchBox({ people, onPick }: Props) {
  const [query, setQuery] = useState('');
  const results = useMemo(() => {
    const value = query.trim().toLowerCase();
    if (!value) return [];
    return people.filter((person) =>
      person.name.toLowerCase().includes(value) || (person.notes ?? '').toLowerCase().includes(value),
    ).slice(0, 8);
  }, [people, query]);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (results[0]) onPick(results[0]);
  }

  return (
    <form className="search" role="search" onSubmit={submit}>
      <label htmlFor="person-search">Search people</label>
      <input
        id="person-search"
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        aria-controls="search-results"
        aria-expanded={results.length > 0}
      />
      {query && (
        <ul id="search-results" className="search-results">
          {results.map((person) => (
            <li key={person.id}>
              <button type="button" onClick={() => onPick(person)}>{person.name}</button>
            </li>
          ))}
          {results.length === 0 && <li className="muted">No matches</li>}
        </ul>
      )}
    </form>
  );
}
