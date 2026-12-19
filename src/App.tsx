import { useEffect, useState, type FormEvent } from 'react';
import { HashRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { signOut } from 'firebase/auth';
import { auth } from './lib/firebase';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Protected } from './components/Protected';
import { LoginPage } from './pages/Login';
import { JoinPage } from './pages/Join';
import { SearchBox } from './components/SearchBox';
import { TreeView } from './components/TreeView';
import { PersonPanel } from './components/PersonPanel';
import { createPerson, subscribePeople, validatePerson } from './lib/db';
import type { Person } from './types';

function TreePage() {
  const navigate = useNavigate();
  const [people, setPeople] = useState<Person[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [centerRequest, setCenterRequest] = useState<{ id: string; nonce: number } | null>(null);
  const [firstName, setFirstName] = useState('');
  const [error, setError] = useState('');

  useEffect(() => subscribePeople(setPeople), []);

  const selected = selectedId ? people.find((person) => person.id === selectedId) ?? null : null;

  function pick(person: Person) {
    setSelectedId(person.id);
    setCenterRequest({ id: person.id, nonce: Date.now() });
  }

  async function addFirst(event: FormEvent) {
    event.preventDefault();
    setError('');
    const validation = validatePerson({ name: firstName, parentIds: [], partnerIds: [] });
    if (validation) {
      setError(validation);
      return;
    }
    try {
      const person = await createPerson({ name: firstName.trim() });
      setFirstName('');
      setSelectedId(person.id);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to add person.');
    }
  }

  async function signOutNow() {
    await signOut(auth);
    navigate('/login');
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <h1>Family Tree</h1>
        <SearchBox people={people} onPick={pick} />
        <button type="button" onClick={signOutNow}>Sign out</button>
      </header>
      <div className="workspace">
        {people.length === 0 ? (
          <section className="empty-state card">
            <h2>Add the first person</h2>
            <form onSubmit={addFirst}>
              <label>Name<input value={firstName} onChange={(event) => setFirstName(event.target.value)} maxLength={100} required /></label>
              {error && <div role="alert" className="error">{error}</div>}
              <button className="primary" type="submit">Add person</button>
            </form>
          </section>
        ) : (
          <>
            <TreeView people={people} selectedId={selectedId} onSelect={setSelectedId} centerRequest={centerRequest} />
            {selected && <PersonPanel person={selected} people={people} onClose={() => setSelectedId(null)} />}
          </>
        )}
      </div>
    </main>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <HashRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/join" element={<JoinPage />} />
          <Route element={<Protected />}>
            <Route path="/" element={<TreePage />} />
          </Route>
        </Routes>
      </HashRouter>
    </AuthProvider>
  );
}
