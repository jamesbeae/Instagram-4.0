import "@testing-library/jest-dom";
import { configureStore } from "@reduxjs/toolkit";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Provider } from "react-redux";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import sideBarSlice from "../../lib/redux/sideBarSlice";
import SideBar from ".";
import NavigationList from "./NavigationList";
import NotificationsModal from "./Notifications";
import SearchModal from "./Search";

const http = { get: vi.fn(), patch: vi.fn() };
vi.mock("../../hooks/usePrivateHttp", () => ({ default: () => http }));
vi.mock("../../socket/socket", () => ({ socket: { on: vi.fn(), off: vi.fn() } }));

function Location() {
    return <output>{useLocation().pathname}</output>;
}

afterEach(() => {
    cleanup();
    http.get.mockReset();
    http.patch.mockReset();
});

it("uses shared panels for Search and Notifications and keeps More as a popup", () => {
    const store = configureStore({
        reducer: { sideBarSlice: sideBarSlice.reducer, authSlice: () => ({ userInfo: null }) },
    });
    render(
        <Provider store={store}>
            <MemoryRouter>
                <NavigationList />
                <SearchModal />
                <NotificationsModal notifications={[]} onDismiss={vi.fn()} onSetRead={vi.fn()} />
                <Location />
            </MemoryRouter>
        </Provider>,
    );

    const search = screen.getByRole("button", { name: "Search" });
    const notifications = screen.getByRole("button", { name: "Notifications" });
    const more = screen.getByRole("button", { name: "More" });

    fireEvent.click(search);
    expect(screen.getByRole("complementary", { name: "Search" })).toHaveClass("sidebar-panel");
    expect(screen.getByPlaceholderText("Search accounts or posts")).toHaveFocus();

    fireEvent.click(notifications);
    expect(search).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("complementary", { name: "Search" })).not.toBeInTheDocument();
    expect(screen.getByRole("complementary", { name: "Notifications" })).toHaveClass("sidebar-panel");
    const closeNotifications = screen.getByRole("button", { name: "Close notifications" });
    expect(closeNotifications).toHaveFocus();
    fireEvent.keyDown(closeNotifications, { key: "Escape" });
    expect(notifications).toHaveFocus();

    fireEvent.click(more);
    expect(screen.getByRole("group", { name: "More options" })).toHaveClass("sidebar-more-popup");
    expect(screen.queryByRole("complementary", { name: "More" })).not.toBeInTheDocument();
    fireEvent.keyDown(more, { key: "Escape" });
    expect(more).toHaveFocus();
    expect(more).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(more);
    fireEvent.pointerDown(document.body);
    expect(more).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(more);
    fireEvent.click(screen.getByRole("button", { name: "Account settings" }));
    expect(screen.queryByRole("group", { name: "More options" })).not.toBeInTheDocument();
    expect(screen.getByText("/settings")).toBeVisible();
});

it("shows notification times and keeps the badge in sync with saved read status", async () => {
    const createdAt = new Date(Date.now() - 5 * 60_000).toISOString();
    http.get.mockResolvedValue({ data: { notifications: [{
        _id: "notice", receiverId: "viewer", senderId: "sender", content: "sender liked your post",
        type: "LIKE", postId: "post", createdAt, read: false,
    }] } });
    http.patch.mockRejectedValueOnce(new Error("Offline")).mockResolvedValue({});
    const store = configureStore({
        reducer: { sideBarSlice: sideBarSlice.reducer, authSlice: () => ({ userInfo: { _id: "viewer" } }) },
    });
    render(<Provider store={store}><MemoryRouter><SideBar /><Location /></MemoryRouter></Provider>);

    const badge = await screen.findByRole("button", { name: "Notifications, 1 unread" });
    fireEvent.click(badge);
    expect(badge).toHaveAccessibleName("Notifications, 1 unread");
    expect(screen.getByText(/^\d+m ago$/)).toHaveAttribute("datetime", createdAt);
    const row = screen.getByRole("listitem");
    expect(row).toHaveAttribute("data-unread", "true");
    expect(screen.getByText("Unread")).toHaveClass("sr-only");
    const options = screen.getByRole("button", { name: "Notification options" });
    expect(screen.queryByRole("button", { name: "Mark as read" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Dismiss" })).not.toBeInTheDocument();

    fireEvent.click(options);
    expect(screen.getByRole("button", { name: "Dismiss" })).toBeVisible();
    fireEvent.keyDown(options, { key: "Escape" });
    expect(options).toHaveFocus();
    expect(options).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("complementary", { name: "Notifications" })).toBeVisible();

    fireEvent.click(options);
    fireEvent.click(screen.getByRole("button", { name: "Mark as read" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Try again");
    expect(badge).toHaveAccessibleName("Notifications, 1 unread");
    fireEvent.click(options);
    fireEvent.click(screen.getByRole("button", { name: "Mark as read" }));
    expect(await screen.findByText("Read", { exact: true })).toHaveClass("sr-only");
    expect(row).toHaveAttribute("data-unread", "false");
    expect(badge).toHaveAccessibleName("Notifications");
    expect(http.patch).toHaveBeenLastCalledWith("/notification/notice/read", { read: true });

    fireEvent.click(options);
    fireEvent.click(screen.getByRole("button", { name: "Mark as unread" }));
    expect(await screen.findByText("Unread")).toHaveClass("sr-only");
    expect(row).toHaveAttribute("data-unread", "true");
    expect(badge).toHaveAccessibleName("Notifications, 1 unread");
    expect(http.patch).toHaveBeenLastCalledWith("/notification/notice/read", { read: false });
    fireEvent.click(screen.getByRole("button", { name: /sender liked your post/ }));
    expect(await screen.findByText("/post/post")).toBeVisible();
    expect(badge).toHaveAccessibleName("Notifications");
});
