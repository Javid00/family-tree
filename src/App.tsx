import { lazy, Suspense, useCallback, useEffect, useState, type FormEvent } from 'react';
import { HashRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { supabase } from './lib/supabase';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Protected } from './components/Protected';
import { LoginPage } from './pages/Login';
import { ResetPasswordPage } from './pages/ResetPassword';
import { JoinPage } from './pages/Join';
import { SearchBox } from './components/SearchBox';
import { ManageMembers } from './components/ManageMembers';
import { FamilyTreeIllustration } from './components/FamilyTreeIllustration';
import { PersonPanel } from './components/PersonPanel';
import { GenderSelect } from './components/GenderSelect';
import { createPerson, fetchPeople, subscribePeople, validatePerson } from './lib/db';
import {
  acceptTreeInvitation, createTreeRequest, inviteTreeMember, listAvailableTrees,
  listMyCreationRequests, listMyInvitations, listMyJoinRequests, listMyTrees,
  listPendingCreationRequests, listPendingJoinRequests, renameTree, requestTreeAccess,
  reviewCreationRequest, reviewJoinRequest,
} from './lib/trees';
import type { Gender, Person, TreeAccessRequest, TreeInvitation, TreeSummary } from './types';

const TreeView = lazy(() => import('./components/TreeView').then((module) => ({ default: module.TreeView })));

