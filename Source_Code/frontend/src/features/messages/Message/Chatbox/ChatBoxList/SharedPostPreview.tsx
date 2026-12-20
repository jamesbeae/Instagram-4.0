import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import usePrivateHttp from "../../../../../hooks/usePrivateHttp";
import type { Post } from "../../../../../models/Post";
import Avatar from "../../../../../shared/UI/Avatar/Avatar";

export default function SharedPostPreview({ postId }: { postId: string }) {
    const http = usePrivateHttp();
    const [post, setPost] = useState<Post | null>(null);
    const [unavailable, setUnavailable] = useState(false);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let active = true;
        http.get(`/post/${encodeURIComponent(postId)}`).then(response => {
            if (active) setPost(response.data.post);
        }).catch(() => {
            if (active) setUnavailable(true);
        }).finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [http, postId]);

    const media = post?.photoVideo?.slice(0, 3) || [];
    return <Link className="shared-post-preview" to={`/post/${encodeURIComponent(postId)}`}
        aria-label={loading ? "Loading shared post" : unavailable ? "Shared post unavailable" : `Open shared post by ${post?.userId?.username || "user"}`}>
        <span className="shared-post-preview-author">
            <Avatar avatarUrl={post?.userId?.avatar} username={post?.userId?.username || "User"} className="shared-post-preview-avatar" />
            <strong>{loading ? "Loading post…" : unavailable ? "Post unavailable" : post?.userId?.username || "Shared post"}</strong>
        </span>
        {media.length > 0 && <span className="shared-post-preview-gallery" data-count={media.length}>
            {media.map((item, index) => item.type === "VIDEO" ? (
                <video key={`${item.url}-${index}`} src={item.url} muted playsInline preload="metadata" />
            ) : (
                <img key={`${item.url}-${index}`} src={item.url} alt="" loading="lazy" />
            ))}
        </span>}
        <span className="shared-post-preview-footer">
            <span className="shared-post-preview-caption">{loading ? "Fetching shared post…" : unavailable ? "This post is no longer available." : post?.caption || "Shared post"}</span>
        </span>
    </Link>;
}
