import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faMagnifyingGlass, faXmark } from '@fortawesome/free-solid-svg-icons';
import type { User } from '../../models/User';
import Avatar from '../../components/UI/Avatar/Avatar';
import Button from '../../components/UI/Button/Button';

export default function RelationshipListModal({ type, users, onClose }: { type: 'followers' | 'following'; users: User[]; onClose: () => void }) {
    const [query, setQuery] = useState('');
    const filtered = useMemo(() => users.filter(user => `${user.username || ''} ${user.fullName || ''}`.toLowerCase().includes(query.trim().toLowerCase())), [query, users]);
    const title = type === 'followers' ? 'Followers' : 'Following';
    return <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
        <section role="dialog" aria-modal="true" aria-labelledby="relationship-list-title" className="flex max-h-[min(80vh,640px)] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-lightDark bg-dark text-foreground shadow-2xl">
            <header className="flex items-center justify-between border-b border-lightDark px-5 py-4">
                <div><h2 id="relationship-list-title" className="font-semibold">{title}</h2><p className="text-xs text-textSecondGray">{users.length} accounts</p></div>
                <Button aria-label="Close list" onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full text-textSecondGray hover:bg-lightDark"><FontAwesomeIcon icon={faXmark} /></Button>
            </header>
            <label className="mx-4 mt-4 flex items-center gap-2 rounded-xl border border-lightDark bg-lightDark/30 px-3">
                <FontAwesomeIcon icon={faMagnifyingGlass} className="text-textSecondGray" />
                <input value={query} onChange={event => setQuery(event.target.value)} placeholder={`Search ${title.toLowerCase()}`} className="min-w-0 flex-1 bg-transparent py-2.5 text-sm outline-none" />
            </label>
            <div className="min-h-0 flex-1 overflow-y-auto p-3">
                {filtered.length ? filtered.map(user => <Link key={user._id} to={`/profile/${user._id}`} onClick={onClose} className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-lightDark">
                    <Avatar className="h-10 w-10 shrink-0" avatarUrl={user.avatar} username={user.username || user.fullName} />
                    <span className="min-w-0"><strong className="block truncate text-sm">{user.username || user.fullName}</strong>{user.fullName && user.username && <span className="block truncate text-xs text-textSecondGray">{user.fullName}</span>}</span>
                </Link>) : <p className="p-5 text-center text-sm text-textSecondGray">{query ? 'No accounts match your search.' : `No ${title.toLowerCase()} yet.`}</p>}
            </div>
        </section>
    </div>;
}
