import "./App.css";
import { lazy, Suspense } from "react";
import UnsavedChangesProvider from "./shared/UnsavedChanges";
import { createBrowserRouter, RouterProvider, type RouteObject } from "react-router-dom";
import RootLayout from "./layout/RootLayout";
import { useSocket } from "./hooks/useSocket";
import { useAppSelector } from "./hooks/useStore";
import AuthInitializer from "./features/auth/AuthInitializer";
import RequireAuth from "./features/auth/RequireAuth";
import NotFound from "./layout/NotFound";
const SignUp = lazy(() => import("./features/auth/Signup"));
const Login = lazy(() => import("./features/auth/Login"));
const AdminLogin = lazy(() => import("./features/auth/Login/AdminLogin"));
const AdminSetup = lazy(() => import("./features/auth/Login/AdminSetup"));
const AdminDashboard = lazy(() => import("./features/moderation/AdminDashboard"));
const Home = lazy(() => import("./features/feed/Home"));
const Profile = lazy(() => import("./features/profile/Profile"));
const Message = lazy(() => import("./features/messages/Message"));
const PasswordRecovery = lazy(() => import("./features/auth/PasswordRecovery"));
const Discover = lazy(() => import("./features/search/Discover"));
const Workspace = lazy(() => import("./features/relationships/Workspace"));
const CreatorAnalytics = lazy(() => import("./features/statistics/CreatorAnalytics"));
const Settings = lazy(() => import("./features/profile/Settings"));
const PostPage = lazy(() => import("./features/content/PostPage"));
const ChatBox = lazy(() => import("./features/messages/Message/Chatbox"));
const routes: RouteObject[] = [
    { path: "/forgot-password", element: <PasswordRecovery key="forgot" /> },
    { path: "/reset-password", element: <PasswordRecovery key="reset" /> },
    {
        path: "/sign-up",
        element: <SignUp />,
    },
    {
        path: "/login",
        element: <Login />,
    },
    { path: "/admin/login", element: <AdminLogin /> },
    { path: "/admin/setup", element: <AdminSetup /> },
    { element: <RequireAuth adminOnly />, children: [{ path: "/admin", element: <AdminDashboard /> }] },
    // 3.6: any other address shows a page-not-found screen.
    { path: "*", element: <NotFound /> },
    {
        path: "/",
        element: <RootLayout />,
        children: [
            { index: true, element: <Home /> },
            { path: "post/:postId", element: <PostPage /> },
            { path: "explore", element: <Discover /> },
            { path: "profile/:_id", element: <Profile /> },
            { path: "reels", element: <Discover /> },
            {
                element: <RequireAuth />,
                children: [
                    { path: "settings", element: <Settings /> },
                    { path: "groups", element: <Workspace /> },
                    { path: "creator", element: <CreatorAnalytics /> },
                    { path: "message", element: <Message />, children: [{ path: ":user_id", element: <ChatBox /> }] },
                ],
            },
        ],
    },
];
const router = createBrowserRouter([{ element: <UnsavedChangesProvider />, errorElement: <NotFound />, children: routes }]);
function App() {
    const userId = useAppSelector((state) => state.authSlice.userInfo?._id);
    const isAdmin = useAppSelector((state) => state.authSlice.userInfo?.role?.name === "admin");
    // Report 2.1: messages and live notifications belong to users and content creators, not administrators.
    useSocket(isAdmin ? undefined : userId);
    return (<AuthInitializer>
            <Suspense fallback={<div role="status" className="p-6 text-foreground">Loading page…</div>}>
            <RouterProvider router={router}/>
            </Suspense>
        </AuthInitializer>);
}
export default App;
