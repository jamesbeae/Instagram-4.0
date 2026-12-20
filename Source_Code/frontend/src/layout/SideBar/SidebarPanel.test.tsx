import "@testing-library/jest-dom";
import { configureStore } from "@reduxjs/toolkit";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Provider } from "react-redux";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import sideBarSlice from "../../lib/redux/sideBarSlice";
import SideBar from ".";
import NavigationList from "./NavigationList";
import NotificationsModal from "../../features/notifications/Notifications";
import SearchModal from "../../features/search/Search";

const http = { get: vi.fn(), patch: vi.fn() };
vi.mock("../../hooks/usePrivateHttp", () => ({ default: () => http }));
vi.mock("../../socket/socket", () => ({ socket: { on: vi.fn(), off: vi.fn() } }));

function Location() {
    return <output>{useLocation().pathname}</output>;
}

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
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

const unreadNotice = (createdAt: string) => ({ data: { notifications: [{
    _id: "notice", receiverId: "viewer", senderId: "sender", content: "sender liked your post",
    type: "LIKE", postId: "post", createdAt, read: false,
}] } });

function renderSideBar() {
    const store = configureStore({
        reducer: { sideBarSlice: sideBarSlice.reducer, authSlice: () => ({ userInfo: { _id: "viewer" } }) },
    });
    render(<Provider store={store}><MemoryRouter><SideBar /><Location /></MemoryRouter></Provider>);
}

it("marks every notification as read on the server when the panel opens", async () => {
    const createdAt = new Date(Date.now() - 5 * 60_000).toISOString();
    http.get.mockResolvedValue(unreadNotice(createdAt));
    http.patch.mockResolvedValue({});
    renderSideBar();

    const badge = await screen.findByRole("button", { name: "Notifications, 1 unread" });
    fireEvent.click(badge);
    expect(http.patch).toHaveBeenCalledWith("/notification/read-all");
    expect(badge).toHaveAccessibleName("Notifications");
    expect(screen.getByText(/^\d+m ago$/)).toHaveAttribute("datetime", createdAt);
    const row = screen.getByRole("listitem");
    expect(row).toHaveAttribute("data-unread", "false");
    expect(screen.getByText("Read", { exact: true })).toHaveClass("sr-only");

    // Marking one as unread while the panel stays open is kept.
    const options = screen.getByRole("button", { name: "Notification options" });
    fireEvent.click(options);
    expect(screen.getByRole("button", { name: "Dismiss" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Mark as unread" }));
    expect(await screen.findByText("Unread")).toHaveClass("sr-only");
    expect(row).toHaveAttribute("data-unread", "true");
    expect(badge).toHaveAccessibleName("Notifications, 1 unread");
    expect(http.patch).toHaveBeenLastCalledWith("/notification/notice/read", { read: false });

    fireEvent.click(screen.getByRole("button", { name: /sender liked your post/ }));
    expect(await screen.findByText("/post/post")).toBeVisible();
    expect(badge).toHaveAccessibleName("Notifications");
});

it("keeps the bar collapsed while a panel is open", async () => {
    http.get.mockResolvedValue({ data: { notifications: [] } });
    http.patch.mockResolvedValue({});
    renderSideBar();
    const bar = screen.getByRole("button", { name: "Search" }).closest(".app-sidebar");
    expect(bar).not.toHaveClass("sidebar-panel-open");

    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(bar).toHaveClass("sidebar-panel-open");
    fireEvent.click(screen.getByRole("button", { name: "Notifications" }));
    expect(bar).toHaveClass("sidebar-panel-open");
    fireEvent.click(screen.getByRole("button", { name: "Notifications" }));
    expect(bar).not.toHaveClass("sidebar-panel-open");

    // The More menu keeps the bar collapsed too, so moving the pointer away cannot clip it.
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    expect(screen.getByRole("group", { name: "More options" })).toBeVisible();
    expect(bar).toHaveClass("sidebar-panel-open");
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    expect(bar).not.toHaveClass("sidebar-panel-open");
});

it("restores the server state when marking all as read fails", async () => {
    const createdAt = new Date(Date.now() - 5 * 60_000).toISOString();
    http.get.mockResolvedValue(unreadNotice(createdAt));
    http.patch.mockRejectedValueOnce(new Error("Offline"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    renderSideBar();

    const badge = await screen.findByRole("button", { name: "Notifications, 1 unread" });
    fireEvent.click(badge);
    expect(await screen.findByRole("button", { name: "Notifications, 1 unread" })).toBe(badge);
    expect(screen.getByRole("listitem")).toHaveAttribute("data-unread", "true");
});

it("discards a pre-open response that arrives after read-all succeeds", async () => {
    const createdAt = new Date().toISOString();
    let oldResolve!: (value: ReturnType<typeof unreadNotice>) => void;
    const readNotice = unreadNotice(createdAt); readNotice.data.notifications[0].read = true;
    http.get.mockReturnValueOnce(new Promise(resolve => { oldResolve = resolve; })).mockResolvedValue(readNotice);
    http.patch.mockResolvedValue({});
    renderSideBar();
    fireEvent.click(screen.getByRole('button', { name: 'Notifications' }));
    await waitFor(() => expect(screen.getByRole('listitem')).toHaveAttribute('data-unread', 'false'));
    await act(async () => { oldResolve(unreadNotice(createdAt)); });
    expect(screen.getByRole('button', { name: 'Notifications' })).toBeInTheDocument();
    expect(screen.getByRole('listitem')).toHaveAttribute('data-unread', 'false');
});
