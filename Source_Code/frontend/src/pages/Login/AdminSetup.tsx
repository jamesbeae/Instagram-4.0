import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";
import { faShieldHalved } from "@fortawesome/free-solid-svg-icons";
import AuthLayout from "../../components/AuthLayout";
import SystemGlyph from "../../components/UI/Icons/SystemGlyph";
import Button from "../../components/UI/Button/Button";
import http from "../../lib/axios/http";
import "../../components/AuthLayout/AuthLayout.css";
import "./AdminLogin.css";

type Field = { name: string; label: string; type: string; autoComplete?: string; hint?: string };
const fields: Field[] = [
    { name: "setupToken", label: "Setup code", type: "password", autoComplete: "off", hint: "The ADMIN_SETUP_TOKEN value set on the server." },
    { name: "username", label: "Username", type: "text", autoComplete: "username" },
    { name: "fullName", label: "Full name", type: "text", autoComplete: "name" },
    { name: "email", label: "Email", type: "email", autoComplete: "email", hint: "Use a .com or .net address; admin sign in accepts only these." },
    { name: "password", label: "Password", type: "password", autoComplete: "new-password", hint: "At least 12 characters." },
    { name: "confirmPassword", label: "Confirm password", type: "password", autoComplete: "new-password" },
];

// /admin/setup: creates the first administrator. It works only while no admin exists and only with the
// server's setup code; later admins are granted in Moderation → Accounts.
export default function AdminSetup() {
    const navigate = useNavigate();
    const [open, setOpen] = useState<boolean | null>(null);
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        let active = true;
        http.get<{ open: boolean }>("/auth/admin/setup")
            .then(({ data }) => { if (active) setOpen(data.open); })
            .catch(() => { if (active) setOpen(false); });
        return () => { active = false; };
    }, []);

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy) return;
        const values = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
        if (Object.values(values).some(value => !value.trim())) { setError("Fill in every field."); return; }
        if (values.password.length < 12) { setError("Password must be at least 12 characters."); return; }
        if (values.password !== values.confirmPassword) { setError("Passwords do not match."); return; }
        setBusy(true);
        setError("");
        try {
            await http.post("/auth/admin/setup", { ...values, username: values.username.trim(), fullName: values.fullName.trim(), email: values.email.trim() });
            navigate("/admin/login", { replace: true, state: { notice: "Admin account created. Sign in to continue." } });
        } catch (reason) {
            const status = axios.isAxiosError(reason) ? reason.response?.status : undefined;
            const message = axios.isAxiosError(reason) ? reason.response?.data?.message : undefined;
            if (status === 409 && /already exists/.test(message ?? "")) setOpen(false);
            setError(status === 403 ? "The setup code is not correct."
                : status === 404 ? "Admin setup is not enabled on this server."
                    : message || "Unable to create the admin account.");
        } finally {
            setBusy(false);
        }
    }

    return (
        <AuthLayout title="Set up admin" className="admin-auth"
            icon={<span className="admin-auth-icon" aria-hidden="true"><SystemGlyph icon={faShieldHalved} /></span>}
            description="Create the first administrator account"
            link={{ to: "/admin/login", label: "Back to admin sign in" }}>
            {open === null && <p role="status" className="text-sm">Checking setup…</p>}
            {open === false && <div className="auth-form">
                <p role="status" className="text-sm">
                    Admin setup is closed. An administrator already exists, or setup is not enabled on this server.
                    Ask an administrator to grant access in Moderation → Accounts.
                </p>
                <Link to="/admin/login" className="auth-submit ui-button-primary text-center">Go to admin sign in</Link>
            </div>}
            {open && <form className="auth-form" onSubmit={submit} noValidate aria-label="Create the first admin">
                {fields.map(field => <div key={field.name} className="auth-field">
                    <label htmlFor={`admin-setup-${field.name}`}>{field.label}</label>
                    <input className="auth-input" id={`admin-setup-${field.name}`} name={field.name} type={field.type}
                        autoComplete={field.autoComplete} disabled={busy} aria-describedby={field.hint ? `admin-setup-${field.name}-hint` : undefined} />
                    {field.hint && <small id={`admin-setup-${field.name}-hint`} className="text-xs text-textSecondGray">{field.hint}</small>}
                </div>)}
                {error && <p role="alert" className="text-sm text-errorText">{error}</p>}
                <Button variant="primary" className="auth-submit" type="submit" disabled={busy}>
                    {busy ? "Creating…" : "Create admin account"}
                </Button>
            </form>}
        </AuthLayout>
    );
}
