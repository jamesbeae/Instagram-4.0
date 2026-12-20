import { type FormEvent, useMemo, useState } from 'react';
import Button from '../../shared/UI/Button/Button';

type Account = { _id?: string; id?: string; username?: string; fullName?: string };
export type RelationGroup = { id: string; name: string; members: { userId: string; user?: Account }[] };

// UC-17 / 3.6.10: one form creates a relation list, or edits one, with its name and members. New members
// are chosen from the accounts the owner follows; current members stay listed (and kept unless unticked)
// even after an unfollow.
export default function RelationGroupForm({ following, group, busy, onSave, onCancel }: {
    following: Account[];
    group?: RelationGroup;
    busy: boolean;
    onSave: (name: string, memberIds: string[]) => Promise<boolean>;
    onCancel: () => void;
}) {
    const [name, setName] = useState(group?.name ?? '');
    const [selected, setSelected] = useState<string[]>(() => group?.members.map(member => member.userId) ?? []);
    const [problem, setProblem] = useState('');
    const candidates = useMemo(() => {
        const byId = new Map<string, Account>();
        for (const member of group?.members ?? []) byId.set(member.userId, member.user ?? {});
        for (const account of following) {
            const accountId = account._id ?? account.id;
            if (accountId && !byId.has(accountId)) byId.set(accountId, account);
        }
        return [...byId.entries()];
    }, [following, group]);
    const formId = group ? `group-form-${group.id}` : 'group-form-new';

    async function submit(event: FormEvent) {
        event.preventDefault();
        const value = name.trim();
        if (!value) { setProblem('Enter a group name.'); return; }
        if (!selected.length) { setProblem('Choose at least one member.'); return; }
        setProblem('');
        if (await onSave(value, selected) && !group) { setName(''); setSelected([]); }
    }
    const toggle = (accountId: string) => setSelected(current =>
        current.includes(accountId) ? current.filter(item => item !== accountId) : [...current, accountId]);

    return <form onSubmit={submit} aria-labelledby={formId + '-title'} className="space-y-3 rounded-2xl border border-lightDark bg-lightDark/20 p-3">
        <h3 id={formId + '-title'} className="text-sm font-semibold">{group ? `Edit ${group.name}` : 'New group'}</h3>
        <label className="block text-sm">
            <span className="mb-1 block text-textSecondGray">Group name</span>
            <input value={name} maxLength={100} onChange={event => setName(event.target.value)} placeholder="Close friends, family, coworkers…" disabled={busy}
                className="w-full rounded-lg border border-lightSecondDark bg-dark px-3 py-2" />
        </label>
        <fieldset className="text-sm">
            <legend className="mb-1 text-textSecondGray">Members (accounts you follow)</legend>
            {candidates.length ? <ul className="max-h-48 space-y-1 overflow-y-auto">{candidates.map(([accountId, account]) => <li key={accountId}>
                <label className="flex items-center gap-2 rounded-lg px-2 py-1 hover:bg-lightDark/40">
                    <input type="checkbox" checked={selected.includes(accountId)} onChange={() => toggle(accountId)} disabled={busy} />
                    <span>{account.username || account.fullName || 'Account'}</span>
                </label>
            </li>)}</ul> : <p className="text-textSecondGray">You don't follow anyone yet, so there is no one to add.</p>}
        </fieldset>
        {problem && <p role="alert" className="text-sm text-errorText">{problem}</p>}
        <div className="flex justify-end gap-2">
            <Button type="button" onClick={onCancel} disabled={busy} className="rounded-lg border border-lightDark px-3 py-2">Cancel</Button>
            <Button variant="primary" type="submit" disabled={busy} className="rounded-lg px-4 py-2">{group ? 'Save changes' : 'Create group'}</Button>
        </div>
    </form>;
}
