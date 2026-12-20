import Card from "../../shared/UI/Card";
import "./SideBar.css";
import SideBarLogo from "./SideBarLogo";
import NavigationList from "./NavigationList";
import { useAppSelector } from "../../hooks/useStore";
import SearchModal from "../../features/search/Search";
import NotificationsModal from "../../features/notifications/Notifications";
import CreatePost from "../../features/content/CreatePost";
import { useCallback, useEffect, useRef, useState } from "react";
import { socket } from "../../socket/socket";
import type { Notification } from "../../models/Notification";
import usePrivateHttp from "../../hooks/usePrivateHttp";
const SideBar = () => {
    const [notifications, setNotifications] = useState<Notification[]>([]);
    const privateHttp = usePrivateHttp();
    const creatingPost = useAppSelector((state) => state.sideBarSlice).creatingPost;
    const userId = useAppSelector(state => state.authSlice.userInfo?._id);
    // The More menu also keeps the bar collapsed, so hovering away cannot clip the menu.
    const openedPanel = useAppSelector(state => state.sideBarSlice.openedModal ?? (state.sideBarSlice.moreModal ? "more" : null));
    const notificationsOpen = openedPanel === "notifications";
    const unreadNotificationCount = notifications.filter(item => !item.read).length;
    const dismissNotification = async (id: string) => {
        try { await privateHttp.delete(`/notification/${id}`); setNotifications(current => current.filter(item => item._id !== id)); }
        catch { /* Keep the item visible so the user can retry. */ }
    };
    const setNotificationRead = async (id: string, read: boolean) => {
        try {
            await privateHttp.patch(`/notification/${id}/read`, { read });
            setNotifications(current => current.map(item => item._id === id ? { ...item, read } : item));
            return true;
        } catch { return false; }
    };
    const notificationRequest = useRef<AbortController>();
    const fetchNotifications = useCallback(async () => {
        if (!userId) return;
        notificationRequest.current?.abort();
        const controller = new AbortController();
        notificationRequest.current = controller;
        try {
            const { data } = await privateHttp.get<{ notifications: Notification[] }>("/notification/get-all", { signal: controller.signal });
            if (!controller.signal.aborted) setNotifications(data.notifications);
        } catch (error) {
            if (!controller.signal.aborted) console.error("Error fetching notifications:", error);
        }
    }, [privateHttp, userId]);
    useEffect(() => {
        setNotifications([]);
        if (!userId) return;
        void fetchNotifications();
        socket.on("receiveNotification", fetchNotifications);
        socket.on("notificationInboxChanged", fetchNotifications);
        socket.on("connect", fetchNotifications);
        return () => {
            notificationRequest.current?.abort();
            socket.off("receiveNotification", fetchNotifications);
            socket.off("notificationInboxChanged", fetchNotifications);
            socket.off("connect", fetchNotifications);
        };
    }, [fetchNotifications, userId]);
    // Opening the panel marks every notification as read, on the server too, so the badge stays cleared after a reload.
    useEffect(() => {
        if (!notificationsOpen || !userId) return;
        let active = true;
        // Discard a list request started before the read-all write.
        notificationRequest.current?.abort();
        setNotifications(current => current.some(item => !item.read) ? current.map(item => ({ ...item, read: true })) : current);
        privateHttp.patch("/notification/read-all").then(() => {
            if (active) void fetchNotifications();
        }).catch(async error => {
            if (!active) return;
            console.error("Error marking notifications as read:", error);
            await fetchNotifications();
        });
        return () => { active = false; };
    }, [notificationsOpen, privateHttp, userId, fetchNotifications]);
    return (<>
            <div className="sidebar-slot">
                {/* While Search or Notifications is open the bar stays collapsed, so hovering it never covers the panel. */}
                <Card className={`app-sidebar sidebar-hover-expand${openedPanel ? " sidebar-panel-open" : ""} relative z-10 flex shrink-0 flex-col px-3 pt-2 pb-5`}>
                    <SideBarLogo />
                    <NavigationList unreadNotificationCount={unreadNotificationCount} />
                </Card>
            </div>
            <SearchModal />
            <NotificationsModal notifications={notifications} onDismiss={id => void dismissNotification(id)} onSetRead={setNotificationRead} />
            {creatingPost && userId ? <CreatePost /> : null}
        </>);
};
export default SideBar;
