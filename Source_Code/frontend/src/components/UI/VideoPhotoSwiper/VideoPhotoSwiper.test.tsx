import "@testing-library/jest-dom";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import VideoPhotoSwiper from "./index";

vi.mock("swiper/react", () => ({
    Swiper: ({ children, className }: { children: React.ReactNode; className: string }) => <div className={className}>{children}</div>,
    SwiperSlide: ({ children, className }: { children: React.ReactNode; className: string }) => <div className={className}>{children}</div>,
}));
vi.mock("swiper/modules", () => ({ Navigation: {}, Pagination: {} }));
vi.mock("../SwiperPaginationNavigation", () => ({ default: () => null }));

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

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

it("plays, pauses, mutes and seeks the displayed video", () => {
    const { container } = render(<VideoPhotoSwiper adaptiveHeight videoPhotoList={[{ _id: 'clip', url: '/clip.mp4', type: 'VIDEO' }]} />);
    const video = container.querySelector('video')!;
    Object.defineProperty(video, 'duration', { configurable: true, value: 120 });
    Object.defineProperty(video, 'paused', { configurable: true, get: () => !video.dataset.playing });
    const play = vi.spyOn(video, 'play').mockImplementation(async () => { video.dataset.playing = 'yes'; fireEvent.play(video); });
    const pause = vi.spyOn(video, 'pause').mockImplementation(() => { delete video.dataset.playing; fireEvent.pause(video); });
    fireEvent.loadedMetadata(video);
    fireEvent.click(screen.getByRole('button', { name: 'Play video' }));
    expect(play).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Pause video' }));
    expect(pause).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Unmute video' }));
    expect(video.muted).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Mute video' }));
    expect(video.muted).toBe(true);
    fireEvent.change(screen.getByRole('slider', { name: 'Video progress' }), { target: { value: '30' } });
    expect(video.currentTime).toBe(30);
    expect(screen.getByText('0:30 / 2:00')).toBeInTheDocument();
});
