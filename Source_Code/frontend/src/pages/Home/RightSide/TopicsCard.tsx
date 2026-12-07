import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useAppSelector } from "../../../hooks/useStore";

export default function TopicsCard() {
    const posts = useAppSelector((state) => state.postsListSlice);
    const navigate = useNavigate();
    const topics = useMemo(() => {
        const counts = new Map<string, number>();
        posts.forEach((post) => {
            const tags = post.caption?.match(/#[\p{L}\p{N}_]+/gu) || [];
            tags.forEach((tag) => {
                const normalized = tag.toLowerCase();
                counts.set(normalized, (counts.get(normalized) || 0) + 1);
            });
        });
        return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
    }, [posts]);

    return <section className="home-topics-card" aria-labelledby="home-topics-title">
        <div className="home-rail-heading"><div><span className="home-rail-kicker">WHAT'S MOVING</span><h2 id="home-topics-title">Topics</h2></div><button type="button" onClick={() => navigate("/explore")}>Explore</button></div>
        {topics.length ? <div className="home-topic-chips">{topics.map(([topic, count]) =>
            <button key={topic} type="button" title={`${count} posts in your feed`} onClick={() => navigate(`/explore?topic=${encodeURIComponent(topic.slice(1))}`)}>{topic}</button>
        )}</div> : <div className="home-topics-empty"><p>No topics in your feed yet.</p><button type="button" onClick={() => navigate("/explore")}>Explore posts</button></div>}
    </section>;
}
