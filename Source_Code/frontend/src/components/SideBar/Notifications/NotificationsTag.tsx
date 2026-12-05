import { useEffect, useId, useRef, useState } from "react";
import { faEllipsis } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import type { Notification } from "../../../models/Notification";
import calculateTimeAgo from "../../../utils/calculateTimeAgo";
import Avatar from "../../UI/Avatar/Avatar";
import Button from "../../UI/Button/Button";
import Card from "../../UI/Card";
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
    const timeAgo = Date.now() - createdAt.getTime() < 60_000 ? "Just now" : calculateTimeAgo(createdAt) + " ago";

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
        const saved = await onSetRead(notification._id, read);
        setSaving(false);
        setError(!saved);
        return saved;
    }

    async function open() {
        if (notification.read || await changeRead(true)) onOpen(notification);
    }

    return (
        <li className="notification-row w-full border-b border-lightDark px-4 py-3" data-unread={!notification.read}>
            <div className="flex items-start gap-3">
                <Button onClick={() => void open()} disabled={saving} className="flex min-w-0 flex-1 items-start gap-3 text-left hover:opacity-80">
                    <Avatar className="h-10 w-10 shrink-0" avatarUrl={notification.sender?.avatar} username={notification.sender?.username || notification.sender?.fullName} />
                    <span className="min-w-0 flex-1">
                        <span className="block break-words text-sm text-foreground">{notification.content}</span>
                        <span className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-textSecondGray">
                            {hasTime && <time dateTime={createdAt.toISOString()} title={dateFormat.format(createdAt)}>{timeAgo}</time>}
                            <span className="sr-only">{notification.read ? "Read" : "Unread"}</span>
                        </span>
                    </span>
                </Button>
                <div ref={optionsRoot} className="relative shrink-0"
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
                        aria-expanded={Boolean(options)} aria-controls={options ? optionsId : undefined} aria-disabled={saving || undefined}
                        onClick={event => {
                            if (saving) return;
                            const button = event.currentTarget.getBoundingClientRect();
                            const panel = event.currentTarget.closest(".sidebar-panel-body")?.getBoundingClientRect();
                            const fitsAbove = panel && button.top - panel.top >= 100;
                            const fitsBelow = !panel || panel.bottom - button.bottom >= 100;
                            setOptions(current => current ? null : fitsAbove && !fitsBelow ? "above" : "below");
                        }}>
                        <FontAwesomeIcon icon={faEllipsis} aria-hidden="true" />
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
            </div>
            {error && <p role="alert" className="mt-2 text-xs text-red-400">Unable to update this notification. Try again.</p>}
        </li>
    );
}
