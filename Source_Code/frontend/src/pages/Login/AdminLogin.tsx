import SystemGlyph from "../../components/UI/Icons/SystemGlyph";
import { Navigate, useLocation } from "react-router-dom";
import { faShieldHalved } from "@fortawesome/free-solid-svg-icons";
import AuthLayout from "../../components/AuthLayout";
import { useAppSelector } from "../../hooks/useStore";
import LoginForm from "./LoginForm";
import "./AdminLogin.css";

export default function AdminLogin() {
    const role = useAppSelector(state => state.authSlice.userInfo?.role?.name);
    // Set by /admin/setup after it creates the first admin.
    const notice = (useLocation().state as { notice?: string } | null)?.notice;
    if (role === "admin") return <Navigate to="/admin" replace />;

    return (
        <AuthLayout title="Admin sign in" className="admin-auth"
            icon={<span className="admin-auth-icon" aria-hidden="true"><SystemGlyph icon={faShieldHalved} /></span>}
            description="Authorized administrators only"
            link={{ to: "/login", label: "Back to log in" }}>
            {notice && <p role="status" className="text-sm">{notice}</p>}
            <LoginForm admin />
        </AuthLayout>
    );
}
