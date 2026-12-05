import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import VideoPhotoSwiper from "./index";

vi.mock("swiper/react", () => ({
    Swiper: ({ children, className }: { children: React.ReactNode; className: string }) => <div className={className}>{children}</div>,
    SwiperSlide: ({ children, className }: { children: React.ReactNode; className: string }) => <div className={className}>{children}</div>,
}));
vi.mock("swiper/modules", () => ({ Navigation: {}, Pagination: {} }));
vi.mock("../SwiperPaginationNavigation", () => ({ default: () => null }));

it("keeps portrait videos in the full-width adaptive frame with contained media", () => {
    const { container } = render(<VideoPhotoSwiper adaptiveHeight videoPhotoList={[
        { _id: "video-1", url: "/uploads/portrait.mp4", type: "VIDEO" },
    ]} />);
    const frame = container.querySelector<HTMLDivElement>(".feed-adaptive-video-frame");
    const backdrop = container.querySelector<HTMLCanvasElement>(".feed-adaptive-video-backdrop");
    const video = container.querySelector<HTMLVideoElement>("video");
    expect(frame).toBeInTheDocument();
    expect(backdrop).toBeInTheDocument();
    expect(video).toBeInTheDocument();
    expect(screen.getByRole("slider", { name: "Video progress" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Play video" })).toBeInTheDocument();

    expect(frame).not.toHaveAttribute("style");
    expect(video).toHaveClass("feed-adaptive-image", "feed-adaptive-video");
});
