import { useEffect, useState } from 'react';
import { Post } from '../../models/Post';
import { useAppSelector, useAppDispatch } from '../../hooks/useStore';
import usePrivateHttp from '../../hooks/usePrivateHttp';
import LikeIcon from '../../shared/UI/Icons/LikeIcon';
import LikedIcon from '../../shared/UI/Icons/LikedIcon';
import CommentIcon from '../../shared/UI/Icons/CommentIcon';
import SaveIcon from '../../shared/UI/Icons/SaveIcon';
import SharePostIcon from '../../shared/UI/Icons/SharePostIcon';
import ReportPostDialog from '../moderation/ReportPostDialog';
import SharePostDialog from './SharePostDialog';
import { postsListActions } from '../../lib/redux/postsListSlice';
import LoginPromptModal from '../auth/LoginPromptModal';
import SystemGlyph from '../../shared/UI/Icons/SystemGlyph';
import { faFlag } from '@fortawesome/free-solid-svg-icons';
export default function PostActions({ post, onComment, vertical = false, inlineCounts = false }: {
    post: Post;
    onComment?: () => void;
    vertical?: boolean;
    inlineCounts?: boolean;
}) {
    const http = usePrivateHttp();
    const dispatch = useAppDispatch();
    const userId = useAppSelector(s => s.authSlice.userInfo?._id);
    const [liked, setLiked] = useState(false), [count, setCount] = useState(post.likes.length), [saved, setSaved] = useState(!!post.isSaved), [busy, setBusy] = useState(false), [error, setError] = useState('');
    const [reportOpen, setReportOpen] = useState(false), [loginPrompt, setLoginPrompt] = useState(false);
    const [reportNotice, setReportNotice] = useState('');
    const [shareOpen, setShareOpen] = useState(false);
    const [shareNotice, setShareNotice] = useState('');
    const formatCount = (value: number) => new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(value);
    useEffect(() => { setLiked(post.likes.some(l => l.userId === userId)); setCount(post.likes.length); setSaved(!!post.isSaved); }, [post, userId]);
    if (!userId) return <><div className={`post-actions ${vertical ? 'post-actions-vertical' : ''} flex items-center gap-3 py-2 text-sm`}>
        <button type="button" aria-label="Like post" onClick={() => setLoginPrompt(true)}><LikeIcon />{inlineCounts && <span className="post-action-count">{formatCount(count)}</span>}{vertical && <span>{count}</span>}</button>
        <button type="button" aria-label="View comments" onClick={onComment}><CommentIcon />{inlineCounts && <span className="post-action-count">{formatCount(post.comments.length)}</span>}{vertical && <span>{post.comments.length}</span>}</button>
        <button type="button" aria-label="Share post" onClick={() => setLoginPrompt(true)}><SharePostIcon />{vertical && <span>Share</span>}</button>
        <button type="button" aria-label="Save post" className="ml-auto post-action-save" onClick={() => setLoginPrompt(true)}><SaveIcon /></button>
        <button type="button" aria-label="Report post" title="Report" onClick={() => setLoginPrompt(true)} className="post-action-report"><SystemGlyph icon={faFlag} /></button>
        {!vertical && !inlineCounts && <span>{count} {count === 1 ? 'like' : 'likes'}</span>}
    </div>{loginPrompt && <LoginPromptModal onClose={() => setLoginPrompt(false)} />}</>;
    async function like() {
        if (busy)
            return;
        setBusy(true);
        setError('');
        try {
            const wasLiked = liked;
            if (wasLiked)
                await http.delete('/like/delete-like-post', { data: { postId: post._id } });
            else
                await http.post('/like/create-like-post', { postId: post._id });
            const nextLiked = !wasLiked;
            const optimisticPost = {
                ...post,
                likes: wasLiked
                    ? post.likes.filter(like => like.userId !== userId)
                    : [...post.likes, { _id: `local-${Date.now()}`, userId: userId || '', postId: post._id }],
            };
            dispatch(postsListActions.updatePost(optimisticPost));
            window.dispatchEvent(new CustomEvent("post-updated", { detail: optimisticPost }));
            setLiked(nextLiked);
            setCount(optimisticPost.likes.length);
            try {
                const res = await http.get('/post/' + post._id);
                dispatch(postsListActions.updatePost(res.data.post));
                window.dispatchEvent(new CustomEvent("post-updated", { detail: res.data.post }));
            }
            catch {
                // The like request already succeeded; a failed refresh must not
                // tell the user that the saved action failed.
            }
        }
        catch {
            setError('Unable to update like. Please try again.');
        }
        finally {
            setBusy(false);
        }
    }
    async function save() {
        if (busy)
            return;
        setBusy(true);
        setError('');
        try {
            await http[saved ? 'delete' : 'post']('/post/' + post._id + '/save');
            setSaved(!saved);
            dispatch(postsListActions.updatePost({ ...post, isSaved: !saved }));
        }
        catch {
            setError('Unable to save post. Please try again.');
        }
        finally {
            setBusy(false);
        }
    }
    return <div><div className={`post-actions flex items-center gap-3 py-2 ${vertical ? 'post-actions-vertical' : ''}`}>
  <button type="button" aria-label={liked ? 'Unlike post' : 'Like post'} aria-pressed={liked} disabled={busy} onClick={like}>{liked ? <LikedIcon /> : <LikeIcon />}{inlineCounts && <span className="post-action-count">{formatCount(count)}</span>}{vertical && <span>{count}</span>}</button>
  <button type="button" aria-label="View comments" onClick={onComment}><CommentIcon />{inlineCounts && <span className="post-action-count">{formatCount(post.comments.length)}</span>}{vertical && <span>{post.comments.length}</span>}</button>
  <button type="button" aria-label="Share post" aria-haspopup="dialog" onClick={() => { setShareNotice(''); setShareOpen(true); }}><SharePostIcon />{vertical && <span>Share</span>}</button>
  <button type="button" aria-label={saved ? 'Unsave post' : 'Save post'} aria-pressed={saved} disabled={busy} onClick={save} className={`ml-auto post-action-save ${saved ? 'text-brand' : 'text-foreground'}`}><SaveIcon saved={saved} /></button>
  <button type="button" aria-label="Report post" title="Report" onClick={() => { setReportNotice(''); setReportOpen(true); }} className="post-action-report"><SystemGlyph icon={faFlag} /></button>
 </div>{!inlineCounts && <p className="text-sm font-semibold">{count} {count === 1 ? 'like' : 'likes'}</p>}{error && <p role="alert" className="text-xs text-red-400">{error}</p>}{reportNotice && <p role="status" className="text-xs text-textSecondGray">{reportNotice}</p>}{reportOpen && <ReportPostDialog postId={post._id} subject={[post.userId?.username && `@${post.userId.username}`, post.caption?.trim()].filter(Boolean).join(': ') || 'Selected post'} onClose={() => setReportOpen(false)}
     onSubmitted={duplicate => setReportNotice(duplicate ? 'A report for this item is already awaiting review.' : 'Report submitted and awaiting review.')} />}
     {shareNotice && <p role="status" className="text-sm">{shareNotice}</p>}
     {shareOpen && <SharePostDialog key={post._id} post={post} onClose={() => setShareOpen(false)} onSent={name => {
         setShareOpen(false);
         setShareNotice(`Post sent to ${name}.`);
     }} />}
 </div>;
}
