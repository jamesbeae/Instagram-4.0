import React from "react";
import Avatar from "../UI/Avatar/Avatar";
import calculateTimeAgo from "../../utils/calculateTimeAgo";
import useRedirect from "../../hooks/useRedirect";

// 3.6.5: who may see the post. Older posts may still be limited to the author's followers.
export const audienceLabels = {
    public: { label: "Công khai", description: "Công khai" },
    group: { label: "Nhóm", description: "Chỉ nhóm được xem" },
    followers: { label: "Người theo dõi", description: "Chỉ người theo dõi được xem" },
} as const;

const PostHeader: React.FC<{
    userId: string;
    avatar: string | undefined | null;
    username: string;
    time: Date | undefined;
    visibility?: "public" | "followers" | "group";
}> = ({ userId, avatar, username, time, visibility }) => {
    // calculate time:
    const timeAgo = calculateTimeAgo(time);

    const gotoProfilePage = useRedirect().gotoProfilePage;

    return (
        <div className="flex items-center pl-1 pb-3">
            <Avatar avatarUrl={avatar} className="w-8 h-8" />

            <div className="flex items-center ml-3 mb-[2px] text-sm leading-[18px]">
                <span
                    className="font-semibold cursor-pointer"
                    onClick={() => {
                        gotoProfilePage(userId);
                    }}
                >
                    {username}
                </span>
                <span className="mx-[4px] text-textGray ">•</span>
                <span className="text-textGray">{timeAgo}</span>
                {/* 3.6.5: each post shows who may see it. */}
                {visibility && <>
                    <span className="mx-[4px] text-textGray ">•</span>
                    <span className="text-textGray" aria-label={audienceLabels[visibility].description}>{audienceLabels[visibility].label}</span>
                </>}
            </div>
        </div>
    );
};

export default PostHeader;
