import Loading from "../../../components/UI/Loading";
import React, { useCallback, useEffect, useState } from "react";
import type { User } from "../../../models/User";
import { getSuggestedUsers as getSuggestedUsersList, createFollow, deleteFollow } from "../../../services/userService";
import UserTagBar from "../../../components/UI/UserTagBar";
import usePrivateHttp from "../../../hooks/usePrivateHttp";
import Button from "../../../components/UI/Button/Button";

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
    return <div className="text-blue text-xs hover:opacity-70">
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
        className="py-2" annotateClassName="text-xs" />;

    return <>
        <div className="home-suggestion-card mx-4 mb-3 mt-6">
            <div className="flex items-center justify-between">
                <div className="font-semibold text-textSecondGray">Suggested for you</div>
                {suggestedUsers.length > 0 && <button type="button" onClick={() => setShowAll(true)} className="text-xs font-semibold text-foreground hover:text-textGray">See all</button>}
            </div>
            <div className="flex flex-col py-2">
                {loading ? <Loading message="Loading suggestions…" className="text-textSecondGray" />
                    : error ? <div className="text-center"><p role="alert" className="text-sm text-red-400">{error}</p><button type="button" onClick={() => void loadSuggestions()}>Try again</button></div>
                        : suggestedUsers.length ? suggestedUsers.slice(0, 5).map(suggestionRow)
                            : <div className="text-center text-sm italic text-textSecondGray">No suggested users</div>}
            </div>
        </div>
        {showAll && <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4" onMouseDown={event => { if (event.target === event.currentTarget) setShowAll(false); }}>
            <section role="dialog" aria-modal="true" aria-labelledby="suggested-all-title" className="flex max-h-[min(82vh,700px)] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-lightDark bg-dark text-foreground shadow-2xl">
                <header className="flex items-center justify-between border-b border-lightDark px-5 py-4">
                    <div><h2 id="suggested-all-title" className="font-semibold">Suggested for you</h2><p className="text-xs text-textSecondGray">{suggestedUsers.length} accounts</p></div>
                    <Button onClick={() => setShowAll(false)} aria-label="Close suggestions" className="rounded-full px-3 py-2">×</Button>
                </header>
                <div className="min-h-0 flex-1 overflow-y-auto p-3">
                    {suggestedUsers.length ? suggestedUsers.map(suggestionRow) : <p className="p-6 text-center text-sm text-textSecondGray">No suggested users.</p>}
                </div>
            </section>
        </div>}
    </>;
};

export default Suggested;
