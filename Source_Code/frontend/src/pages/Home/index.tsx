import { useRef } from "react";
import PostsList from "./PostsList";
import RightSide from "./RightSide";
import StoryList from "./StoryList";
const Home = () => {
    const feedRoot = useRef<HTMLDivElement>(null);
    return (<div ref={feedRoot} className="home-layout flex-1 min-w-0 overflow-auto scrollbar-hide">
            <main className="home-feed-column">
                <StoryList />
                <PostsList rootRef={feedRoot} />
            </main>
            <RightSide />
        </div>);
};
export default Home;
