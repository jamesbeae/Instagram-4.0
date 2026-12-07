import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import usePrivateHttp from "../../../../hooks/usePrivateHttp";
import type { Post } from "../../../../models/Post";

export default function SharedPostPreview({ postId }: { postId: string }) {
    const http = usePrivateHttp();
    const [post, setPost] = useState<Post | null>(null);
    const [unavailable, setUnavailable] = useState(false);

    useEffect(() => {
        let active = true;
        http.get(`/post/${encodeURIComponent(postId)}`).then(response => {
            if (active) setPost(response.data.post);
        }).catch(() => {
            if (active) setUnavailable(true);
        });
        return () => { active = false; };
    }, [http, postId]);

    const media = post?.photoVideo?.[0];
    return <Link className="shared-post-preview" to={`/post/${encodeURIComponent(postId)}`} aria-label="Open shared post">
        {media?.type === "PHOTO" && <img className="shared-post-preview-media" src={media.url} alt="" loading="lazy" />}
        {media?.type === "VIDEO" && <video className="shared-post-preview-media" src={media.url} muted playsInline preload="metadata" />}
        <span className="shared-post-preview-copy">
            <strong>{unavailable ? "Shared post" : post?.userId?.username || "Shared post"}</strong>
            <span className="shared-post-preview-caption">{unavailable ? "This post is no longer available." : post?.caption || "Open shared post"}</span>
        </span>
    </Link>;
}
