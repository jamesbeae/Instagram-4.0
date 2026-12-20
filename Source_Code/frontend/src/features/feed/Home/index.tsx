import { useRef } from "react";
import PostsList from "./PostsList";
import RightSide from "../../search/SuggestedAccounts";
import StoryList from "../../story-reels/StoryList";

// 3.6.5: the home page shows the story strip above the posts; Reels open from the sidebar (3.6.19).
const Home = () => {
    const feedRoot = useRef<HTMLDivElement>(null);

    return (
        <div ref={feedRoot} className="home-layout home-dashboard flex-1 min-w-0 overflow-auto scrollbar-hide">
            <div className="home-primary-column">
                <header className="home-page-header">
                    <h1>Your feed</h1>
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
