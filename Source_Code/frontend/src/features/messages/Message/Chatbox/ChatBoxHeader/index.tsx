import { Link } from "react-router-dom";
import Avatar from "../../../../../shared/UI/Avatar/Avatar";
import ChevronIcon from "../../../../../shared/UI/Icons/ChevronIcon";
import type { User } from "../../../../../models/User";

export default function ChatBoxHeader({ user, online }: { user?: User; online: boolean }) {
    const name = user?.username || user?.fullName;
    return (
        <header className="message-header">
            <Link className="message-back" to="/message" aria-label="Back to messages">
                <ChevronIcon />
            </Link>
            {user ? <Link className="message-profile-link" to={`/profile/${encodeURIComponent(user._id)}`}
                aria-label={`View ${name || "user"}'s profile`}>
                <span className="message-avatar" data-online={online} aria-hidden="true">
                    <Avatar avatarUrl={user.avatar} username={name} className="h-10 w-10" />
                </span>
                <div className="message-header-label">
                    <h2>{name}</h2>
                    {online && <p className="message-presence">Online</p>}
                </div>
            </Link> : <div className="message-header-label"><h2>Conversation</h2></div>}
        </header>
    );
}
