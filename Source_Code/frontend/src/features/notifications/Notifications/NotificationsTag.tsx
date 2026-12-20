import SystemGlyph from "../../../shared/UI/Icons/SystemGlyph";
import { useEffect, useId, useRef, useState } from "react";
import { faEllipsis } from "@fortawesome/free-solid-svg-icons";
import type { Notification } from "../../../models/Notification";
import calculateTimeAgo from "../../../utils/calculateTimeAgo";
import Avatar from "../../../shared/UI/Avatar/Avatar";
import Button from "../../../shared/UI/Button/Button";
import Card from "../../../shared/UI/Card";
import "./NotificationsTag.css";

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

export default function NotificationsTag({ notification, onDismiss, onOpen, onSetRead }: {
    notification: Notification;
    onDismiss: (id: string) => void;
    onOpen: (notification: Notification) => void;
    onSetRead: (id: string, read: boolean) => Promise<boolean>;
}) {
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(false);
    const [options, setOptions] = useState<"above" | "below" | null>(null);
    const optionsId = useId();
    const optionsRoot = useRef<HTMLDivElement>(null);
    const trigger = useRef<HTMLButtonElement>(null);
    const createdAt = new Date(notification.createdAt);
    const hasTime = Number.isFinite(createdAt.getTime());
    const timeAgo = hasTime
        ? Date.now() - createdAt.getTime() < 60_000 ? "Just now" : `${calculateTimeAgo(createdAt)} ago`
        : "";
    const isSystemNotification = notification.type === "REPORT_SUBMITTED" || notification.type === "REPORT_RESOLVED" || notification.type === "CONTENT_MODERATED";
    const senderName = isSystemNotification ? "Zocial" : notification.sender?.username || notification.sender?.fullName || "Someone";
    const action = !isSystemNotification && notification.sender?.username && notification.content.startsWith(notification.sender.username)
        ? notification.content.slice(notification.sender.username.length).trim()
        : isSystemNotification ? "" : notification.content;

    useEffect(() => {
        if (!options) return;
        function closeOnOutsideClick(event: PointerEvent) {
            if (event.target instanceof Node && !optionsRoot.current?.contains(event.target)) setOptions(null);
        }
        document.addEventListener("pointerdown", closeOnOutsideClick);
        return () => document.removeEventListener("pointerdown", closeOnOutsideClick);
    }, [options]);

    function closeOptions() {
        setOptions(null);
        trigger.current?.focus({ preventScroll: true });
    }

    async function changeRead(read: boolean) {
        if (saving) return false;
        setSaving(true);
        setError(false);
        let saved = false;
        try {
            saved = await onSetRead(notification._id, read);
        } catch {
            saved = false;
        } finally {
            setSaving(false);
        }
        setError(!saved);
        return saved;
    }

    async function openNotification() {
        if (notification.read || await changeRead(true)) onOpen(notification);
    }

    return (
        <li className={`notification-item notification-row${notification.read ? " is-read" : " is-unread"}`} data-unread={!notification.read}>
            <button type="button" onClick={() => void openNotification()} disabled={saving}
                className="notification-open" aria-label={notification.content}>
                <Avatar className="h-10 w-10 shrink-0" avatarUrl={notification.sender?.avatar} username={senderName} />
                <span className="notification-copy">
                    <span className="notification-message">{isSystemNotification ? <><strong>{senderName}</strong> {notification.content}</> : <><strong>{senderName}</strong>{action && <> {action}</>}</>}</span>
                    {hasTime && <time className="notification-time" dateTime={createdAt.toISOString()} title={dateFormat.format(createdAt)}>{timeAgo}</time>}
                    <span className="sr-only">{notification.read ? "Read" : "Unread"}</span>
                </span>
                {!notification.read && <span className="notification-unread-dot" aria-label="Unread" />}
            </button>
            <div ref={optionsRoot} className="notification-options-wrap"
                onBlur={event => {
                    if (!event.currentTarget.contains(event.relatedTarget)) setOptions(null);
                }}
                onKeyDown={event => {
                    if (event.key !== "Escape" || !options) return;
                    event.preventDefault();
                    event.stopPropagation();
                    closeOptions();
                }}>
                <Button ref={trigger} className="notification-options-trigger" aria-label="Notification options"
                    aria-expanded={Boolean(options)} aria-controls={options ? optionsId : undefined} disabled={saving}
                    onClick={event => {
                        const button = event.currentTarget.getBoundingClientRect();
                        const panel = event.currentTarget.closest(".sidebar-panel-body")?.getBoundingClientRect();
                        const fitsAbove = panel && button.top - panel.top >= 100;
                        const fitsBelow = !panel || panel.bottom - button.bottom >= 100;
                        setOptions(current => current ? null : fitsAbove && !fitsBelow ? "above" : "below");
                    }}>
                    <SystemGlyph icon={faEllipsis} aria-hidden="true" />
                </Button>
                {options && (
                    <Card id={optionsId} className="notification-options" data-placement={options}>
                        <Button onClick={() => {
                            closeOptions();
                            void changeRead(!notification.read);
                        }}>
                            {notification.read ? "Mark as unread" : "Mark as read"}
                        </Button>
                        <Button onClick={() => {
                            closeOptions();
                            onDismiss(notification._id);
                        }}>Dismiss</Button>
                    </Card>
                )}
            </div>
            {error && <p role="alert" className="notification-error">Unable to update this notification. Try again.</p>}
        </li>
    );
}
