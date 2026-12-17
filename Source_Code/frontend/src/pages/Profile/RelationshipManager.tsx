import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import Button from '../../components/UI/Button/Button';
import RelationGroupForm, { type RelationGroup } from '../../components/RelationGroupForm';
import usePrivateHttp from '../../hooks/usePrivateHttp';
import { useAppSelector } from '../../hooks/useStore';
import type { Profile } from '../../models/Profile';
import type { User } from '../../models/User';

type RelationProfile = Profile & { followers?: User[]; followings?: User[] };

export default function RelationshipManager({ profile, onClose, onUnfollow }: { profile: RelationProfile; onClose: () => void; onUnfollow: (userId: string) => void }) {
    const http = usePrivateHttp();
    const userId = useAppSelector(state => state.authSlice.userInfo?._id);
    const [groups, setGroups] = useState<RelationGroup[]>([]);
    const [users, setUsers] = useState<User[]>([]);
    const [following, setFollowing] = useState<User[]>(profile.followings || []);
    // 'new' shows the create form; a group id shows that group's edit form (3.6.10).
    const [editing, setEditing] = useState<string | null>(null);
    const [tab, setTab] = useState<'groups' | 'following' | 'followers'>('groups');
    const [error, setError] = useState('');
    const [query, setQuery] = useState('');
    const [busy, setBusy] = useState(false);
    const isOwner = Boolean(userId && profile._id === userId);
    const filteredGroups = useMemo(() => groups.filter(group => `${group.name} ${group.members.map(member => member.user?.username || member.user?.fullName || '').join(' ')}`.toLowerCase().includes(query.trim().toLowerCase())), [groups, query]);

    async function loadGroups() {
        const [groupResult, userResult] = await Promise.all([http.get('/groups'), http.get('/groups/eligible-members')]);
        setGroups(groupResult.data.groups || []);
        setUsers(userResult.data.users || []);
    }
    useEffect(() => {
        if (!isOwner) return;
        loadGroups().catch(() => setError('Unable to load your groups.'));
    }, [isOwner, http]);
    useEffect(() => setFollowing(profile.followings || []), [profile.followings]);
    // 3.6.10: the dialog closes with Esc wherever the focus is.
    useEffect(() => {
        const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
        document.addEventListener('keydown', closeOnEscape);
        return () => document.removeEventListener('keydown', closeOnEscape);
    }, [onClose]);

    async function run(action: () => Promise<unknown>): Promise<boolean> {
        setBusy(true); setError('');
        try { await action(); await loadGroups(); return true; }
        catch (reason: any) { setError(reason?.response?.data?.message || 'Unable to finish this action.'); return false; }
        finally { setBusy(false); }
    }
    async function saveGroup(group: RelationGroup | undefined, name: string, memberIds: string[]) {
        const saved = await run(() => group ? http.put(`/groups/${group.id}`, { name, memberIds }) : http.post('/groups', { name, memberIds }));
        if (saved) setEditing(null);
        return saved;
    }
    async function unfollow(targetId: string) {
        setError('');
        try {
            await http.post('/user/delete-follow', { userId: targetId });
            setFollowing(current => current.filter(user => user._id !== targetId));
            onUnfollow(targetId);
            await loadGroups();
        } catch (reason: any) { setError(reason?.response?.data?.message || 'Unable to unfollow this account.'); }
    }

    if (!isOwner) return null;
    // Rendered into document.body so the backdrop covers the whole window, not just the profile column.
    return createPortal(<div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgb(0_0_0/0.65)] p-4" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="relationship-manager-title" className="flex max-h-[min(88vh,760px)] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-lightDark bg-dark text-foreground shadow-2xl">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 border-b border-lightDark px-5 py-4 sm:px-6">
            <div><h2 id="relationship-manager-title" className="text-lg font-semibold">Manage Groups</h2><p className="mt-1 text-sm text-textSecondGray">Organize your groups and manage your connections.</p></div>
            <Button aria-label="Close" onClick={onClose} className="h-9 w-9 rounded-full text-xl text-textSecondGray hover:bg-lightDark hover:text-foreground">×</Button>
        </div>
            <div role="tablist" aria-label="Manage relationships" className="flex gap-2 overflow-x-auto border-b border-lightDark px-5 py-3 sm:px-6">
                {([['groups', `Groups · ${groups.length}`], ['following', `Following · ${following.length}`], ['followers', `Followers · ${profile.followers?.length ?? 0}`]] as const).map(([key, label]) => <Button key={key} role="tab" aria-selected={tab === key} onClick={() => setTab(key)} className={`shrink-0 rounded-xl px-3 py-2 text-sm ${tab === key ? 'bg-lightDark text-foreground' : 'text-textSecondGray hover:bg-lightDark/50'}`}>{label}</Button>)}
            </div>
        {error && <p role="alert" className="mb-3 text-sm text-errorText">{error}</p>}
        {tab === 'groups' && <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6">
            {editing === 'new'
                ? <RelationGroupForm following={users} busy={busy} onSave={(name, memberIds) => saveGroup(undefined, name, memberIds)} onCancel={() => setEditing(null)} />
                : <Button variant="primary" disabled={busy} onClick={() => setEditing('new')} className="rounded-lg px-4 py-2">Create group</Button>}
            {groups.length > 2 && <label className="my-3 block"><span className="sr-only">Search groups or members</span><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search groups or members" className="w-full rounded-xl border border-lightDark bg-dark px-3 py-2 text-sm" /></label>}
            {!groups.length && <p className="text-sm text-textSecondGray">You haven't created any groups yet.</p>}
            {groups.length > 0 && !filteredGroups.length && <p className="py-6 text-center text-sm text-textSecondGray">No matching groups.</p>}
            <div className="mt-4 space-y-3">{filteredGroups.map(group => <article key={group.id} className="rounded-2xl border border-lightDark bg-lightDark/15 p-4">
                {editing === group.id
                    ? <RelationGroupForm following={users} group={group} busy={busy} onSave={(name, memberIds) => saveGroup(group, name, memberIds)} onCancel={() => setEditing(null)} />
                    : <>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div><h3 className="font-semibold">{group.name}</h3><p className="text-xs text-textSecondGray">{group.members.length} {group.members.length === 1 ? 'member' : 'members'}</p></div>
                            <div className="flex gap-2">
                                <Button disabled={busy} onClick={() => setEditing(group.id)} className="rounded-lg border border-lightDark px-3 py-2">Edit</Button>
                                <Button disabled={busy} onClick={() => { if (confirm('Delete this group? A group that posts still use cannot be deleted.')) void run(() => http.delete(`/groups/${group.id}`)); }} className="rounded-lg px-3 py-2 text-red-400">Delete</Button>
                            </div>
                        </div>
                        {group.members.length > 0 && <p className="mt-2 text-sm text-textSecondGray">{group.members.map(member => member.user?.username || 'Account').join(', ')}</p>}
                    </>}
            </article>)}</div>
        </div>}
        {tab === 'following' && <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-5 py-4 sm:px-6">{following.length ? following.map(user => <div key={user._id} className="flex items-center justify-between gap-3 rounded-xl border border-lightDark px-3 py-2"><Link to={`/profile/${user._id}`} className="truncate">{user.fullName || user.username}</Link><Button disabled={busy} onClick={() => void unfollow(user._id)} className="rounded-lg border border-lightDark px-3 py-1.5 text-sm">Unfollow</Button></div>) : <p className="py-8 text-center text-sm text-textSecondGray">You don't follow anyone yet.</p>}</div>}
        {tab === 'followers' && <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-5 py-4 sm:px-6">{profile.followers?.length ? profile.followers.map(user => <Link key={user._id} to={`/profile/${user._id}`} className="block rounded-xl border border-lightDark px-3 py-2">{user.fullName || user.username}</Link>) : <p className="py-8 text-center text-sm text-textSecondGray">No followers yet.</p>}</div>}
      </section>
    </div>, document.body);
}
