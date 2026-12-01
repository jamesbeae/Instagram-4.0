import Loading from "../../../components/UI/Loading";
import { useEffect, useId, useRef, useState } from 'react';
import { isAxiosError } from 'axios';
import { DraftScope, useConfirmDiscard } from '../../../components/UnsavedChanges';
import PostCard from '../../../components/PostCard';
import OptionGroup from '../../../components/UI/OptionGroup';

import { useAppDispatch, useAppSelector } from '../../../hooks/useStore';
import { postsListActions } from '../../../lib/redux/postsListSlice';
import usePrivateHttp from '../../../hooks/usePrivateHttp';
import LoginPromptModal from '../../../components/LoginPromptModal';
const feedOptions = [{ id: 'recommended', label: 'For you' }, { id: 'recent', label: 'Latest' }] as const;

export default function PostsList() {
    const draftScope = useId();
    const confirmDiscard = useConfirmDiscard();
    const http = usePrivateHttp(), dispatch = useAppDispatch(), posts = useAppSelector(s => s.postsListSlice), userInfo = useAppSelector(s => s.authSlice.userInfo);
    const [page, setPage] = useState(1), [pages, setPages] = useState(1), [error, setError] = useState(''), [notice, setNotice] = useState(''), [loading, setLoading] = useState(false), [loginPrompt, setLoginPrompt] = useState(false), [mode, setMode] = useState<typeof feedOptions[number]['id']>(() => userInfo ? 'recommended' : 'recent');
    const feedId = useRef<string>();
    const usingLatest = useRef(false);
    const [retry, setRetry] = useState(0);
    useEffect(() => {
        let active = true;
        setLoading(true);
        setError('');
        setNotice('');
        const recommended = Boolean(userInfo) && mode === 'recommended';
        const params = { page, limit: 10, ...(recommended && page > 1 && feedId.current && { feedId: feedId.current }) };
        const latestParams = { page, limit: 10 };
        async function loadFeed() {
            if (!recommended || page > 1 && usingLatest.current) {
                return { response: await http.get('/post/feed', { params: latestParams }), fallback: recommended };
            }
            try {
                const response = await http.get('/post/recommended', { params });
                // An empty page inside an existing ranked snapshot must retain its feed ID.
                if (page > 1 || response.data.postsList.length || response.data.pagination.totalPages > 0) {
                    return { response, fallback: false };
                }
            } catch (error) {
                // Switching sources midway through pagination could repeat or skip posts.
                if (page > 1) throw error;
            }
            return { response: await http.get('/post/feed', { params: latestParams }), fallback: true };
        }
        loadFeed().then(({ response: { data }, fallback }) => {
            if (!active) return;
            usingLatest.current = fallback;
            feedId.current = recommended && !fallback ? data.pagination.feedId : undefined;
            dispatch(page === 1 ? postsListActions.addPosts(data.postsList) : postsListActions.appendPosts(data.postsList));
            setPages(data.pagination.totalPages);
            if (recommended && (fallback || data.fallback)) setNotice('No recommendations are available. Showing the latest posts instead.');
        }).catch(error => {
            if (!active) return;
            if (recommended && page > 1 && isAxiosError(error) && error.response?.data?.code === 'FEED_EXPIRED') {
                feedId.current = undefined;
                setPage(1);
                return;
            }
            setError('Unable to load feed');
        }).finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [http, dispatch, page, mode, userInfo, retry]);
    function changeMode(value: typeof feedOptions[number]['id']) {
        if (value === mode) return;
        if (!userInfo && value === 'recommended') {
            setLoginPrompt(true);
            return;
        }
        confirmDiscard(() => { setMode(value); setPage(1); }, draftScope);
    }

    return (
        <div className="home-feed-list text-foreground flex flex-col items-center w-full min-w-0 mt-4">
            <div className="mb-4 w-full max-w-[248px]">
                <OptionGroup label="Feed order" options={feedOptions} value={mode} onChange={changeMode} />
            </div>
            {notice && <p role="status" className="text-sm mb-3">{notice}</p>}
            {error && <div role="alert"><p>{error}</p><button onClick={() => setRetry(value => value + 1)}>Try again</button></div>}
            <DraftScope.Provider value={draftScope}>
                {posts.map(post => <PostCard key={post._id} postData={post} />)}
            </DraftScope.Provider>
            {loading && <Loading className="py-4" />}
            {!error && page < pages && <button disabled={loading} onClick={() => setPage(current => current + 1)}>Load more</button>}
            {!loading && !posts.length && !error && <p>No posts yet.</p>}
            {loginPrompt && (
                <LoginPromptModal description="Log in to see personalized posts in your For you feed."
                    onClose={() => setLoginPrompt(false)}
                    onLogin={() => {
                        setPage(1);
                        setMode('recommended');
                        setLoginPrompt(false);
                    }} />
            )}
        </div>
    );
}
