import "@testing-library/jest-dom";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import NotificationsTag from "./NotificationsTag";

afterEach(cleanup);

it("shows notification text and time together, marks unread items, and keeps dismiss separate", () => {
    const onOpen = vi.fn();
    const onDismiss = vi.fn();
    const notification = {
        _id: "notice-1",
        type: "LIKE" as const,
        userId: "viewer-1",
        postId: "post-1",
        sender: { _id: "owner-1", username: "owner", avatar: null },
        content: "owner liked your post",
        createdAt: new Date(Date.now() - 60_000),
        read: false,
    };

    const { container } = render(<NotificationsTag notification={notification} onOpen={onOpen} onDismiss={onDismiss} />);

    expect(screen.getByRole("button", { name: "owner: liked your post" })).toBeInTheDocument();
    expect(screen.getByText("owner")).toBeInTheDocument();
    expect(screen.getByText("liked your post")).toBeInTheDocument();
    expect(container.querySelector(".notification-unread-dot")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "owner: liked your post" }));
    fireEvent.click(screen.getByRole("button", { name: "Dismiss notification" }));
    expect(onOpen).toHaveBeenCalledWith(notification);
    expect(onDismiss).toHaveBeenCalledWith("notice-1");
});
