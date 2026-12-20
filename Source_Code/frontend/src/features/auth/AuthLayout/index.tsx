import { useEffect, type ReactNode } from "react";
import { Link } from "react-router-dom";
import Card from "../../../shared/UI/Card";
import LogoText from "../../../shared/UI/Logo/LogoText";
import "./AuthLayout.css";

type AuthLayoutProps = {
    title: string;
    prompt?: string;
    link: { to: string; label: string };
    children: ReactNode;
    className?: string;
    icon?: ReactNode;
    description?: string;
    brandTitle?: string;
};

export default function AuthLayout({ title, prompt, link, children, className, icon, description, brandTitle }: AuthLayoutProps) {
    useEffect(() => {
        const previousTitle = document.title;
        document.title = `${title} · Zocial`;
        return () => { document.title = previousTitle; };
    }, [title]);

    return (
        <main className={className ? `auth-page ${className}` : "auth-page"}>
            <div className="auth-shell">
                <aside className="auth-brand-panel" aria-label="Zocial">
                    <div className="auth-brand"><LogoText size="small" /></div>
                    <div className="auth-brand-message">
                        <span className="auth-brand-orbit" aria-hidden="true" />
                        <h2>{brandTitle ?? (className?.includes("admin-auth") ? "Keep Zocial safe" : "Welcome back")}</h2>
                        <p>{className?.includes("admin-auth") ? "Tools for a thoughtful community" : "Connect your way"}</p>
                    </div>
                </aside>
                <Card as="section" className="auth-card" aria-labelledby="auth-title">
                    {icon}
                    <h1 id="auth-title">{title}</h1>
                    {description && <p className="auth-description">{description}</p>}
                    {children}
                    <p className="auth-switch">
                        {prompt}{" "}<Link to={link.to}>{link.label}</Link>
                    </p>
                </Card>
            </div>
        </main>
    );
}
