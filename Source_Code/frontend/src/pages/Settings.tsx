import SystemGlyph from "../components/UI/Icons/SystemGlyph";
import { useState, type FormEvent } from 'react';
import { faCircleHalfStroke, faIdCard, faLock, faLaptop } from '@fortawesome/free-solid-svg-icons';
import { Link } from 'react-router-dom';
import { isAxiosError } from 'axios';
import AppearanceSettings from '../components/Theme/AppearanceSettings';
import Avatar from '../components/UI/Avatar/Avatar';
import Button from '../components/UI/Button/Button';
import Card from '../components/UI/Card';
import Input from '../components/UI/Input/Input';
import { useUnsavedChanges } from '../components/UnsavedChanges';
import usePrivateHttp from '../hooks/usePrivateHttp';
import { useAppDispatch, useAppSelector } from '../hooks/useStore';
import { authActions } from '../lib/redux/authSlice';
import './Settings.css';

const sections = [
    { id: 'profile', label: 'Profile', icon: faIdCard },
    { id: 'appearance', label: 'Appearance', icon: faCircleHalfStroke },
    { id: 'password', label: 'Password', icon: faLock },
    { id: 'sessions', label: 'Sessions', icon: faLaptop },
] as const;

export default function Settings() {
    const user = useAppSelector(state => state.authSlice.userInfo);
    const profileName = user?.fullName || user?.username;
    const [activeSection, setActiveSection] = useState<typeof sections[number]['id']>('password');

    return (
        <main className="settings-page" aria-labelledby="settings-title">
            <div className="settings-content">
                <header className="settings-page-heading">
                    <span className="settings-page-kicker">ZOCIAL / CONTROL ROOM</span>
                    <h1 id="settings-title">Account settings</h1>
                    <p>Manage your profile, appearance, password, and signed-in devices.</p>
                </header>
                <div className="settings-grid">
                    <Card className="settings-section-menu">
                        <nav aria-label="Settings sections">
                            {sections.map(section => (
                                <Button key={section.id} className="settings-section-link"
                                    aria-current={activeSection === section.id ? 'true' : undefined}
                                    aria-controls={`settings-${section.id}-panel`}
                                    onClick={() => setActiveSection(section.id)}>
                                    <SystemGlyph icon={section.icon} aria-hidden="true" />
                                    {section.label}
                                </Button>
                            ))}
                        </nav>
                    </Card>
                    <div id="settings-profile-panel" hidden={activeSection !== 'profile'}>
                        {user && (
                            <Card as="section" className="settings-card" aria-labelledby="settings-profile-title">
                                <header className="settings-section-header">
                                    <span className="settings-icon" aria-hidden="true"><SystemGlyph icon={faIdCard} /></span>
                                    <h2 id="settings-profile-title">Profile</h2>
                                </header>
                                <div className="settings-profile">
                                    <span aria-hidden="true"><Avatar avatarUrl={user.avatar} username={user.username} className="settings-avatar" /></span>
                                    <div className="settings-identity">
                                        <p>{profileName}</p>
                                        {user.username && <p className="settings-muted">@{user.username}</p>}
                                    </div>
                                    <Link to={`/profile/${user._id}`} className="settings-profile-link">View profile</Link>
                                </div>
                            </Card>
                        )}
                    </div>
                    <div id="settings-appearance-panel" hidden={activeSection !== 'appearance'}>
                        <AppearanceSettings />
                    </div>
                    <div id="settings-password-panel" hidden={activeSection !== 'password'}>
                        <PasswordSettings />
                    </div>
                    <div id="settings-sessions-panel" hidden={activeSection !== 'sessions'}>
                        <SessionSettings />
                    </div>
                </div>
            </div>
        </main>
    );
}