function TreePage() {
  const { user, admin } = useAuth();
  const navigate = useNavigate();
  const [people, setPeople] = useState<Person[]>([]);
  const [trees, setTrees] = useState<TreeSummary[]>([]);
  const [availableTrees, setAvailableTrees] = useState<Array<{ id: string; name: string }>>([]);
  const [invitations, setInvitations] = useState<TreeInvitation[]>([]);
  const [myCreationRequests, setMyCreationRequests] = useState<TreeAccessRequest[]>([]);
  const [pendingCreationRequests, setPendingCreationRequests] = useState<TreeAccessRequest[]>([]);
  const [myJoinRequests, setMyJoinRequests] = useState<TreeAccessRequest[]>([]);
  const [pendingJoinRequests, setPendingJoinRequests] = useState<TreeAccessRequest[]>([]);
  const [selectedTreeId, setSelectedTreeId] = useState('');
  const [tab, setTab] = useState<'tree' | 'access'>('access');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [centerRequest, setCenterRequest] = useState<{ id: string; nonce: number } | null>(null);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [gender, setGender] = useState<Gender | ''>('');
  const [treeName, setTreeName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [peopleError, setPeopleError] = useState('');
  const [accessVersion, setAccessVersion] = useState(0);

  const selectedTree = trees.find((tree) => tree.id === selectedTreeId) ?? null;
  const canManageSelected = Boolean(selectedTree && (admin || selectedTree.role === 'owner' || selectedTree.role === 'admin'));
  const userId = user?.id;

  const refreshAccess = useCallback(async () => {
    if (!userId) return;
    setError('');
    try {
      const [
        nextTrees, nextAvailable, nextInvitations, nextCreationRequests,
        nextJoinRequests, nextPendingCreation,
      ] = await Promise.all([
        listMyTrees(admin),
        listAvailableTrees(),
        listMyInvitations(),
        listMyCreationRequests(),
        listMyJoinRequests(),
        admin ? listPendingCreationRequests() : Promise.resolve([]),
      ]);
      setTrees(nextTrees);
      setAvailableTrees(nextAvailable);
      setInvitations(nextInvitations);
      setMyCreationRequests(nextCreationRequests);
      setMyJoinRequests(nextJoinRequests);
      setPendingCreationRequests(nextPendingCreation);
      setSelectedTreeId((current) => nextTrees.some((tree) => tree.id === current) ? current : (nextTrees[0]?.id ?? ''));
      setAccessVersion((current) => current + 1);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to load tree access.');
    }
  }, [admin, userId]);

  useEffect(() => {
    void refreshAccess();
  }, [refreshAccess]);

  useEffect(() => {
    let active = true;
    setPendingJoinRequests([]);
    if (canManageSelected) {
      listPendingJoinRequests(selectedTreeId)
        .then((requests) => { if (active) setPendingJoinRequests(requests); })
        .catch((caught: Error) => { if (active) setError(caught.message); });
    }
    return () => { active = false; };
  }, [accessVersion, canManageSelected, selectedTreeId]);

  useEffect(() => {
    setNewName(selectedTree?.name ?? '');
  }, [selectedTree?.id, selectedTree?.name]);

  useEffect(() => {
    setPeople([]);
    setSelectedId(null);
    setCenterRequest(null);
    if (!selectedTreeId) {
      return;
    }
    setPeopleError('');
    return subscribePeople(selectedTreeId, setPeople, setPeopleError);
  }, [selectedTreeId]);

  const refreshPeople = useCallback(async () => {
    if (!selectedTreeId) return false;
    setPeopleError('');
    try {
      setPeople(await fetchPeople(selectedTreeId, setPeopleError));
      return true;
    } catch (caught) {
      setPeopleError(caught instanceof Error ? caught.message : 'Unable to refresh people.');
      return false;
    }
  }, [selectedTreeId]);

  const selected = selectedId ? people.find((person) => person.id === selectedId) ?? null : null;

  function selectPerson(id: string) {
    setSelectedId(id);
    setCenterRequest({ id, nonce: Date.now() });
  }

  function pick(person: Person) {
    selectPerson(person.id);
  }

  function selectTreePerson(id: string) {
    if (window.matchMedia('(max-width: 700px)').matches) selectPerson(id);
    else setSelectedId(id);
  }

  async function addFirst(event: FormEvent) {
    event.preventDefault();
    setError('');
    const name = [firstName.trim(), lastName.trim()].filter(Boolean).join(' ');
    const validation = validatePerson({ name, firstName, lastName, gender: gender || undefined, parentIds: [], partnerIds: [] });
    if (validation) {
      setError(validation);
      return;
    }
    if (!gender) {
      setError('Gender is required.');
      return;
    }
    if (!selectedTreeId) return;
    try {
      const person = await createPerson(selectedTreeId, { name, firstName: firstName.trim(), lastName: lastName.trim(), gender });
      setFirstName('');
      setLastName('');
      setGender('');
      selectPerson(person.id);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to add person.');
    }
  }

  async function runAction(action: () => Promise<void>, successMessage: string) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await action();
      await refreshAccess();
      setMessage(successMessage);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The request could not be completed.');
    } finally {
      setBusy(false);
    }
  }

  async function submitTreeRequest(event: FormEvent) {
    event.preventDefault();
    await runAction(async () => {
      await createTreeRequest(treeName);
      setTreeName('');
    }, 'Tree creation request sent for platform-admin approval.');
  }

  async function submitRename(event: FormEvent) {
    event.preventDefault();
    if (!selectedTreeId) return;
    await runAction(() => renameTree(selectedTreeId, newName.trim()), 'Tree renamed.');
  }

  async function submitInvite(event: FormEvent) {
    event.preventDefault();
    if (!selectedTreeId) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const emailSent = await inviteTreeMember(selectedTreeId, inviteEmail);
      setInviteEmail('');
      await refreshAccess();
      setMessage(emailSent
        ? 'Invitation saved and email sent.'
        : 'Invitation saved. The user can sign in or create an account with that email, then accept it from Access.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to create invitation.');
    } finally {
      setBusy(false);
    }
  }

  async function signOutNow() {
    await supabase.auth.signOut();
    navigate('/login');
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <h1>Family Tree</h1>
        <div className="tree-picker">
          <label htmlFor="active-tree">Current tree</label>
          <select
            id="active-tree"
            value={selectedTreeId}
            onChange={(event) => {
              setSelectedTreeId(event.target.value);
              setSelectedId(null);
            }}
          >
            <option value="">No tree selected</option>
            {trees.map((tree) => <option key={tree.id} value={tree.id}>{tree.name}</option>)}
          </select>
        </div>
        {tab === 'tree' && selectedTreeId
          ? <SearchBox people={people} onPick={pick} />
          : <span className="signed-in-as">{user?.email}</span>}
        <button type="button" onClick={signOutNow}>Sign out</button>
      </header>
      <nav className="app-tabs" aria-label="Family tree sections">
        <button type="button" className={tab === 'tree' ? 'active' : ''} onClick={() => setTab('tree')} disabled={!selectedTreeId}>Tree</button>
        <button type="button" className={tab === 'access' ? 'active' : ''} onClick={() => setTab('access')}>Access & trees</button>
      </nav>

      {tab === 'access' ? (
        <div className="access-page">
          {error && <div role="alert" className="error">{error}</div>}
          {message && <div className="notice">{message}</div>}
          <section className="family-welcome card">
            <div>
              <p className="family-eyebrow">A PLACE FOR EVERY GENERATION</p>
              <h2>Your family story, in one place.</h2>
              <p>Connect relatives, grow your tree, and keep family memories rooted for generations to come.</p>
            </div>
            <FamilyTreeIllustration className="family-welcome-art" />
          </section>
          {!admin && (
            <section className="card access-activation">
              <div>
                <strong>Have a platform access invitation?</strong>
                <p>Claim your invitation to activate platform permissions.</p>
              </div>
              <button type="button" className="primary" onClick={() => navigate('/join')}>Activate access</button>
            </section>
          )}
          <div className="access-grid">
            <section className="card access-card">
              <h2>Your trees</h2>
              {trees.length ? (
                <ul className="access-list">
                  {trees.map((tree) => (
                    <li key={tree.id}>
                      <span><strong>{tree.name}</strong><small>{tree.role}</small></span>
                      <button type="button" onClick={() => { setSelectedTreeId(tree.id); setTab('tree'); }}>Open tree</button>
                    </li>
                  ))}
                </ul>
              ) : <p>You don’t have access to a tree yet.</p>}
              <form className="inline-form" onSubmit={submitTreeRequest}>
                <label htmlFor="new-tree-name">Request your own tree</label>
                <p>A platform admin must approve new family trees.</p>
                <input id="new-tree-name" value={treeName} onChange={(event) => setTreeName(event.target.value)} maxLength={100} required placeholder="Tree name" />
                <button className="primary" type="submit" disabled={busy}>Request tree</button>
              </form>
              {!!myCreationRequests.length && (
                <div className="request-status">
                  <strong>Your tree requests</strong>
                  {myCreationRequests.map((request) => <p key={request.id}>{request.name} — {request.status}</p>)}
                </div>
              )}
            </section>

            <section className="card access-card">
              <h2>Join a family tree</h2>
              {invitations.length ? (
                <div className="request-status">
                  <strong>Invitations</strong>
                  {invitations.map((invite) => (
                    <div className="access-action-row" key={invite.id}>
                      <span>{invite.tree_name} ({invite.role})</span>
                      <button type="button" disabled={busy} onClick={() => void runAction(
                        () => acceptTreeInvitation(invite.id), `Joined ${invite.tree_name}.`,
                      )}>Accept</button>
                    </div>
                  ))}
                </div>
              ) : <p>No pending invitations.</p>}
              {availableTrees.length ? (
                <ul className="access-list">
                  {availableTrees.map((tree) => {
                    const request = myJoinRequests.find((item) => item.tree_id === tree.id);
                    return (
                      <li key={tree.id}>
                        <span><strong>{tree.name}</strong>{request && <small>Request {request.status.toLowerCase()}</small>}</span>
                        <button
                          type="button"
                          disabled={busy || request?.status === 'pending'}
                          onClick={() => void runAction(() => requestTreeAccess(tree.id), `Access request sent to ${tree.name} admins.`)}
                        >{request?.status === 'pending' ? 'Pending' : 'Request access'}</button>
                      </li>
                    );
                  })}
                </ul>
              ) : <p>No other trees are currently available to request.</p>}
              {!!myJoinRequests.length && (
                <div className="request-status">
                  <strong>Your access requests</strong>
                  {myJoinRequests.map((request) => <p key={request.id}>{request.name} — {request.status}</p>)}
                </div>
              )}
            </section>

            {selectedTree && canManageSelected && (
              <section className="card access-card">
                <h2>Manage {selectedTree.name}</h2>
                <form className="inline-form" onSubmit={submitRename}>
                  <label htmlFor="rename-tree">Tree name</label>
                  <p>Renaming does not change who has access.</p>
                  <input id="rename-tree" value={newName} onChange={(event) => setNewName(event.target.value)} maxLength={100} required />
                  <button className="primary" type="submit" disabled={busy || !newName.trim() || newName.trim() === selectedTree.name}>Rename tree</button>
                </form>
                <form className="inline-form" onSubmit={submitInvite}>
                  <label htmlFor="invite-email">Invite by email</label>
                  <p>New users receive an email invitation. Existing users can accept it under Access & trees.</p>
                  <input id="invite-email" type="email" value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} required placeholder="family@example.com" />
                  <button className="primary" type="submit" disabled={busy}>Send invitation</button>
                </form>
                <div className="request-status">
                  <strong>Pending access requests</strong>
                  {pendingJoinRequests.length ? pendingJoinRequests.map((request) => (
                    <div className="access-action-row" key={request.id}>
                      <span>{request.name ?? request.user_id}</span>
                      <span className="button-pair">
                        <button type="button" disabled={busy} onClick={() => void runAction(
                          () => reviewJoinRequest(request.id, true), 'Access request approved.',
                        )}>Approve</button>
                        <button type="button" disabled={busy} onClick={() => void runAction(
                          () => reviewJoinRequest(request.id, false), 'Access request declined.',
                        )}>Decline</button>
                      </span>
                    </div>
                  )) : <p>No pending requests.</p>}
                </div>
                <ManageMembers
                  treeId={selectedTree.id}
                  currentUserId={userId ?? ''}
                  canRemoveAdmins={admin || selectedTree.role === 'owner'}
                  people={people}
                  refreshKey={accessVersion}
                />
              </section>
            )}

            {admin && (
              <section className="card access-card">
                <h2>Platform approvals</h2>
                {pendingCreationRequests.length ? pendingCreationRequests.map((request) => (
                  <div className="access-action-row" key={request.id}>
                    <span>{request.name}</span>
                    <span className="button-pair">
                      <button type="button" disabled={busy} onClick={() => void runAction(
                        () => reviewCreationRequest(request.id, true), `${request.name?.split(' — ')[0]} approved.`,
                      )}>Approve</button>
                      <button type="button" disabled={busy} onClick={() => void runAction(
                        () => reviewCreationRequest(request.id, false), 'Tree request declined.',
                      )}>Decline</button>
                    </span>
                  </div>
                )) : <p>No pending tree requests.</p>}
              </section>
            )}
          </div>
        </div>
      ) : !selectedTreeId ? (
        <section className="empty-state card">
          <h2>No tree selected</h2>
          <p>Request a tree, accept an invitation, or request access from the Access & trees tab.</p>
          <button type="button" className="primary" onClick={() => setTab('access')}>Open Access & trees</button>
        </section>
      ) : (
        <div className={`workspace${selected ? ' workspace--with-panel' : ''}`}>
          {peopleError && <div role="alert" className="error">{peopleError}</div>}
          {people.length === 0 ? (
            <section className="empty-state card">
              <h2>Add the first person to {selectedTree?.name}</h2>
              <form onSubmit={addFirst}>
                <label>First name<input value={firstName} onChange={(event) => setFirstName(event.target.value)} maxLength={100} required /></label>
                <label>Last name<input value={lastName} onChange={(event) => setLastName(event.target.value)} maxLength={100} /></label>
                <label>Gender<GenderSelect value={gender} onChange={setGender} required /></label>
                {error && <div role="alert" className="error">{error}</div>}
                <button className="primary" type="submit">Add person</button>
              </form>
            </section>
          ) : (
            <>
              <Suspense fallback={<p role="status">Loading tree…</p>}>
                <TreeView key={selectedTreeId} people={people} selectedId={selectedId} onSelect={selectTreePerson} centerRequest={centerRequest} />
              </Suspense>
              {selected && <PersonPanel
                person={selected}
                people={people}
                treeId={selectedTreeId}
                canManageTree={selectedTree?.role === 'owner' || selectedTree?.role === 'admin'}
                onPeopleChanged={refreshPeople}
                onClose={() => setSelectedId(null)}
              />}
            </>
          )}
        </div>
      )}
    </main>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <HashRouter>
        <PasswordRecoveryRedirect />
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/join" element={<JoinPage />} />
          <Route element={<Protected />}>
            <Route path="/" element={<TreePage />} />
          </Route>
        </Routes>
      </HashRouter>
    </AuthProvider>
  );
}

function PasswordRecoveryRedirect() {
  const { passwordRecovery } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (passwordRecovery && location.pathname !== '/reset-password') {
      navigate('/reset-password', { replace: true });
    }
  }, [location.pathname, navigate, passwordRecovery]);

  return null;
}
