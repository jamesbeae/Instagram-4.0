import { useContext } from 'react';
import { CommentListContext } from '..';
import CommentComposer from '../../../../interactions/CommentComposer';
import { Post } from '../../../../../models/Post';

export default function PostComment({ postId, postData }: { postId: string; postData: Post }) {
    const { commentListDispatch } = useContext(CommentListContext);
    return (
        <div className="post-detail-composer">
            <CommentComposer postId={postId} postData={postData} emoji onCreated={comment => commentListDispatch({ type: 'ADD_COMMENT', payload: comment })} />
        </div>
    );
}
