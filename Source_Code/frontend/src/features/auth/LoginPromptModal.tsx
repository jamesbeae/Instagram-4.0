import { useEffect, useId, useRef } from 'react';
import { Link } from 'react-router-dom';
import LoginForm from './Login/LoginForm';
import { DraftScope, useConfirmDiscard } from '../../shared/UnsavedChanges';
import Button from '../../shared/UI/Button/Button';
import Card from '../../shared/UI/Card';
import './LoginPromptModal.css';

export default function LoginPromptModal({
    onClose,
    onLogin = onClose,
    description = 'Sign in to like, comment, save, follow, and message.',
}: {
    onClose: () => void;
    onLogin?: () => void;
    description?: string;
}) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const opener = useRef(document.activeElement);
    const titleId = useId();
    const descriptionId = useId();
    const confirmDiscard = useConfirmDiscard();
    const close = () => confirmDiscard(onClose, titleId);

    useEffect(() => {
        const dialog = dialogRef.current;
        dialog?.showModal();
        return () => {
            dialog?.close();
            queueMicrotask(() => {
                const target = opener.current;
                if (target instanceof HTMLElement && target.isConnected && document.activeElement === document.body) {
                    target.focus({ preventScroll: true });
                }
            });
        };
    }, []);

    return (
        <dialog ref={dialogRef} className="login-prompt-dialog" aria-labelledby={titleId} aria-describedby={descriptionId}
            onCancel={event => { event.preventDefault(); close(); }}
            onClick={event => { if (event.target === event.currentTarget) close(); }}>
            <Card className="auth-card login-prompt-card">
                <Button className="login-prompt-close" aria-label="Close login dialog" onClick={close}>×</Button>
                <header className="login-prompt-header">
                    <h2 id={titleId}>Log in to continue</h2>
                    <p id={descriptionId}>{description}</p>
                </header>
                <DraftScope.Provider value={titleId}>
                    <LoginForm onSuccess={onLogin} />
                </DraftScope.Provider>
                <p className="login-prompt-signup">New here? <Link to="/sign-up">Create an account</Link></p>
            </Card>
        </dialog>
    );
}
