import "@testing-library/jest-dom";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import NotificationsTag from "./NotificationsTag";

afterEach(cleanup);

it("shows notification text and time and retains read and dismiss actions", async () => {
    const onOpen = vi.fn();
    const onDismiss = vi.fn();
    const onSetRead = vi.fn().mockResolvedValue(true);
    const notification = {
        _id: "notice-1",
        type: "LIKE" as const,
        userId: "viewer-1",
        receiverId: "viewer-1",
        postId: "post-1",
        sender: { _id: "owner-1", username: "owner", avatar: null },
        content: "owner liked your post",
        createdAt: new Date(Date.now() - 60_000).toISOString(),
        read: false,
    };

    const { container } = render(<NotificationsTag notification={notification} onOpen={onOpen} onDismiss={onDismiss} onSetRead={onSetRead} />);

    expect(screen.getByRole("button", { name: "owner liked your post" })).toBeInTheDocument();
    expect(screen.getByText("owner")).toBeInTheDocument();
    expect(screen.getByText("liked your post")).toBeInTheDocument();
    expect(container.querySelector(".notification-unread-dot")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "owner liked your post" }));
    expect(onSetRead).toHaveBeenCalledWith("notice-1", true);
    await waitFor(() => expect(onOpen).toHaveBeenCalledWith(notification));

    fireEvent.click(screen.getByRole("button", { name: "Notification options" }));
    expect(screen.getByRole("button", { name: "Mark as read" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(onDismiss).toHaveBeenCalledWith("notice-1");
});
