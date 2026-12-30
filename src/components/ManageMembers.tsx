import { useEffect, useState } from 'react';
import { cancelTreeInvitation, listEditHistory, listPendingInvitations, listTreeMembers, removeTreeMember } from '../lib/trees';
import type { HistoryEntry, Person, TreeMember } from '../types';

type Props = {
  treeId: string;
  currentUserId: string;
  canRemoveAdmins: boolean;
  people: Person[];
  refreshKey: number;
};

const historyFields: Record<string, string> = {
  name: 'Name', birth_date: 'Birth date', death_date: 'Death date', gender: 'Gender', city: 'City',
  country: 'Country', notes: 'Notes', photo_url: 'Photo', parent_ids: 'Parents', partner_ids: 'Partners',
};

export function ManageMembers({ treeId, currentUserId, canRemoveAdmins, people, refreshKey }: Props) {
  const [members, setMembers] = useState<TreeMember[]>([]);
  const [invitations, setInvitations] = useState<Array<{ id: string; email: string; role: string }>>([]);
  const [history, setHistory] = useState<HistoryEntry[] | null>(null);
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setHistory(null);
    setMembers([]);
    setInvitations([]);
  }, [treeId]);

  useEffect(() => {
    let active = true;
    setError('');
    Promise.all([listTreeMembers(treeId), listPendingInvitations(treeId)])
      .then(([nextMembers, nextInvitations]) => {
        if (!active) return;
        setMembers(nextMembers);
        setInvitations(nextInvitations);
      })
      .catch((caught: Error) => { if (active) setError(caught.message); });
    return () => { active = false; };
  }, [treeId, refreshKey, version]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await action();
      setVersion((current) => current + 1);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The request could not be completed.');
    } finally {
      setBusy(false);
    }
  }

  function describe(field: string, value: unknown) {
    if (Array.isArray(value)) {
      return value.map((id) => people.find((person) => person.id === id)?.name ?? 'someone removed').join(', ') || 'none';
    }
    if (field === 'photo_url') return value ? 'a photo' : 'none';
    return value ? String(value) : 'none';
  }

  function changes(entry: HistoryEntry) {
    if (entry.action !== 'updated') return [];
    return Object.entries(historyFields).flatMap(([field, label]) => {
      const before = entry.old_data?.[field];
      const after = entry.new_data?.[field];
      return JSON.stringify(before) === JSON.stringify(after)
        ? []
        : [`${label}: ${describe(field, before)} → ${describe(field, after)}`];
    });
  }

  return (
    <>
      {error && <div role="alert" className="error">{error}</div>}
      <div className="request-status">
        <strong>Members</strong>
        {members.map((member) => (
          <div className="access-action-row" key={member.user_id}>
            <span>{member.email} ({member.role})</span>
            {member.user_id !== currentUserId && member.role !== 'owner' && (member.role === 'member' || canRemoveAdmins) && (
              <button
                type="button"
                disabled={busy}
                aria-label={`Remove ${member.email}`}
                onClick={() => {
                  if (window.confirm(`Remove ${member.email} from this tree? They will lose access to it.`)) {
                    void run(() => removeTreeMember(treeId, member.user_id));
                  }
                }}
              >Remove member</button>
            )}
          </div>
        ))}
      </div>
      {!!invitations.length && (
        <div className="request-status">
          <strong>Unused invitations</strong>
          {invitations.map((invitation) => (
            <div className="access-action-row" key={invitation.id}>
              <span>{invitation.email} ({invitation.role})</span>
              <button
                type="button"
                disabled={busy}
                aria-label={`Cancel invitation for ${invitation.email}`}
                onClick={() => void run(() => cancelTreeInvitation(invitation.id))}
              >Cancel invitation</button>
            </div>
          ))}
        </div>
      )}
      <div className="request-status">
        <strong>Edit history</strong>
        <button
          type="button"
          disabled={busy}
          onClick={() => void run(async () => setHistory(await listEditHistory(treeId)))}
        >{history ? 'Refresh history' : 'Show recent changes'}</button>
        {history && (history.length ? (
          <ul className="edit-history">
            {history.map((entry) => (
              <li key={entry.id}>
                <strong>{String((entry.new_data ?? entry.old_data)?.name ?? 'Unknown person')}</strong> — {entry.action}
                <small>{entry.actor_email ?? 'System'}, {new Date(entry.created_at).toLocaleString()}</small>
                {changes(entry).map((change) => <small key={change}>{change}</small>)}
              </li>
            ))}
          </ul>
        ) : <p>No changes recorded yet.</p>)}
      </div>
    </>
  );
}
