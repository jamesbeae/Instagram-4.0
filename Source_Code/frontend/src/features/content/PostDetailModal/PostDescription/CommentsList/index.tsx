import Loading from "../../../../../shared/UI/Loading";
import { useContext, useEffect, useMemo, useState } from 'react';
import Avatar from '../../../../../shared/UI/Avatar/Avatar';
import { Post } from '../../../../../models/Post';
import type { Comment as CommentModel } from '../../../../../models/Comment';
import Comment from './Comment';
import usePrivateHttp from '../../../../../hooks/usePrivateHttp';
import { CommentListContext } from '..';
import CommentComposer from '../../../../interactions/CommentComposer';
import Button from '../../../../../shared/UI/Button/Button';
import { useAppDispatch } from '../../../../../hooks/useStore';
import { postsListActions } from '../../../../../lib/redux/postsListSlice';
import ExpandableCaption from '../../../../feed/ExpandableCaption';

type CommentThreadNode = { comment: CommentModel; replies: CommentThreadNode[] };
const repliesPerClick = 5;

function CommentThread({ node, postData, replyTo, setReplyTo, visibleReplyCounts, showMoreReplies, hideReplies, onDelete, onUpdate, onCreated }: {
    node: CommentThreadNode;
    postData: Post;
    replyTo: string | null;
    setReplyTo: (commentId: string | null) => void;
    visibleReplyCounts: Record<string, number>;
    showMoreReplies: (commentId: string) => void;
    hideReplies: (commentId: string) => void;
    onDelete: (commentId: string) => void;
    onUpdate: (comment: CommentModel) => void;
    onCreated: (parentId: string, comment: CommentModel) => void;
}) {
    const { comment, replies } = node;
    const visibleCount = visibleReplyCounts[comment._id] || 0;
    const visibleReplies = replies.slice(0, visibleCount);
    const remaining = replies.length - visibleCount;
    return <div className="post-detail-thread-node">
        <Comment commentData={comment} postAuthorId={postData.userId._id}
            onDelete={() => onDelete(comment._id)} onUpdate={onUpdate}
            onReply={() => setReplyTo(replyTo === comment._id ? null : comment._id)} />
        {replyTo === comment._id && <div className="post-detail-thread-composer">
            <CommentComposer postId={postData._id} postData={postData} parentCommentId={comment._id}
                onCreated={reply => onCreated(comment._id, reply)} />
            <Button type="button" onClick={() => setReplyTo(null)} className="text-xs text-textSecondGray">Cancel reply</Button>
        </div>}
        {replies.length > 0 && <>
            <div className="post-detail-thread-controls">
                {visibleCount === 0 ? <button type="button" className="post-detail-thread-toggle"
                    aria-expanded="false" aria-controls={`comment-replies-${comment._id}`}
                    onClick={() => showMoreReplies(comment._id)}>
                    <span aria-hidden="true" />View replies ({replies.length})
                </button> : <>
                    {remaining > 0 && <button type="button" className="post-detail-thread-toggle"
                        aria-expanded="true" aria-controls={`comment-replies-${comment._id}`}
                        onClick={() => showMoreReplies(comment._id)}>
                        <span aria-hidden="true" />View {Math.min(repliesPerClick, remaining)} more {remaining === 1 ? 'reply' : 'replies'}
                    </button>}
                    <button type="button" className="post-detail-thread-hide" onClick={() => hideReplies(comment._id)}>Hide replies</button>
                </>}
            </div>
            <div id={`comment-replies-${comment._id}`} className="post-detail-thread-replies" hidden={visibleCount === 0}>
                {visibleReplies.map(reply => <CommentThread key={reply.comment._id} node={reply}
                    postData={postData} replyTo={replyTo} setReplyTo={setReplyTo} visibleReplyCounts={visibleReplyCounts}
                    showMoreReplies={showMoreReplies} hideReplies={hideReplies} onDelete={onDelete}
                    onUpdate={onUpdate} onCreated={onCreated} />)}
            </div>
        </>}
    </div>;
}

