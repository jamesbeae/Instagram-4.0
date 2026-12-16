import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import Button from '../components/UI/Button/Button';
import Avatar from '../components/UI/Avatar/Avatar';
import Loading from '../components/UI/Loading';
import usePrivateHttp from '../hooks/usePrivateHttp';
import useInfiniteScroll from '../hooks/useInfiniteScroll';
import publicHttp from '../lib/axios/http';
import { useAppDispatch, useAppSelector } from '../hooks/useStore';
import { shortContentActions } from '../lib/redux/shortContentSlice';
import type { Post } from '../models/Post';
import ExploreGrid from './ExploreGrid';
import ReelsFeed from './ReelsFeed';
import useEventSource from "../hooks/useEventSource";

type Mode = 'explore' | 'reels';
type FeedPage = { postsList: Post[]; users?: { _id: string; username: string; fullName?: string; avatar?: string }[]; pagination: { totalPages: number } };
type PageRequest = { page: number };

export default function Discover() {
    const mode: Mode = useLocation().pathname.endsWith('/reels') ? 'reels' : 'explore';
    const viewerId = useAppSelector(state => state.authSlice.userInfo?._id ?? null);
    const [params] = useSearchParams();
    const searchKey = mode === 'explore' ? (params.get('q') || '') + ':' + (params.get('scope') || 'users') : '';
    return <DiscoverFeed key={mode + ':' + searchKey + ':' + viewerId} mode={mode} viewerId={viewerId} />;
}

function DiscoverFeed({ mode, viewerId }: { mode: Mode; viewerId: string | null }) {
    useEventSource(mode === 'reels' ? 'REELS' : 'EXPLORE');
    const privateHttp = usePrivateHttp();
    const http = viewerId ? privateHttp : publicHttp;
    const dispatch = useAppDispatch();
    const reels = useAppSelector(state => state.shortContentSlice.reels.items);
    const [searchParams, setSearchParams] = useSearchParams();
    const query = mode === 'explore' ? (searchParams.get('q') || '').trim() : '';
    const scope = searchParams.get('scope') === 'posts' ? 'posts' : 'users';
    const isExplore = mode === 'explore';
    const accountsOnly = Boolean(query && scope === 'users');
    const exploreRoot = useRef<HTMLElement>(null);
    const [request, setRequest] = useState<PageRequest>({ page: 1 });
    const [posts, setPosts] = useState<Post[]>([]);
    const [users, setUsers] = useState<NonNullable<FeedPage['users']>>([]);
    const [pages, setPages] = useState(1);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        const controller = new AbortController();
        const startedAt = Date.now();
        setLoading(true);
        setError('');
        const endpoint = query ? '/search' : `/post/${mode}`;
        void http.get<FeedPage>(endpoint, {
            params: query ? { q: query, scope, page: request.page, limit: 10 } : { page: request.page, limit: isExplore ? 10 : 12 },
            signal: controller.signal,
        }).then(({ data }) => {
            if (controller.signal.aborted) return;
            if (isExplore) {
                setUsers(data.users || []);
                setPosts(previous => {
                    if (request.page === 1) return data.postsList;
                    const seen = new Set(previous.map(post => post._id));
                    return [...previous, ...data.postsList.filter(post => !seen.has(post._id))];
                });
            } else {
                dispatch(shortContentActions.received({
                    feed: 'reels', viewerId, posts: data.postsList, page: request.page, startedAt,
                }));
            }
            setPages(data.pagination.totalPages);
        }).catch((reason: any) => {
            if (!controller.signal.aborted) setError(reason?.response?.data?.message || 'Unable to load content. Please try again.');
        }).finally(() => {
            if (!controller.signal.aborted) setLoading(false);
        });
        return () => controller.abort();
    }, [dispatch, http, isExplore, mode, request, query, scope, viewerId]);

    const loadPage = useCallback((page: number) => {
        setLoading(true);
        setError('');
        setRequest({ page });
    }, []);

    const loadNextPage = useCallback(() => {
        if (loading || (!error && request.page >= pages)) return;
        loadPage(error ? request.page : request.page + 1);
    }, [error, loadPage, loading, pages, request.page]);

    const hasMore = request.page < pages;
    const sentinelRef = useInfiniteScroll({
        enabled: isExplore && !accountsOnly && hasMore && !error && !loading,
        onReach: loadNextPage, rootRef: exploreRoot, rootMargin: '0px 0px 240px',
    });

    if (mode === 'reels') return <ReelsFeed posts={reels} loading={loading} error={error} hasMore={hasMore} onLoadMore={loadNextPage} />;

    return (
        <main ref={exploreRoot} className="discover-page explore-page min-w-0 flex-1 overflow-auto">
            <div className="explore-content">
                <header className="explore-page-heading">
                    <span className="explore-page-kicker">ZOCIAL / EXPLORE</span>
                    <div className="explore-page-title-row">
                        <div>
                            <h1>{query ? `Results for “${query}”` : 'What’s new?'}</h1>
                            <p>{query ? 'Find people and posts across your community.' : 'Ideas, people, and moments worth finding.'}</p>
                        </div>
                    </div>
                    {query && <div className="explore-search-scopes" role="group" aria-label="Search result type">
                        {(['users', 'posts'] as const).map(value => <button key={value} type="button" aria-pressed={scope === value}
                            onClick={() => setSearchParams(current => { const next = new URLSearchParams(current); next.set('scope', value); return next; })}>
                            {value === 'users' ? 'People' : 'Posts'}
                        </button>)}
                    </div>}
                </header>
                {query && scope === 'users' ? <div className="explore-user-list">{users.map(user => <Link key={user._id} to={`/profile/${user._id}`} className="explore-user-result"><Avatar avatarUrl={user.avatar} username={user.username} className="explore-user-avatar" /><span><strong>{user.fullName || user.username}</strong><small>@{user.username}</small></span><span className="explore-user-arrow" aria-hidden="true">↗</span></Link>)}</div> : <ExploreGrid posts={posts} />}
                {!loading && !error && !(query && scope === 'users' ? users.length : posts.length) && <p>{query ? `No ${scope} found.` : 'No posts yet.'}</p>}
                <div className="explore-pagination">
                    {loading && <Loading message="Loading posts…" className="py-4" />}
                    {error && <p role="alert">{error}</p>}
                    {!loading && (error || hasMore) && (
                        <Button className="explore-load-more" onClick={loadNextPage}>
                            {error ? 'Try again' : 'Load more'}
                        </Button>
                    )}
                    {!accountsOnly && hasMore && !error && <div ref={sentinelRef} className="h-px w-full" aria-hidden="true" />}
                </div>
            </div>
        </main>
    );
}
