import { isAxiosError } from "axios";
import { useCallback, useEffect, useId, useRef, useState, type RefObject } from "react";
import { DraftScope, useConfirmDiscard } from "../../../../shared/UnsavedChanges";
import LoginPromptModal from "../../../auth/LoginPromptModal";
import PostCard from "../../PostCard";
import Button from "../../../../shared/UI/Button/Button";
import Loading from "../../../../shared/UI/Loading";
import OptionGroup from "../../../../shared/UI/OptionGroup";
import useInfiniteScroll from "../../../../hooks/useInfiniteScroll";
import usePrivateHttp from "../../../../hooks/usePrivateHttp";
import { useAppDispatch, useAppSelector } from "../../../../hooks/useStore";
import { postsListActions } from "../../../../lib/redux/postsListSlice";
import type { Post } from "../../../../models/Post";
import useEventSource from "../../../../hooks/useEventSource";

// Latest lists every post the viewer may see, their own included, newest first (/post/feed).
const feedOptions = [{ id: "recommended", label: "For you" }, { id: "latest", label: "Latest" }, { id: "recent", label: "Follow" }] as const;
type FeedMode = typeof feedOptions[number]["id"];
type FeedPage = { postsList: Post[]; pagination: { totalPages: number; feedId?: string }; fallback?: boolean };

export default function PostsList({ rootRef }: { rootRef?: RefObject<HTMLElement> }) {
    const draftScope = useId();
    const confirmDiscard = useConfirmDiscard();
    const http = usePrivateHttp();
    const dispatch = useAppDispatch();
    const posts = useAppSelector(state => state.postsListSlice);
    const userId = useAppSelector(state => state.authSlice.userInfo?._id);
    const [mode, setMode] = useState<FeedMode>("recommended");
    useEventSource(mode === "recommended" ? "FOR_YOU" : mode === "recent" ? "FOLLOWING" : "OTHER");
    // Ẩn bài của chính mình (kể cả bài vừa đăng). Bài vừa thích vẫn giữ nguyên chỗ,
    // backend sẽ loại bài đã thích ở lần tải bảng tin sau.
    const visiblePosts = mode === "recommended" && userId
        ? posts.filter(post => post.userId?._id !== userId)
        : posts;
    const [request, setRequest] = useState({ page: 1 });
    const [totalPages, setTotalPages] = useState(1);
    const [error, setError] = useState("");
    const [fallback, setFallback] = useState(false);
    const [loading, setLoading] = useState(true);
    const [loginPrompt, setLoginPrompt] = useState(false);
    const [loginPromptForFollow, setLoginPromptForFollow] = useState(false);
    const feedEndpoint = useRef("/post/feed");
    const feedId = useRef<string>();
    const hasMore = request.page < totalPages;

    useEffect(() => {
        const controller = new AbortController();
        const { page } = request;
        const useRecommendations = Boolean(userId && mode === "recommended");
        const useFollowingFeed = Boolean(userId && mode === "recent");
        if (page === 1) {
            // Do not leave the previous feed visible while a different feed is loading.
            dispatch(postsListActions.addPosts([]));
            setTotalPages(1);
        }
        const options = {
            params: { page, limit: 10, ...(page > 1 && useRecommendations && feedId.current && { feedId: feedId.current }) },
            signal: controller.signal,
        };

        async function loadPage() {
            let endpoint = page === 1
                ? (useRecommendations ? "/post/recommended" : useFollowingFeed ? "/post/following" : "/post/feed")
                : feedEndpoint.current;
            try {
                let result;
                if (page === 1 && useRecommendations) {
                    try {
                        result = await http.get<FeedPage>(endpoint, options);
                    } catch (reason) {
                        if (controller.signal.aborted || (isAxiosError(reason) && reason.response?.status === 401)) throw reason;
                    }
                    if (!result?.data.pagination.feedId && !result?.data.postsList.length && !controller.signal.aborted) {
                        endpoint = "/post/public-feed";
                        result = await http.get<FeedPage>(endpoint, options);
                    }
                } else {
                    result = await http.get<FeedPage>(endpoint, options);
                }
                if (!result || controller.signal.aborted) return;
                const { data } = result;
                feedEndpoint.current = endpoint;
                feedId.current = useRecommendations ? data.pagination.feedId : undefined;
                setFallback(useRecommendations && (Boolean(data.fallback) || endpoint === "/post/public-feed"));
                setTotalPages(data.pagination.totalPages);
                dispatch(page === 1 ? postsListActions.addPosts(data.postsList) : postsListActions.appendPosts(data.postsList));
            } catch (reason) {
                if (controller.signal.aborted) return;
                if (page > 1 && useRecommendations && isAxiosError(reason) && reason.response?.data?.code === "FEED_EXPIRED") {
                    feedId.current = undefined;
                    setRequest({ page: 1 });
                    return;
                }
                setError("Unable to load feed.");
            } finally {
                if (!controller.signal.aborted) setLoading(false);
            }
        }

        setLoading(true);
        setError("");
        void loadPage();
        return () => controller.abort();
    }, [http, dispatch, request, mode, userId]);

    const loadMore = useCallback(() => {
        if (loading || (!error && !hasMore)) return;
        setLoading(true);
        setRequest(current => current === request ? { page: error ? request.page : request.page + 1 } : current);
    }, [error, hasMore, loading, request]);

    const sentinelRef = useInfiniteScroll({
        enabled: hasMore && !error && !loading, onReach: loadMore, rootRef, rootMargin: "0px 0px 240px",
    });

    function changeMode(value: FeedMode) {
        // Guests may read Latest; For you and Follow need an account.
        if (!userId && value !== "latest") {
            setLoginPromptForFollow(value === "recent");
            setLoginPrompt(true);
            return;
        }
        if (value === mode) return;
        confirmDiscard(() => {
            setMode(value);
            setRequest({ page: 1 });
            setLoading(true);
            setFallback(false);
        }, draftScope);
    }

    return (
        <div className="home-feed-list text-foreground flex flex-col items-center w-full min-w-0 mt-4">
            <div className="home-feed-tabs">
                <OptionGroup label="Feed order" options={feedOptions} value={mode} onChange={changeMode} variant="underline" />
            </div>
            {fallback && <p role="status" className="text-sm mb-3">Recommendations are unavailable. Showing recent public posts you haven’t liked.</p>}
            <DraftScope.Provider value={draftScope}>
                {visiblePosts.map(post => <PostCard key={post._id} postData={post} />)}
            </DraftScope.Provider>
            {loading && <Loading className="py-4" message={request.page === 1 ? "Loading posts…" : "Loading more posts…"} />}
            {!loading && error && <p role="alert">{error}</p>}
            {!loading && (hasMore || error) && (
                <Button className="mb-3 rounded-lg bg-lightDark px-4 py-2" onClick={loadMore}>
                    {error ? "Try again" : "Load more"}
                </Button>
            )}
            {hasMore && !error && <div ref={sentinelRef} className="h-px w-full shrink-0" aria-hidden="true" />}
            {!loading && !visiblePosts.length && !hasMore && !error && <p>No posts yet.</p>}
            {loginPrompt && (
                <LoginPromptModal
                    description={loginPromptForFollow
                        ? "Log in to see posts from accounts you follow."
                        : "Log in to see personalized posts in your For you feed."}
                    onClose={() => setLoginPrompt(false)}
                    onLogin={() => {
                        setRequest({ page: 1 });
                        setMode(loginPromptForFollow ? "recent" : "recommended");
                        setLoginPrompt(false);
                    }}
                />
            )}
        </div>
    );
}
