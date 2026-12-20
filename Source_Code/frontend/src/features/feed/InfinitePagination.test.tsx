import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { configureStore } from "@reduxjs/toolkit";
import { useRef } from "react";
import { Provider } from "react-redux";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import postsListSlice from "../../lib/redux/postsListSlice";
import type { Message } from "../../models/Message";
import PostsList from "./Home/PostsList";
import ChatBoxList from "../messages/Message/Chatbox/ChatBoxList";

const http = { get: vi.fn() };
vi.mock("../../hooks/usePrivateHttp", () => ({ default: () => http }));
vi.mock("./PostCard", () => ({
    default: ({ postData }: { postData: { caption: string } }) => <article>{postData.caption}</article>,
}));

const observers: { root: Element | Document | null | undefined; intersect: () => void }[] = [];

beforeEach(() => {
    vi.stubGlobal("IntersectionObserver", class {
        constructor(callback: IntersectionObserverCallback, options: IntersectionObserverInit) {
            observers.push({
                root: options.root,
                intersect: () => callback([{ isIntersecting: true } as IntersectionObserverEntry], this as unknown as IntersectionObserver),
            });
        }
        observe() {}
        disconnect() {}
    });
});

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    http.get.mockReset();
    observers.length = 0;
});

function makeStore() {
    return configureStore({
        reducer: { postsListSlice: postsListSlice.reducer, authSlice: () => ({ userInfo: { _id: "me" } }) },
    });
}

function Feed() {
    const root = useRef<HTMLElement>(null);
    return <main ref={root}><PostsList rootRef={root} /></main>;
}

it("auto-loads the next feed page once and retries the same page from the same feed", async () => {
    const page = (postsList: { _id: string; caption: string }[]) => ({ data: { postsList, pagination: { totalPages: 2 } } });
    http.get.mockResolvedValueOnce(page([]))
        .mockResolvedValueOnce(page([{ _id: "1", caption: "First post" }]))
        .mockRejectedValueOnce(new Error("Offline"))
        .mockResolvedValueOnce(page([{ _id: "1", caption: "First post" }, { _id: "2", caption: "Second post" }]));
    render(<Provider store={makeStore()}><Feed /></Provider>);

    await screen.findByText("First post");
    await waitFor(() => expect(observers[0]?.root).toBe(screen.getByRole("main")));
    act(() => {
        observers[0].intersect();
        observers[0].intersect();
    });
    await screen.findByRole("alert");
    expect(http.get.mock.calls.map(([url, options]) => [url, options.params.page]))
        .toEqual([["/post/recommended", 1], ["/post/public-feed", 1], ["/post/public-feed", 2]]);

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByText("Second post");
    expect(http.get).toHaveBeenLastCalledWith("/post/public-feed", expect.objectContaining({ params: { page: 2, limit: 10 } }));
    expect(screen.getAllByRole("article")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Load more" })).not.toBeInTheDocument();
});

it("loads older chat messages from the top and keeps the visible messages in place", async () => {
    const message = (id: string): Message => ({ _id: id, contents: id, sender_id: "peer", createdAt: new Date() });
    const newer = [message("recent"), message("latest")];
    const loadOlder = vi.fn(async () => {});
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
        const history = this.closest<HTMLElement>(".message-history");
        const rows = [...(history?.querySelectorAll(".message-bubble-row") ?? [])];
        const index = rows.indexOf(this);
        return { top: index < 0 ? 0 : index * 100 - history!.scrollTop } as DOMRect;
    });
    const store = makeStore();
    const view = (messages: Message[]) => (
        <Provider store={store}><ChatBoxList messages={messages} loadOlder={loadOlder} canMessage loadingOlder={false} olderError={false} /></Provider>
    );
    const { rerender } = render(view(newer));
    const history = screen.getByRole("log");
    Object.defineProperties(history, { scrollHeight: { value: 400 }, clientHeight: { value: 100 } });
    history.scrollTop = 8;
    fireEvent.scroll(history);

    await waitFor(() => expect(observers[0].root).toBe(history));
    act(() => observers[0].intersect());
    expect(loadOlder).toHaveBeenCalledOnce();

    rerender(view([message("older"), ...newer]));
    expect(screen.getByText("older")).toBeInTheDocument();
    expect(history.scrollTop).toBe(108);
});
