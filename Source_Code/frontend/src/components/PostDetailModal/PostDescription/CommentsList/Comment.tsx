import React, { useEffect, useState } from 'react';
import Avatar from '../../../UI/Avatar/Avatar';
import { Comment as CommentModel } from '../../../../models/Comment';
import calculateTimeAgo from '../../../../utils/calculateTimeAgo';
import split1000 from '../../../../utils/split1000';
import LikeIcon from '../../../UI/Icons/LikeIcon';
import LikedIcon from '../../../UI/Icons/LikedIcon';
import usePrivateHttp from '../../../../hooks/usePrivateHttp';
import { useAppSelector } from '../../../../hooks/useStore';
import LoginPromptModal from '../../../LoginPromptModal';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faEllipsis, faPen, faTrash } from '@fortawesome/free-solid-svg-icons';
import './Comment.css';

const Comment: React.FC<{ commentData: CommentModel; postAuthorId: string; onReply: () => void; onDelete: () => void; onUpdate: (comment: CommentModel) => void }> = ({ commentData, postAuthorId, onReply, onDelete, onUpdate }) => {
    const http = usePrivateHttp();
    const userId = useAppSelector(state => state.authSlice.userInfo?._id);
    const [likes, setLikes] = useState(commentData.likes || []);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [loginPrompt, setLoginPrompt] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [deleteError, setDeleteError] = useState('');
    const [menuOpen, setMenuOpen] = useState(false);
    const [editing, setEditing] = useState(false);
    const [editContent, setEditContent] = useState(commentData.content);
    const [savingEdit, setSavingEdit] = useState(false);
    const [editError, setEditError] = useState('');
    const liked = !!userId && likes.some(like => like.userId === userId);
    const mayDelete = !!userId && (commentData.userId._id === userId || postAuthorId === userId);
    const mayEdit = !!userId && commentData.userId._id === userId;

    useEffect(() => setLikes(commentData.likes || []), [commentData.likes]);

    async function toggleLike() {
        if (!userId) { setLoginPrompt(true); return; }
        if (busy) return;
        setBusy(true); setError('');
        const previous = likes;
        setLikes(liked ? previous.filter(like => like.userId !== userId) : [...previous, { _id: `pending-${commentData._id}`, userId, commentId: commentData._id }]);
        try {
            if (liked) await http.delete(`/comment/${commentData._id}/like`);
            else await http.post(`/comment/${commentData._id}/like`);
        } catch (reason: any) {
            setLikes(previous);
            setError(reason?.response?.data?.message || 'Unable to update comment like. Please try again.');
        } finally { setBusy(false); }
    }

    async function deleteComment() {
        if (!mayDelete || deleting || !window.confirm('Delete this comment and its replies?')) return;
        setDeleting(true); setDeleteError('');
        try { await http.delete(`/comment/${commentData._id}`); onDelete(); }
        catch (reason: any) { setDeleteError(reason?.response?.data?.message || 'Unable to delete this comment.'); }
        finally { setDeleting(false); }
    }

    async function saveEdit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const content = editContent.trim();
        if (!mayEdit || !content || content.length > 2200 || savingEdit) return;
        setSavingEdit(true); setEditError('');
        try {
            const response = await http.patch(`/comment/${commentData._id}`, { content });
            onUpdate(response.data.comment);
            setEditing(false);
        } catch (reason: any) {
            setEditError(reason?.response?.data?.message || 'Unable to edit this comment.');
        } finally { setSavingEdit(false); }
    }

    return <>
        <div className="comment-row">
            <Avatar className="h-8 w-8 shrink-0" username={commentData.userId.username} avatarUrl={commentData.userId.avatar} />
            <div className="comment-body flex min-w-0 flex-1 flex-col">
                {editing ? <form onSubmit={event => void saveEdit(event)} className="comment-edit-form">
                    <label className="sr-only" htmlFor={`edit-comment-${commentData._id}`}>Edit comment</label>
                    <textarea id={`edit-comment-${commentData._id}`} autoFocus maxLength={2200} value={editContent}
                        onChange={event => setEditContent(event.target.value)} disabled={savingEdit} />
                    {editError && <p role="alert" className="text-xs text-errorText">{editError}</p>}
                    <div className="comment-edit-actions">
                        <button type="button" onClick={() => { setEditContent(commentData.content); setEditError(''); setEditing(false); }}>Cancel</button>
                        <button type="submit" disabled={savingEdit || !editContent.trim()}>{savingEdit ? 'Saving…' : 'Save'}</button>
                    </div>
                </form> : <div className="flex-1 break-words text-sm text-foreground">
                    <span className="mr-1 cursor-pointer font-semibold">{commentData.userId.username}</span>
                    <span className="whitespace-pre-wrap break-words">{commentData.content}</span>
                </div>}
                <div className="mt-1 flex items-center gap-3 text-xs text-textSecondGray">
                    <span>{calculateTimeAgo(commentData.createdAt)}</span>
                    {likes.length > 0 && <span className="font-semibold">{split1000(likes.length)} likes</span>}
                    <button type="button" onClick={onReply} className="font-semibold hover:text-foreground">Reply</button>
                </div>
                {error && <p role="alert" className="mt-1 text-xs text-errorText">{error}</p>}
            </div>
            <div className="comment-actions">
                <button type="button" aria-label={liked ? 'Unlike comment' : 'Like comment'} aria-pressed={liked} disabled={busy} onClick={() => void toggleLike()} className="comment-like-trigger disabled:opacity-50">
                    {liked ? <LikedIcon height={14} width={14} /> : <LikeIcon height={14} width={14} />}
                </button>
                {(mayEdit || mayDelete) && <div className="comment-menu-wrap">
                <button type="button" aria-label="Comment options" aria-expanded={menuOpen} title="Comment options" onClick={() => setMenuOpen(open => !open)} className="comment-menu-trigger">
                    <FontAwesomeIcon icon={faEllipsis} />
                </button>
                {menuOpen && <div role="menu" className="comment-menu">
                    {mayEdit && <button type="button" role="menuitem" onClick={() => { setEditContent(commentData.content); setEditing(true); setMenuOpen(false); }}><FontAwesomeIcon icon={faPen} /> Edit comment</button>}
                    {mayDelete && <button type="button" role="menuitem" disabled={deleting} onClick={() => { setMenuOpen(false); void deleteComment(); }}><FontAwesomeIcon icon={faTrash} /> Delete comment</button>}
                </div>}
                </div>}
            </div>
        </div>
        {deleteError && <p role="alert" className="ml-11 mt-1 text-xs text-errorText">{deleteError}</p>}
        {loginPrompt && <LoginPromptModal onClose={() => setLoginPrompt(false)} />}
    </>;
};

export default Comment;
