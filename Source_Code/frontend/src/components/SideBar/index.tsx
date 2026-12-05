import Card from "../UI/Card";
import "./SideBar.css";
import SideBarLogo from "./SideBarLogo";
import NavigationList from "./NavigationList";
import { useAppSelector } from "../../hooks/useStore";
import SearchModal from "./Search";
import NotificationsModal from "./Notifications";
import CreatePost from "./CreatePost";
import { useEffect, useState } from "react";
import { socket } from "../../socket/socket";
import type { Notification } from "../../models/Notification";
import usePrivateHttp from "../../hooks/usePrivateHttp";
const SideBar = () => {
    const [notifications, setNotifications] = useState<Notification[]>([]);
    const privateHttp = usePrivateHttp();
    const creatingPost = useAppSelector((state) => state.sideBarSlice).creatingPost;
    const userId = useAppSelector(state => state.authSlice.userInfo?._id);
    const notificationsOpen = useAppSelector(state => state.sideBarSlice.openedModal === "notifications");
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
    useEffect(() => {
        setNotifications([]);
        if (!userId) return;
        let request: AbortController | undefined;
        async function fetchNotifications() {
            request?.abort();
            const controller = new AbortController();
            request = controller;
            try {
                const { data } = await privateHttp.get<{ notifications: Notification[] }>("/notification/get-all", { signal: controller.signal });
                if (!controller.signal.aborted) setNotifications(data.notifications);
            } catch (error) {
                if (!controller.signal.aborted) console.error("Error fetching notifications:", error);
            }
        }
        void fetchNotifications();
        socket.on("receiveNotification", fetchNotifications);
        socket.on("notificationInboxChanged", fetchNotifications);
        socket.on("connect", fetchNotifications);
        return () => {
            request?.abort();
            socket.off("receiveNotification", fetchNotifications);
            socket.off("notificationInboxChanged", fetchNotifications);
            socket.off("connect", fetchNotifications);
        };
    }, [privateHttp, userId]);
    // Opening the panel marks every notification as read, on the server too, so the badge stays cleared after a reload.
    useEffect(() => {
        if (!notificationsOpen || !userId) return;
        setNotifications(current => current.some(item => !item.read) ? current.map(item => ({ ...item, read: true })) : current);
        privateHttp.patch("/notification/read-all").catch(async error => {
            console.error("Error marking notifications as read:", error);
            try {
                const { data } = await privateHttp.get<{ notifications: Notification[] }>("/notification/get-all");
                setNotifications(data.notifications);
            } catch { /* The next socket refresh restores the server state. */ }
        });
    }, [notificationsOpen, privateHttp, userId]);
    return (<>
            <div className="sidebar-slot">
                <Card className="app-sidebar sidebar-hover-expand relative z-10 flex shrink-0 flex-col px-3 pt-2 pb-5">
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
