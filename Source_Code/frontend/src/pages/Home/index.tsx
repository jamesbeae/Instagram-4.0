import { useRef } from "react";
import { useNavigate } from "react-router-dom";
import OptionGroup from "../../components/UI/OptionGroup";
import PostsList from "./PostsList";
import RightSide from "./RightSide";
import StoryList from "./StoryList";

// 3.6.5: tabs above the feed switch between posts and reels; stories stay in the strip above the feed.
const contentTabs = [{ id: "posts", label: "Posts" }, { id: "reels", label: "Reels" }] as const;
type ContentTab = typeof contentTabs[number]["id"];

const Home = () => {
    const feedRoot = useRef<HTMLDivElement>(null);
    const navigate = useNavigate();
    // Posts is the page itself; Reels have their own viewer (3.6.19).
    const choose = (next: ContentTab) => {
        if (next === "reels") navigate("/reels");
    };

    return (
        <div ref={feedRoot} className="home-layout home-dashboard flex-1 min-w-0 overflow-auto scrollbar-hide">
            <div className="home-primary-column">
                <header className="home-page-header">
                    <div>
                        <span className="home-page-eyebrow">ZOCIAL / HOME</span>
                        <h1>Your feed</h1>
                    </div>
                    <OptionGroup label="Content type" options={contentTabs} value="posts" onChange={choose} />
                </header>
                <main className="home-feed-column">
                    <StoryList />
                    <PostsList rootRef={feedRoot} />
                </main>
            </div>
            <RightSide />
        </div>
    );
};

export default Home;
