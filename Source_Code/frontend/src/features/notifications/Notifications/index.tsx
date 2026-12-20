import { useAppDispatch, useAppSelector } from "../../../hooks/useStore";
import type { Notification } from "../../../models/Notification";
import SidebarPanel from "../../../layout/SideBar/SidebarPanel";
import NotificationsTag from "./NotificationsTag";
import { Link, useNavigate } from "react-router-dom";
import { sideBarActions } from "../../../lib/redux/sideBarSlice";
import useEventSource from "../../../hooks/useEventSource";

export default function NotificationsModal({ notifications, onDismiss, onSetRead }: {
    notifications: Notification[];
    onDismiss: (id: string) => void;
    onSetRead: (id: string, read: boolean) => Promise<boolean>;
}) {
    const isOpen = useAppSelector(state => state.sideBarSlice.openedModal === "notifications");
    useEventSource(isOpen ? "NOTIFICATIONS" : null);
    const user = useAppSelector(state => state.authSlice.userInfo);
    const dispatch = useAppDispatch();
    const navigate = useNavigate();
    if (!isOpen) return null;

    function openNotification(notification: Notification) {
        if (notification.type === "REPORT_SUBMITTED" || notification.type === "REPORT_RESOLVED" || notification.type === "CONTENT_MODERATED") return;
        const senderId = notification.sender?._id || notification.senderId;
        // A message notice opens the conversation with its sender.
        const path = notification.type === "MESSAGE" && senderId ? `/message/${senderId}`
            : notification.postId ? `/post/${notification.postId}` : senderId && `/profile/${senderId}`;
        if (path) {
            dispatch(sideBarActions.closePanel("notifications"));
            navigate(path);
        }
    }

    return (
        <SidebarPanel name="notifications" title="Notifications">
            {!user && <div className="px-6"><p className="mb-3 text-textSecondGray">Log in to see your notifications.</p><Link className="text-brand" to="/login">Log in</Link></div>}
            {user && notifications.length === 0 && (
                <p className="px-6 text-textSecondGray">No notifications yet.</p>
            )}
            {user && notifications.length > 0 && (
                <ul>
                    {notifications.map(notification => (
                        <NotificationsTag key={notification._id} notification={notification}
                            onDismiss={onDismiss} onOpen={openNotification} onSetRead={onSetRead} />
                    ))}
                </ul>
            )}
        </SidebarPanel>
    );
}
