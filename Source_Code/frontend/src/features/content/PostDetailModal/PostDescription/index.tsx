import SystemGlyph from "../../../../shared/UI/Icons/SystemGlyph";
import React, { useReducer, createContext } from "react";
import { Post } from "../../../../models/Post";
import { Comment } from "../../../../models/Comment";
import UserTagBar from "../../../../shared/UI/UserTagBar";
import CommentsList from "./CommentsList";
import PostActions from "./PostActions";
import PostManagement from "../../PostManagement";
import Button from "../../../../shared/UI/Button/Button";
import { faXmark } from "@fortawesome/free-solid-svg-icons";
const ADD_COMMENT = "ADD_COMMENT";
const SET_COMMENTS = "SET_COMMENTS";
const REMOVE_COMMENT = "REMOVE_COMMENT";
const UPDATE_COMMENT = "UPDATE_COMMENT";
const initialCommentListState: {
    commentsList: Comment[];
} = {
    commentsList: [],
};
interface CommentListContextType {
    commentListState: typeof initialCommentListState;
    commentListDispatch: React.Dispatch<any>;
}
export const CommentListContext = createContext<CommentListContextType>({
    commentListState: initialCommentListState,
    commentListDispatch: () => { },
});
const PostDescription: React.FC<{
    postData: Post;
    onClose?: () => void;
}> = ({ postData, onClose }) => {
    const commentReducer = (state: typeof initialCommentListState, action: any) => {
        switch (action.type) {
            case REMOVE_COMMENT:
                return { ...state, commentsList: state.commentsList.filter(comment => !action.payload.includes(comment._id)) };
            case UPDATE_COMMENT:
                return { ...state, commentsList: state.commentsList.map(comment => comment._id === action.payload._id ? action.payload : comment) };
            case ADD_COMMENT:
                return {
                    ...state,
                    commentsList: [action.payload, ...state.commentsList.filter(c => c._id !== action.payload._id)],
                };
            case SET_COMMENTS:
                return {
                    ...state,
                    commentsList: [...new Map([...state.commentsList, ...action.payload].map((comment: Comment) => [comment._id, comment])).values()],
                };
            default:
                return state;
        }
    };
    const [commentListState, commentListDispatch] = useReducer(commentReducer, { ...initialCommentListState, commentsList: postData.comments || [] });
    return (<CommentListContext.Provider value={{ commentListState, commentListDispatch }}>
            <div className="post-detail-panel text-foreground w-full md:w-[405px] max-w-[500px] flex flex-col min-h-0">
                <header className="post-detail-header flex shrink-0 items-center gap-2 border-b border-lightDark px-4 py-3">
                    <UserTagBar _id={postData.userId._id} username={postData.userId.username} avatar={postData.userId.avatar}
                        className="post-detail-author min-w-0 flex-1" avatarClassName="w-9 h-9 shrink-0" />
                    <PostManagement post={postData} />
                    {onClose && <Button className="post-detail-icon-button" aria-label="Close post" onClick={onClose}>
                        <SystemGlyph icon={faXmark} />
                    </Button>}
                </header>
                <div className="relative flex-1 min-h-0">
                    <CommentsList postData={postData}/>
                </div>
                <div>
                    <PostActions postData={postData}/>
                </div>
            </div>
        </CommentListContext.Provider>);
};
export default PostDescription;
