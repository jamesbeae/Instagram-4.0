import { ChangeEvent, useState } from "react";
import { createPortal } from "react-dom";
import { faXmark } from "@fortawesome/free-solid-svg-icons";
import SystemGlyph from "../../../../shared/UI/Icons/SystemGlyph";
import "./EditProfileModal.css";
import { User } from "../../../../models/User";
import usePrivateHttp from "../../../../hooks/usePrivateHttp";
import {
    updateProfile,
    UpdateProfileData,
} from "../../../../services/userService";
import { useAppDispatch } from "../../../../hooks/useStore";
import { authActions } from "../../../../lib/redux/authSlice";
import Avatar from "../../../../shared/UI/Avatar/Avatar";
import Button from "../../../../shared/UI/Button/Button";
import { useUnsavedChanges } from "../../../../shared/UnsavedChanges";

type EditProfileModalProps = {
    user: User;
    onClose: () => void;
    onUpdated: (user: User) => void;
};

const EditProfileModal = ({
    user,
    onClose,
    onUpdated,
}: EditProfileModalProps) => {
    const privateHttp = usePrivateHttp();
    const dispatch = useAppDispatch();

    const [username, setUsername] = useState(user.username || "");
    const [email, setEmail] = useState(user.email || "");

    const [fullName, setFullName] = useState(
        user.fullName || ""
    );
    const [bio, setBio] = useState(user.bio || "");
    const [avatarData, setAvatarData] = useState<
        string | undefined
    >();
    const [avatarPreview, setAvatarPreview] = useState<
        string | null
    >(user.avatar || null);

    const [isSubmitting, setIsSubmitting] = useState(false);
    const [errorMessage, setErrorMessage] = useState("");
    const [avatarReading, setAvatarReading] = useState(false);
    const { markSaved, requestExit } = useUnsavedChanges(
        username !== (user.username || "") || email !== (user.email || "") || fullName !== (user.fullName || "") || bio !== (user.bio || "") || avatarData !== undefined || avatarReading,
        onClose,
    );

    function dismiss() {
        if (!isSubmitting) requestExit(onClose);
    }

    const handleAvatarChange = (
        event: ChangeEvent<HTMLInputElement>
    ) => {
        const file = event.target.files?.[0];

        if (!file) {
            return;
        }

        const allowedTypes = [
            "image/png",
            "image/jpeg",
            "image/webp",
        ];

        if (!allowedTypes.includes(file.type)) {
            setErrorMessage(
                "Only PNG, JPEG or WEBP images are allowed"
            );
            return;
        }

        if (file.size > 5 * 1024 * 1024) {
            setErrorMessage("The image must be 5 MB or smaller");
            return;
        }

        const reader = new FileReader();
        setAvatarReading(true);
        reader.onloadend = () => setAvatarReading(false);

        reader.onload = () => {
            const result = reader.result;

            if (typeof result === "string") {
                setAvatarData(result);
                setAvatarPreview(result);
                setErrorMessage("");
            }
        };

        reader.readAsDataURL(file);
    };

    const handleSubmit = async () => {
        const normalizedUsername = username.trim();
        const normalizedEmail = email.trim().toLowerCase();
        const normalizedFullName = fullName.trim();
        const normalizedBio = bio.trim();

        if (!/^[a-zA-Z0-9._]{3,30}$/.test(normalizedUsername)) {
            setErrorMessage("Username must be 3 to 30 letters, digits, dots or underscores");
            return;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
            setErrorMessage("Invalid email address");
            return;
        }

        if (normalizedFullName.length < 3) {
            setErrorMessage(
                "Full name must be at least 3 characters"
            );
            return;
        }

        if (normalizedBio.length > 500) {
            setErrorMessage(
                "Bio must be 500 characters or fewer"
            );
            return;
        }

        const data: UpdateProfileData = {
            username: normalizedUsername,
            email: normalizedEmail,
            fullName: normalizedFullName,
            bio: normalizedBio,
        };

        if (avatarData !== undefined) {
            data.avatarData = avatarData;
        }

        setIsSubmitting(true);
        setErrorMessage("");

        try {
            const response = await updateProfile(
                privateHttp,
                data
            );

            const updatedUser = response.data.userInfo;

            dispatch(
                authActions.profileUpdated(updatedUser)
            );

            markSaved();
            onUpdated(updatedUser);
            onClose();
        } catch (error) {
            console.error(error);
            const status = (error as any)?.response?.status;
            const field = (error as any)?.response?.data?.message;
            setErrorMessage(status === 409 && field === 'email' ? "This email is already in use" : status === 409 ? "This username is already taken" : "Unable to update the profile");
        } finally {
            setIsSubmitting(false);
        }
    };

    // Rendered into <body> so the backdrop covers the whole window, not only the profile column.
    return createPortal(
        <div className="profile-editor-backdrop"
            onMouseDown={event => { if (event.target === event.currentTarget) dismiss(); }}
            onKeyDown={event => {
                if (event.key !== "Escape") return;
                event.preventDefault();
                event.stopPropagation();
                dismiss();
            }}>
            <div role="dialog" aria-modal="true" aria-labelledby="profile-editor-title" className="profile-editor">
                <header className="profile-editor-header">
                    <h2 id="profile-editor-title">Edit profile</h2>
                    <button type="button" className="profile-editor-close" aria-label="Close" onClick={dismiss} disabled={isSubmitting}>
                        <SystemGlyph icon={faXmark} />
                    </button>
                </header>

                <div className="profile-editor-body">
                    <div className="profile-editor-photo">
                        <Avatar avatarUrl={avatarPreview} username={user.username} className="h-16 w-16" />
                        <div>
                            <strong>{user.username}</strong>
                            <label className="profile-editor-photo-button">
                                Change photo
                                <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden"
                                    disabled={isSubmitting || avatarReading} onChange={handleAvatarChange} />
                            </label>
                            <small>PNG, JPEG or WEBP, up to 5 MB</small>
                        </div>
                    </div>

                    <div className="profile-editor-row">
                        <label className="profile-editor-field">
                            <span>Username</span>
                            <input type="text" autoComplete="username" value={username} maxLength={30}
                                onChange={event => setUsername(event.target.value)} />
                        </label>
                        <label className="profile-editor-field">
                            <span>Full name</span>
                            <input type="text" autoFocus value={fullName} maxLength={120}
                                onChange={event => setFullName(event.target.value)} />
                        </label>
                    </div>

                    <label className="profile-editor-field">
                        <span>Email</span>
                        <input type="email" autoComplete="email" value={email} maxLength={254}
                            onChange={event => setEmail(event.target.value)} />
                    </label>

                    <label className="profile-editor-field">
                        <span className="profile-editor-label-row">Bio<small aria-hidden="true">{bio.length}/500</small></span>
                        <textarea value={bio} maxLength={500} rows={4} placeholder="Tell people a little about yourself"
                            onChange={event => setBio(event.target.value)} />
                    </label>

                    {errorMessage && <p role="alert" className="profile-editor-error">{errorMessage}</p>}
                </div>

                <footer className="profile-editor-footer">
                    <button type="button" className="profile-editor-cancel" onClick={dismiss} disabled={isSubmitting}>
                        Cancel
                    </button>
                    <Button variant="primary" onClick={handleSubmit} disabled={isSubmitting || avatarReading}
                        className="profile-editor-save">
                        {isSubmitting ? "Saving..." : "Save"}
                    </Button>
                </footer>
            </div>
        </div>,
        document.body,
    );
};

export default EditProfileModal;
