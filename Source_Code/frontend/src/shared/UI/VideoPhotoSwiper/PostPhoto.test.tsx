import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import PostPhoto from "./PostPhoto";

afterEach(() => {
    cleanup();
    vi.useRealTimers();
});

it("retries a failed post photo and leaves it visible when the retry succeeds", () => {
    vi.useFakeTimers();
    render(<PostPhoto src="/uploads/post.jpg" alt="Photo 1" />);

    fireEvent.error(screen.getByRole("img", { name: "Photo 1" }));
    expect(screen.getByRole("status")).toHaveTextContent("Retrying photo");
    act(() => { vi.advanceTimersByTime(400); });

    const retry = screen.getByRole("img", { name: "Photo 1" });
    expect(retry).toHaveAttribute("src", new URL("/uploads/post.jpg?_media_retry=1", window.location.href).href);
    fireEvent.load(retry);
    act(() => { vi.runAllTimers(); });
    expect(screen.getByRole("img", { name: "Photo 1" })).toBe(retry);
});

it("stops retrying after two retries and never changes an external image URL", () => {
    vi.useFakeTimers();
    const src = "https://example.test/photo.jpg?signature=signed";
    render(<PostPhoto src={src} alt="Photo 2" />);

    for (const delay of [400, 1200]) {
        fireEvent.error(screen.getByRole("img", { name: "Photo 2" }));
        act(() => { vi.advanceTimersByTime(delay); });
        expect(screen.getByRole("img", { name: "Photo 2" })).toHaveAttribute("src", src);
    }
    fireEvent.error(screen.getByRole("img", { name: "Photo 2" }));
    act(() => { vi.runAllTimers(); });
    expect(screen.getByRole("status")).toHaveTextContent("This photo could not be loaded.");
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
});