function SessionSettings() {
    const http = usePrivateHttp();
    const dispatch = useAppDispatch();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');

    async function signOutOtherSessions() {
        if (busy) return;
        setBusy(true); setError(''); setSuccess('');
        try {
            const response = await http.post('/auth/sessions/revoke-others');
            if (response.data.accessToken) dispatch(authActions.storeNewAccessToken(response.data.accessToken));
            setSuccess('Other sign-in sessions have been signed out. This browser stays signed in.');
        } catch (reason) {
            const message = isAxiosError<{ message?: string }>(reason) ? reason.response?.data?.message : undefined;
            setError(message || 'Unable to sign out other sessions. Try again.');
        } finally { setBusy(false); }
    }

    return <Card as="section" className="settings-card settings-sessions" aria-labelledby="settings-sessions-title">
        <header className="settings-section-header">
            <span className="settings-icon" aria-hidden="true"><SystemGlyph icon={faLaptop} /></span>
            <h2 id="settings-sessions-title">Sign-in sessions</h2>
        </header>
        <div className="settings-session-current">
            <span className="settings-session-device" aria-hidden="true"><SystemGlyph icon={faLaptop} /></span>
            <div><strong>This browser</strong><p className="settings-muted">Current session · You are using this device now</p></div>
            <span className="settings-session-badge">Active</span>
        </div>
        <p className="settings-muted">Sign out other devices if you no longer recognize them or have finished using them. This browser will remain signed in.</p>
        {error && <p role="alert" className="settings-error">{error}</p>}
        {success && <p role="status" className="settings-success">{success}</p>}
        <div className="settings-form-actions">
            <span className="settings-muted">All other access tokens and refresh sessions will be revoked.</span>
            <Button type="button" className="settings-submit" disabled={busy} onClick={() => void signOutOtherSessions()}>
                {busy ? 'Signing out…' : 'Sign out other sessions'}
            </Button>
        </div>
    </Card>;
}

function PasswordSettings() {
    const http = usePrivateHttp();
    const dispatch = useAppDispatch();
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);
    const { markSaved } = useUnsavedChanges(Boolean(currentPassword || newPassword));
    const canSubmit = Boolean(currentPassword) && newPassword.length >= 8 && !saving;

    async function changePassword(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!canSubmit) return;
        setSaving(true);
        setError('');
        try {
            await http.post('/auth/change-password', { currentPassword, newPassword });
            markSaved();
            dispatch(authActions.loggedOut());
        } catch (reason) {
            const message = isAxiosError<{ message?: string }>(reason) ? reason.response?.data?.message : undefined;
            setError(message || 'Unable to change password. Try again.');
        } finally {
            setSaving(false);
        }
    }

    return (
        <Card as="section" className="settings-card settings-password" aria-labelledby="settings-password-title">
            <header className="settings-section-header">
                <span className="settings-icon" aria-hidden="true"><SystemGlyph icon={faLock} /></span>
                <h2 id="settings-password-title">Change password</h2>
            </header>
            <form onSubmit={changePassword} aria-busy={saving} className="settings-password-form">
                <div className="settings-password-fields">
                    <div className="settings-field">
                        <label htmlFor="settings-current-password">Current password</label>
                        <Input id="settings-current-password" name="currentPassword" type="password" autoComplete="current-password"
                            className="settings-input" required disabled={saving} getInputValueHandler={setCurrentPassword} />
                    </div>
                    <div className="settings-field">
                        <label htmlFor="settings-new-password">New password</label>
                        <Input id="settings-new-password" name="newPassword" type="password" autoComplete="new-password"
                            className="settings-input" required minLength={8} maxLength={128} disabled={saving}
                            aria-describedby="settings-password-hint" getInputValueHandler={setNewPassword} />
                        <p id="settings-password-hint" className="settings-muted">Use at least 8 characters.</p>
                    </div>
                </div>
                {error && <p role="alert" className="settings-error">{error}</p>}
                <div className="settings-form-actions">
                    <p className="settings-muted">Changing your password signs you out on all devices.</p>
                    <Button variant="primary" type="submit" className="settings-submit" disabled={!canSubmit}>
                        {saving ? 'Changing password…' : 'Change password'}
                    </Button>
                </div>
            </form>
        </Card>
    );
}
