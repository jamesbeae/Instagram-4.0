import React from "react";
import Avatar from "../../UI/Avatar/Avatar";
import type { Notification } from "../../../models/Notification";
import calculateTimeAgo from "../../../utils/calculateTimeAgo";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faXmark } from "@fortawesome/free-solid-svg-icons";
import "./NotificationsTag.css";

const NotificationsTag: React.FC<{ notification: Notification; onDismiss: (id: string) => void; onOpen: (notification: Notification) => void }> = ({ notification, onDismiss, onOpen }) => {
    const senderName = notification.sender?.username || notification.sender?.fullName || "Someone";
    const action = notification.sender?.username && notification.content.startsWith(notification.sender.username)
        ? notification.content.slice(notification.sender.username.length).trim()
        : notification.content;

    return (
        <div className={`notification-item${notification.read ? " is-read" : " is-unread"}`}>
            <button type="button" onClick={() => onOpen(notification)} className="notification-open" aria-label={`${senderName}: ${action}`}>
                <Avatar className="h-10 w-10 shrink-0" avatarUrl={notification.sender?.avatar} username={senderName} />
                <span className="notification-copy">
                    <span className="notification-message"><strong>{senderName}</strong>{action && <> {action}</>}</span>
                    <time className="notification-time" dateTime={String(notification.createdAt)}>{calculateTimeAgo(notification.createdAt, true)} ago</time>
                </span>
                {!notification.read && <span className="notification-unread-dot" aria-label="Unread" />}
            </button>
            <button type="button" onClick={() => onDismiss(notification._id)} className="notification-dismiss" aria-label="Dismiss notification" title="Dismiss">
                <FontAwesomeIcon icon={faXmark} aria-hidden="true" />
            </button>
        </div>
    );
};

export default NotificationsTag;
