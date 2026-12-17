import { Like } from "./Like";
import { PhotoVideo } from "./PhotoVideo";
import { User } from "./User";
import { Comment } from "./Comment";
export type Post = {
    _id: string;
    isSaved?: boolean;
    kind?: "POST" | "STORY" | "REEL";
    visibility?: "public" | "followers" | "group";
    groupId?: string | null;
    // Sent only to the author of a group post.
    groupName?: string;
    caption: string;
    createdAt?: Date;
    updatedAt?: Date;
    userId: User;
    photoVideo: PhotoVideo[];
    likes: Like[];
    comments: Comment[];
};
