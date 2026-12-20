import { useEffect } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { postDetailModalActions } from "../../lib/redux/postDetailModalSlice";
import SideBar from "../SideBar";
import MessageInboxProvider from "../../features/messages/MessageInboxProvider";
import { useAppDispatch, useAppSelector } from "../../hooks/useStore";
import PostDetailModal from "../../features/content/PostDetailModal";
const RootLayout = () => {
    const dispatch = useAppDispatch();
    const { pathname, search } = useLocation();
    useEffect(() => () => { dispatch(postDetailModalActions.closePostDetailModal()); }, [dispatch, pathname, search]);
    const postDetailSlice = useAppSelector((state) => state.postDetailModalSlice);
    const isAdmin = useAppSelector((state) => state.authSlice.userInfo?.role?.name === "admin");
    // Report 2.1: the administrator works in the admin area only; the feed, profiles, posting,
    // messages and the other user screens belong to users and content creators.
    if (isAdmin) return <Navigate to="/admin" replace />;
    return (<MessageInboxProvider><div className="app-shell relative h-screen flex bg-dark">
            <SideBar />
            {postDetailSlice.isOpen && <PostDetailModal />}
            <Outlet />
        </div></MessageInboxProvider>);
};
export default RootLayout;
