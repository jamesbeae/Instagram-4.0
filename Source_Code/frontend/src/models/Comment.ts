import { Post } from "./Post";
import { User } from "./User";

export type Comment = {
    _id: string;
    userId: User;
    postId: Post;
    content: string;
    parentCommentId?: string | null;
    createdAt: Date;
};
