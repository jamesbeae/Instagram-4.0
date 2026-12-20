import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import MessageBubble from "./MessageBubble";

vi.mock("../../../../../hooks/usePrivateHttp", () => ({ default: () => ({ get: vi.fn().mockResolvedValue({ data: { post: {
    _id: "post-123", caption: "A shared caption", userId: { username: "creator" }, photoVideo: [],
} } }) }) }));

afterEach(cleanup);

it("renders web links while preserving line breaks and punctuation in messages", () => {
    const text = "Xem (https://example.com/wiki/Foo_(bar)), nhé.\nHoặc www.example.org/path?x=1&y=2!";
    const { container } = render(<MessageBubble isOwn message={{ _id: "one", contents: text, createdAt: new Date() }} />);

    expect(container.querySelector(".message-bubble")?.textContent).toBe(text);
    const [first, second] = screen.getAllByRole("link");
    expect(first).toHaveAttribute("href", "https://example.com/wiki/Foo_(bar)");
    expect(second).toHaveAttribute("href", "https://www.example.org/path?x=1&y=2");
    expect(first).toHaveAttribute("target", "_blank");
    expect(first).toHaveAttribute("rel", "noopener noreferrer");
});

it("keeps unsupported schemes, malformed links and markup as text", () => {
    const text = 'hello@www.example.com javascript:alert(1) ftp://example.net https:///broken <b>text</b>';
    const { container } = render(<MessageBubble isOwn={false} message={{ _id: "two", contents: text, createdAt: new Date() }} />);

    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(container.querySelector(".message-bubble")?.textContent).toBe(text);
    expect(container.querySelector("b")).toBeNull();
});

it("shows same-site post links as previews that navigate within the app", async () => {
    const { container } = render(<MemoryRouter><MessageBubble isOwn message={{
        _id: "three", contents: `${window.location.origin}/post/post-123`, createdAt: new Date(),
    }} /></MemoryRouter>);

    const preview = await screen.findByRole("link", { name: "Open shared post by creator" });
    expect(preview).toHaveAttribute("href", "/post/post-123");
    expect(preview).not.toHaveAttribute("target");
    expect(await screen.findByText("A shared caption")).toBeInTheDocument();
    expect(container.querySelector(".shared-post-preview")).toBeInTheDocument();
});
