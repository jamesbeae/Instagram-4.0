import { useRef } from "react";
import PostsList from "./PostsList";
import RightSide from "./RightSide";
import StoryList from "./StoryList";

const Home = () => {
    const feedRoot = useRef<HTMLDivElement>(null);

    return (
        <div ref={feedRoot} className="home-layout home-dashboard flex-1 min-w-0 overflow-auto scrollbar-hide">
            <div className="home-primary-column">
                <header className="home-page-header">
                    <div>
                        <span className="home-page-eyebrow">ZOCIAL / HOME</span>
                        <h1>Your feed</h1>
                    </div>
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
