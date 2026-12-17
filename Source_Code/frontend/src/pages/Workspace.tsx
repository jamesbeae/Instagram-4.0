import { useCallback, useEffect, useState } from 'react';
import usePrivateHttp from '../hooks/usePrivateHttp';
import Button from '../components/UI/Button/Button';
import RelationGroupForm, { type RelationGroup } from '../components/RelationGroupForm';

export default function Workspace() {
    const http = usePrivateHttp();
    const [groups, setGroups] = useState<RelationGroup[]>([]);
    const [users, setUsers] = useState<any[]>([]);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    // 'new' shows the create form; a group id shows that group's edit form (UC-17 / 3.6.10).
    const [editing, setEditing] = useState<string | null>(null);

    const load = useCallback(async () => {
        setError('');
        try {
            const [groupResponse, userResponse] = await Promise.all([http.get('/groups'), http.get('/groups/eligible-members')]);
            setGroups(groupResponse.data.groups);
            setUsers(userResponse.data.users);
        } catch (e: any) {
            setError(e.response?.data?.message || 'Unable to load data');
        }
    }, [http]);

    useEffect(() => { void load(); }, [load]);

    const run = async (fn: () => Promise<unknown>) => {
        setBusy(true);
        try {
            await fn();
            await load();
            return true;
        } catch (e: any) {
            setError(e.response?.data?.message || 'Unable to complete action');
            return false;
        } finally { setBusy(false); }
    };
    const save = async (group: RelationGroup | undefined, name: string, memberIds: string[]) => {
        const saved = await run(() => group ? http.put(`/groups/${group.id}`, { name, memberIds }) : http.post('/groups', { name, memberIds }));
        if (saved) setEditing(null);
        return saved;
    };

    return (
        <main className="flex-1 min-w-0 p-6 overflow-auto text-foreground space-y-5">
            <h1 className="text-2xl capitalize">Relation lists</h1>
            {error && <p role="alert" className="text-red-400">{error}</p>}
            {editing === 'new'
                ? <RelationGroupForm following={users} busy={busy} onSave={(name, memberIds) => save(undefined, name, memberIds)} onCancel={() => setEditing(null)} />
                : <Button variant="primary" className="rounded-lg px-4 py-2" disabled={busy} onClick={() => setEditing('new')}>Create group</Button>}
            {groups.map(group => <section key={group.id} className="border border-lightDark rounded p-4 space-y-3">
                {editing === group.id
                    ? <RelationGroupForm following={users} group={group} busy={busy} onSave={(name, memberIds) => save(group, name, memberIds)} onCancel={() => setEditing(null)} />
                    : <>
                        <h2 className="font-semibold">{group.name}</h2>
                        <p className="text-sm text-textSecondGray">{group.members.map(member => member.user?.username || 'Account').join(', ') || 'No members yet'}</p>
                        <div className="flex gap-4">
                            <button disabled={busy} onClick={() => setEditing(group.id)}>Edit</button>
                            <button disabled={busy} onClick={() => { if (confirm('Delete this group? A group that posts still use cannot be deleted.')) void run(() => http.delete(`/groups/${group.id}`)); }}>Delete</button>
                        </div>
                    </>}
            </section>)}
        </main>
    );
}
