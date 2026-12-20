import "@testing-library/jest-dom";
import { configureStore } from "@reduxjs/toolkit";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Provider } from "react-redux";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import sideBarSlice, { sideBarActions } from "../../../lib/redux/sideBarSlice";
import NavigationList from "../../../layout/SideBar/NavigationList";
import NotificationsModal from ".";
import type { Notification } from "../../../models/Notification";

vi.mock("../../../hooks/usePrivateHttp", () => ({ default: () => ({ get: vi.fn(), patch: vi.fn() }) }));
vi.mock("../../../socket/socket", () => ({ socket: { on: vi.fn(), off: vi.fn() } }));

function Location() {
    return <output>{useLocation().pathname}</output>;
}

afterEach(cleanup);

it("opens the conversation with the sender from a message notification", async () => {
    const store = configureStore({ reducer: { sideBarSlice: sideBarSlice.reducer, authSlice: () => ({ userInfo: { _id: "me", username: "me" } }) } });
    store.dispatch(sideBarActions.openModal("notifications"));
    const notice: Notification = {
        _id: "notice-1", type: "MESSAGE", receiverId: "me", senderId: "friend-1", conversationId: "conversation-1",
        sender: { _id: "friend-1", username: "friend" }, content: "friend sent you a message: hello",
        createdAt: new Date().toISOString(), read: false,
    };
    render(
        <Provider store={store}>
            <MemoryRouter>
                <NavigationList />
                <NotificationsModal notifications={[notice]} onDismiss={vi.fn()} onSetRead={vi.fn(async () => true)} />
                <Location />
            </MemoryRouter>
        </Provider>,
    );
    fireEvent.click(screen.getByRole("button", { name: notice.content }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("/message/friend-1"));
});
