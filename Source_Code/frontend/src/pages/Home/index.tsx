import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import OptionGroup from "../../components/UI/OptionGroup";
import PostsList from "./PostsList";
import RightSide from "./RightSide";
import StoryList from "./StoryList";

// 3.6.5: tabs above the feed switch between posts, stories and reels.
const contentTabs = [{ id: "posts", label: "Posts" }, { id: "stories", label: "Story" }, { id: "reels", label: "Reels" }] as const;
type ContentTab = typeof contentTabs[number]["id"];

const Home = () => {
    const feedRoot = useRef<HTMLDivElement>(null);
    const navigate = useNavigate();
    const [tab, setTab] = useState<ContentTab>("posts");
    const choose = (next: ContentTab) => {
        // Reels have their own viewer (3.6.19).
        if (next === "reels") navigate("/reels");
        else setTab(next);
    };

    return (
        <div ref={feedRoot} className="home-layout home-dashboard flex-1 min-w-0 overflow-auto scrollbar-hide">
            <div className="home-primary-column">
                <header className="home-page-header">
                    <div>
                        <span className="home-page-eyebrow">ZOCIAL / HOME</span>
                        <h1>Your feed</h1>
                    </div>
                    <OptionGroup label="Content type" options={contentTabs} value={tab} onChange={choose} />
                </header>
                <main className="home-feed-column">
                    <StoryList />
                    {tab === "posts"
                        ? <PostsList rootRef={feedRoot} />
                        : <p className="home-tab-note">Choose a story above to watch it. Stories expire after 24 hours.</p>}
                </main>
            </div>
            <RightSide />
        </div>
    );
};

export default Home;
