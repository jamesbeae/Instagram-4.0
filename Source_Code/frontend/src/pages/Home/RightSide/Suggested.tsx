import SystemGlyph from "../../../components/UI/Icons/SystemGlyph";
import Loading from "../../../components/UI/Loading";
import React, { useCallback, useEffect, useState } from "react";
import type { User } from "../../../models/User";
import { getSuggestedUsers as getSuggestedUsersList, createFollow, deleteFollow } from "../../../services/userService";
import UserTagBar from "../../../components/UI/UserTagBar";
import usePrivateHttp from "../../../hooks/usePrivateHttp";
import Button from "../../../components/UI/Button/Button";
import { faMagnifyingGlass, faXmark } from "@fortawesome/free-solid-svg-icons";
import './Suggested.css';

const SuggestedUsersAction: React.FC<{ userId?: string }> = ({ userId }) => {
    const [isFollowing, setIsFollowing] = useState(false);
    const [error, setError] = useState("");
    const privateHttp = usePrivateHttp();
    async function toggleFollow() {
        if (!userId) return;
        setError("");
        try {
            if (isFollowing) await deleteFollow(privateHttp, userId);
            else await createFollow(privateHttp, userId);
            setIsFollowing(!isFollowing);
        } catch {
            setError("This account is no longer available. Choose another suggestion.");
        }
    }
    return <div className="text-brand text-xs hover:opacity-70">
        <button type="button" onClick={() => void toggleFollow()}>{isFollowing ? "Unfollow" : "Follow"}</button>
        {error && <p role="alert" className="text-red-400">{error}</p>}
    </div>;
};

const Suggested = () => {
    const privateHttp = usePrivateHttp();
    const [suggestedUsers, setSuggestedUsers] = useState<User[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [showAll, setShowAll] = useState(false);
    const [search, setSearch] = useState('');
    const loadSuggestions = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const result = await getSuggestedUsersList(privateHttp);
            setSuggestedUsers(result?.data.users || []);
        } catch {
            setSuggestedUsers([]);
            setError("Unable to load suggestions.");
        } finally {
            setLoading(false);
        }
    }, [privateHttp]);
    useEffect(() => { void loadSuggestions(); }, [loadSuggestions]);

    const suggestionRow = (user: User) => <UserTagBar key={user._id} _id={user._id} username={user.username}
        fullName={user.fullName} avatar={user.avatar} annotate="Suggested for you" ActionButton={SuggestedUsersAction}
        className="suggestion-user-row" annotateClassName="text-xs" />;
    const visibleSuggestions = suggestedUsers.filter(user => `${user.username || ''} ${user.fullName || ''}`.toLowerCase().includes(search.trim().toLowerCase()));

    return <>
        <section className="home-suggestion-card" aria-labelledby="home-people-title">
            <div className="flex items-center justify-between">
                <div id="home-people-title" className="font-semibold text-textSecondGray">People to meet</div>
                {suggestedUsers.length > 0 && <button type="button" onClick={() => setShowAll(true)} className="text-xs font-semibold text-foreground hover:text-textGray">See all</button>}
            </div>
            <div className="flex flex-col py-2">
                {loading ? <Loading message="Loading suggestions…" className="text-textSecondGray" />
                    : error ? <div className="text-center"><p role="alert" className="text-sm text-red-400">{error}</p><button type="button" onClick={() => void loadSuggestions()}>Try again</button></div>
                        : suggestedUsers.length ? suggestedUsers.slice(0, 5).map(suggestionRow)
                            : <div className="text-center text-sm italic text-textSecondGray">No suggested users</div>}
            </div>
        </section>
        {showAll && <div className="suggestion-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setShowAll(false); }} onKeyDown={event => { if (event.key === 'Escape') setShowAll(false); }}>
            <section role="dialog" aria-modal="true" aria-labelledby="suggested-all-title" className="suggestion-modal">
                <header className="suggestion-modal-header">
                    <div><h2 id="suggested-all-title">Suggested for you</h2><p>{suggestedUsers.length} accounts selected for you</p></div>
                    <Button onClick={() => setShowAll(false)} aria-label="Close suggestions" className="suggestion-modal-close"><SystemGlyph icon={faXmark} /></Button>
                </header>
                <label className="suggestion-modal-search">
                    <SystemGlyph icon={faMagnifyingGlass} aria-hidden="true" />
                    <span className="sr-only">Search suggested accounts</span>
                    <input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search accounts" />
                    {search && <button type="button" aria-label="Clear search" onClick={() => setSearch('')}><SystemGlyph icon={faXmark} /></button>}
                </label>
                <div className="suggestion-modal-list">
                    {visibleSuggestions.length ? visibleSuggestions.map(suggestionRow) : <p className="suggestion-modal-empty">{suggestedUsers.length ? 'No accounts match your search.' : 'No suggested accounts right now.'}</p>}
                </div>
            </section>
        </div>}
    </>;
};

export default Suggested;
