import CurrentAccount from "./CurrentAccount";
import Suggested from "./Suggested";
import Information from "./Information";
import TopicsCard from "./TopicsCard";
import { useAppSelector } from "../../../hooks/useStore";
import { Link } from "react-router-dom";
const RightSide = () => {
    const user = useAppSelector(state => state.authSlice.userInfo);
    if (!user) return <aside aria-label="Join Zocial" className="home-right-rail guest-signup-card text-sm">
        <div className="guest-signup-content"><span className="guest-signup-mark" aria-hidden="true">Z</span><h2>A little more with an account</h2><p>Follow people, join conversations, and keep the posts you love.</p><Link to="/login" className="guest-signup-primary">Log in</Link><Link to="/sign-up" className="guest-signup-secondary">Create account</Link></div>
    </aside>;
    return (<aside aria-label="Your community" className="home-right-rail text-sm">
            <CurrentAccount />
            <Suggested />
            <TopicsCard />
            <Information />
        </aside>);
};
export default RightSide;
