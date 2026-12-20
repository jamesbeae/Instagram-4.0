import React from "react";
import Avatar from "../../../shared/UI/Avatar/Avatar";
import calculateTimeAgo from "../../../utils/calculateTimeAgo";
import useRedirect from "../../../hooks/useRedirect";

// 3.6.5: who may see the post. Older posts may still be limited to the author's followers.
export const audienceLabels = {
    public: { label: "Public", description: "Public" },
    group: { label: "Group", description: "Only the group can see this" },
    followers: { label: "Followers", description: "Only followers can see this" },
} as const;

// The author also sees which of their groups a group post goes to.
export function audienceLabel(visibility: keyof typeof audienceLabels, groupName?: string | null) {
    const audience = audienceLabels[visibility];
    if (visibility !== "group" || !groupName) return audience;
    return { label: `${audience.label}: ${groupName}`, description: `Only ${groupName} can see this` };
}

const PostHeader: React.FC<{
    userId: string;
    avatar: string | undefined | null;
    username: string;
    time: Date | undefined;
    visibility?: "public" | "followers" | "group";
    groupName?: string | null;
}> = ({ userId, avatar, username, time, visibility, groupName }) => {
    const audience = visibility ? audienceLabel(visibility, groupName) : null;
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
                {audience && <>
                    <span className="mx-[4px] text-textGray ">•</span>
                    <span className="text-textGray" aria-label={audience.description}>{audience.label}</span>
                </>}
            </div>
        </div>
    );
};

export default PostHeader;
