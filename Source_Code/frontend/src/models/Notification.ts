export type Notification = {
    _id: string;
    type: "LIKE" | "COMMENT" | "COMMENT_LIKE" | "COMMENT_REPLY" | "FOLLOW" | "REPORT_SUBMITTED" | "REPORT_RESOLVED" | "CONTENT_MODERATED";
    receiverId: string;
    senderId?: string;
    postId?: string | null;
    sender?: { _id: string; username?: string; fullName?: string; avatar?: string | null } | null;
    content: string;
    createdAt: string;
    read: boolean;
};