export default function CommentsList({ postData }: { postData: Post }) {
    const http = usePrivateHttp();
    const dispatch = useAppDispatch();
    const { commentListState, commentListDispatch } = useContext(CommentListContext);
    const [loading, setLoading] = useState(true), [error, setError] = useState('');
    const [replyTo, setReplyTo] = useState<string | null>(null);
    const [visibleReplyCounts, setVisibleReplyCounts] = useState<Record<string, number>>({});
    const threadComments = useMemo(() => {
        const nodes = new Map<string, CommentThreadNode>();
        for (const comment of commentListState.commentsList) {
            nodes.set(comment._id, { comment, replies: [] });
        }
        const roots: CommentThreadNode[] = [];
        for (const node of nodes.values()) {
            const parent = node.comment.parentCommentId ? nodes.get(node.comment.parentCommentId) : undefined;
            if (parent && parent.comment._id !== node.comment._id) parent.replies.push(node);
            else roots.push(node);
        }
        const sortReplies = (node: CommentThreadNode) => {
            node.replies.sort((a, b) => new Date(a.comment.createdAt).getTime() - new Date(b.comment.createdAt).getTime());
            node.replies.forEach(sortReplies);
        };
        roots.forEach(sortReplies);
        return roots;
    }, [commentListState.commentsList]);
    function showMoreReplies(commentId: string) {
        setVisibleReplyCounts(current => ({ ...current, [commentId]: (current[commentId] || 0) + repliesPerClick }));
    }
    function hideReplies(commentId: string) {
        setVisibleReplyCounts(current => ({ ...current, [commentId]: 0 }));
    }
    function removeCommentTree(commentId: string) {
        const removed = new Set([commentId]);
        let changed = true;
        while (changed) {
            changed = false;
            for (const comment of commentListState.commentsList) {
                if (comment.parentCommentId && removed.has(comment.parentCommentId) && !removed.has(comment._id)) {
                    removed.add(comment._id);
                    changed = true;
                }
            }
        }
        commentListDispatch({ type: 'REMOVE_COMMENT', payload: [...removed] });
        const updatedPost = { ...postData, comments: (postData.comments || []).filter(comment => !removed.has(comment._id)) };
        dispatch(postsListActions.updatePost(updatedPost));
        window.dispatchEvent(new CustomEvent('post-updated', { detail: updatedPost }));
    }
    useEffect(() => {
        let active = true;
        setLoading(true); setError('');
        http.get('/comment/get-comments', { params: { postId: postData._id } })
            .then(response => { if (active) commentListDispatch({ type: 'SET_COMMENTS', payload: response.data.comments }); })
            .catch(() => { if (active) setError('Unable to load comments. Please reopen the post to try again.'); })
            .finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [postData._id, http, commentListDispatch]);
    return <section aria-label="Comments" className="post-detail-comments absolute inset-0 p-4 overflow-y-auto">
        {postData.caption?.trim() && <div className="post-detail-caption-block">
            <Avatar avatarUrl={postData.userId.avatar} username={postData.userId.username} className="w-9 h-9 shrink-0" />
            <div className="post-detail-caption-copy">
                <span className="post-detail-caption-author">{postData.userId.username}</span>
                <ExpandableCaption className="post-detail-caption-text">{postData.caption}</ExpandableCaption>
            </div>
        </div>}
        <div className="post-detail-comments-heading">
            <h2>Comments</h2>
            <span>{commentListState.commentsList.length}</span>
        </div>
        {threadComments.map(node => <CommentThread key={node.comment._id} node={node} postData={postData}
            replyTo={replyTo} setReplyTo={setReplyTo} visibleReplyCounts={visibleReplyCounts}
            showMoreReplies={showMoreReplies} hideReplies={hideReplies}
            onDelete={removeCommentTree}
            onUpdate={updated => commentListDispatch({ type: 'UPDATE_COMMENT', payload: updated })}
            onCreated={(parentId, reply) => {
                commentListDispatch({ type: 'ADD_COMMENT', payload: reply });
                setVisibleReplyCounts(current => ({ ...current, [parentId]: Math.max(current[parentId] || 0, commentListState.commentsList.filter(comment => comment.parentCommentId === parentId).length + 1) }));
                setReplyTo(null);
            }} />)}
        {loading && <Loading message="Loading comments…" align="start" className="text-textSecondGray" />}
        {error && <p role="alert" className="text-errorText text-sm">{error}</p>}
        {!loading && !error && !commentListState.commentsList.length && <p className="text-textGray text-sm">No comments yet.</p>}
    </section>;
}
