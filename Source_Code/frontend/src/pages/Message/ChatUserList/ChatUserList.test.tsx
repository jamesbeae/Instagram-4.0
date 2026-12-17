import "@testing-library/jest-dom";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import ChatUserList from ".";
import type { InboxUser } from "../../../components/RootLayout/MessageInboxProvider";

const http = { get: vi.fn() };
vi.mock("../../../hooks/usePrivateHttp", () => ({ default: () => http }));

afterEach(() => {
    cleanup();
    http.get.mockReset();
});

it("starts a conversation with an account that is absent from the inbox", async () => {
    http.get.mockResolvedValue({
        data: {
            users: [
                { _id: "me", fullName: "My account", username: "account_self" },
                { _id: "new", fullName: "Another account", username: "account_other" },
            ],
            pagination: { totalPages: 1 },
        },
    });
    render(
        <MemoryRouter initialEntries={["/message"]}>
            <Routes>
                <Route path="/message" element={<ChatUserList users={[]} unread={[]} online={[]} currentUserId="me" loadError={false} />} />
                <Route path="/message/new" element={<h1>New conversation</h1>} />
            </Routes>
        </MemoryRouter>,
    );
    expect(screen.getByText(/^No conversations yet\./)).toBeVisible();
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "account" } });
    const recipient = await screen.findByRole("link", { name: /Another account/ });
    expect(screen.queryByRole("link", { name: /My account/ })).not.toBeInTheDocument();
    expect(http.get).toHaveBeenCalledWith("/search", expect.objectContaining({
        params: { q: "account", scope: "users", page: 1, limit: 20 },
    }));
    fireEvent.click(recipient);
    expect(screen.getByRole("heading", { name: "New conversation" })).toBeVisible();
});

it("lists mutual followers without a conversation under their own heading", () => {
    render(
        <MemoryRouter>
            <ChatUserList currentUserId="me" unread={[]} online={[]} loadError={false} users={[
                { _id: "talked", fullName: "Talked To", username: "talked", canMessage: true, lastMessage: { contents: "Hi", senderId: "me", createdAt: new Date().toISOString() } },
                { _id: "mutual", fullName: "Mutual Friend", username: "mutual", canMessage: true, lastMessage: null },
            ] as InboxUser[]} />
        </MemoryRouter>,
    );
    const heading = screen.getByRole("heading", { name: "Mutual followers" });
    const conversation = screen.getByRole("link", { name: /Talked To/ });
    const mutual = screen.getByRole("link", { name: /Mutual Friend/ });
    expect(conversation.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(heading.compareDocumentPosition(mutual) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(mutual).toHaveAttribute("href", "/message/mutual");
    expect(mutual).toHaveTextContent("@mutual");
});
