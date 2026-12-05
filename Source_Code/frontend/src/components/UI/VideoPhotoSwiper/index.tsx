import React, { useEffect, useRef, useState } from "react";
import { Swiper, SwiperSlide } from "swiper/react";
import { Navigation, Pagination } from "swiper/modules";
import "swiper/css";
import "swiper/css/pagination";
import "swiper/css/navigation";
import SwiperPaginationNavigation from "../SwiperPaginationNavigation";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCircleXmark, faPause, faPlay, faVolumeHigh, faVolumeXmark } from "@fortawesome/free-solid-svg-icons";
import Button from "../Button/Button";
import PostPhoto from "./PostPhoto";
import { PhotoVideo } from "../../../models/PhotoVideo";

function AdaptiveVideo({ src }: { src: string }) {
    const videoRef = useRef<HTMLVideoElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const frameRequest = useRef<number | null>(null);
    const [playing, setPlaying] = useState(false);
    const [muted, setMuted] = useState(true);
    const [duration, setDuration] = useState(0);
    const [currentTime, setCurrentTime] = useState(0);

    const drawBackdropFrame = () => {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (!video || !canvas || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
        const scale = Math.min(1, 480 / Math.max(video.videoWidth, video.videoHeight));
        const width = Math.max(1, Math.round(video.videoWidth * scale));
        const height = Math.max(1, Math.round(video.videoHeight * scale));
        if (canvas.width !== width || canvas.height !== height) {
            canvas.width = width;
            canvas.height = height;
        }
        try {
            canvas.getContext("2d")?.drawImage(video, 0, 0, width, height);
        } catch {
            // Keep the dark frame background if this media source cannot be drawn.
        }
    };

    const stopBackdropFrames = () => {
        if (frameRequest.current !== null) cancelAnimationFrame(frameRequest.current);
        frameRequest.current = null;
    };

    const startBackdropFrames = () => {
        stopBackdropFrames();
        const renderFrame = () => {
            drawBackdropFrame();
            if (videoRef.current && !videoRef.current.paused && !videoRef.current.ended) {
                frameRequest.current = requestAnimationFrame(renderFrame);
            }
        };
        frameRequest.current = requestAnimationFrame(renderFrame);
    };

    const togglePlayback = () => {
        const video = videoRef.current;
        if (!video) return;
        if (video.paused) void video.play().catch(() => setPlaying(false));
        else video.pause();
    };

    const toggleMute = () => {
        const video = videoRef.current;
        if (!video) return;
        video.muted = !video.muted;
        setMuted(video.muted);
    };

    const seek = (value: number) => {
        const video = videoRef.current;
        if (!video || !Number.isFinite(value)) return;
        video.currentTime = value;
        setCurrentTime(value);
        drawBackdropFrame();
    };

    const formatTime = (seconds: number) => {
        if (!Number.isFinite(seconds)) return "0:00";
        const minutes = Math.floor(seconds / 60);
        const remainder = Math.floor(seconds % 60).toString().padStart(2, "0");
        return `${minutes}:${remainder}`;
    };

    useEffect(() => stopBackdropFrames, []);

    return (
        <div className="feed-adaptive-frame feed-adaptive-video-frame">
            <canvas ref={canvasRef} className="feed-adaptive-video-backdrop" aria-hidden="true" />
            <video ref={videoRef} muted={muted} playsInline className="feed-adaptive-image feed-adaptive-video"
                onLoadedMetadata={event => setDuration(event.currentTarget.duration || 0)}
                onLoadedData={drawBackdropFrame} onTimeUpdate={event => setCurrentTime(event.currentTarget.currentTime)}
                onSeeked={drawBackdropFrame} onPlay={() => { setPlaying(true); startBackdropFrames(); }}
                onPause={() => { setPlaying(false); drawBackdropFrame(); }} onEnded={() => { setPlaying(false); drawBackdropFrame(); }}>
                <source src={src} />
            </video>
            <div className="feed-video-controls" aria-label="Video controls">
                <div className="feed-video-control-row">
                    <button type="button" className="feed-video-control-button" aria-label={playing ? "Pause video" : "Play video"} onClick={togglePlayback}>
                        <FontAwesomeIcon icon={playing ? faPause : faPlay} aria-hidden="true" />
                    </button>
                    <span className="feed-video-time">{formatTime(currentTime)} / {formatTime(duration)}</span>
                    <span className="feed-video-controls-spacer" />
                    <button type="button" className="feed-video-control-button" aria-label={muted ? "Unmute video" : "Mute video"} onClick={toggleMute}>
                        <FontAwesomeIcon icon={muted ? faVolumeXmark : faVolumeHigh} aria-hidden="true" />
                    </button>
                </div>
                <input type="range" className="feed-video-progress" aria-label="Video progress" min={0} max={duration || 0}
                    step="0.1" value={Math.min(currentTime, duration || 0)} onChange={event => seek(Number(event.target.value))}
                    style={{ "--video-progress": `${duration ? (currentTime / duration) * 100 : 0}%` } as React.CSSProperties} />
            </div>
        </div>
    );
}

const VideoPhotoSwiper: React.FC<{
    videoPhotoList: PhotoVideo[];
    deleteVideoPhoto?: (index: number) => void;
    onPhotoClick?: (index: number) => void;
    enablePhotoZoom?: boolean;
    adaptiveHeight?: boolean;
}> = ({ videoPhotoList, deleteVideoPhoto, onPhotoClick, enablePhotoZoom = false, adaptiveHeight = false }) => {
    return (
        <Swiper grabCursor centeredSlides slidesPerView={1} className={`swiper-container relative ${adaptiveHeight ? "feed-adaptive-swiper" : "my-auto h-full"}`}
            modules={[Navigation, Pagination]} pagination={{ el: ".swiper-pagination", clickable: true }}
            navigation={{ prevEl: ".swiper-button-prev", nextEl: ".swiper-button-next" }} wrapperClass={adaptiveHeight ? "feed-adaptive-wrapper" : "h-full"}>
            {videoPhotoList.map((item, index) => (
                <SwiperSlide key={item._id ?? index} className={adaptiveHeight ? "h-auto" : "h-full"}>
                    {item.type === "PHOTO" && typeof item.url === "string"
                        ? adaptiveHeight ? <div className="feed-adaptive-frame" style={{ "--feed-media-background": `url(${JSON.stringify(item.url)})` } as React.CSSProperties}>
                            {onPhotoClick
                                ? <button type="button" aria-label={`Open photo ${index + 1} details`} onClick={() => onPhotoClick(index)} className="swiper-photo-open feed-adaptive-open">
                                    <PostPhoto key={item.url} src={item.url} alt={`Photo ${index + 1}`} className="feed-adaptive-image" />
                                </button>
                                : <PostPhoto key={item.url} src={item.url} alt={`Photo ${index + 1}`} className="feed-adaptive-image" />}
                        </div>
                            : onPhotoClick ? <button type="button" aria-label={`Open photo ${index + 1} details`} onClick={() => onPhotoClick(index)} className="swiper-photo-open"><ZoomablePhoto src={item.url} alt={`Photo ${index + 1}`} enableZoom={enablePhotoZoom} /></button>
                                : <PostPhoto key={item.url} src={item.url} alt={`Photo ${index + 1}`} className="w-full h-full object-contain" />
                        : adaptiveHeight ? <AdaptiveVideo src={item.url} /> : <video controls muted playsInline className="object-cover w-full h-full">
                            <source src={item.url} />
                        </video>}
                    {deleteVideoPhoto && (
                        <Button aria-label="Remove media" onClick={() => deleteVideoPhoto(index)}
                            className="absolute top-2 right-2 grid h-8 w-8 place-items-center rounded-full bg-black text-white">
                            <FontAwesomeIcon icon={faCircleXmark} />
                        </Button>
                    )}
                </SwiperSlide>
            ))}
            <SwiperPaginationNavigation />
        </Swiper>
    );
};
export default VideoPhotoSwiper;

export function ZoomablePhoto({ src, alt, enableZoom = true, className = "" }: {
    src: string;
    alt: string;
    enableZoom?: boolean;
    className?: string;
}) {
    const photoRef = useRef<HTMLDivElement>(null);
    const [scale, setScale] = useState(1);
    const scaleRef = useRef(1);
    const [offset, setOffset] = useState({ x: 0, y: 0 });
    const [isDragging, setIsDragging] = useState(false);
    const drag = useRef<{ pointerId: number; startX: number; startY: number; originX: number; originY: number } | null>(null);
    const moved = useRef(false);

    useEffect(() => {
        const element = photoRef.current;
        if (!element || !enableZoom) return;

        // Use a non-passive native listener so the browser doesn't scroll the
        // page instead of zooming when the pointer is over the photo.
        const onWheel = (event: WheelEvent) => {
            event.preventDefault();
            event.stopPropagation();
            const direction = event.deltaY || event.deltaX;
            if (!direction) return;
            const next = Math.min(4, Math.max(1, Math.round((scaleRef.current + (direction < 0 ? 0.15 : -0.15)) * 100) / 100));
            scaleRef.current = next;
            setScale(next);
            if (next === 1) setOffset({ x: 0, y: 0 });
        };

        element.addEventListener("wheel", onWheel, { passive: false, capture: true });
        return () => element.removeEventListener("wheel", onWheel, true);
    }, [enableZoom]);

    const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
        if (!enableZoom || scale <= 1 || event.button !== 0) return;
        drag.current = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, originX: offset.x, originY: offset.y };
        moved.current = false;
        setIsDragging(true);
        event.stopPropagation();
        event.currentTarget.setPointerCapture?.(event.pointerId);
    };

    const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
        const activeDrag = drag.current;
        if (!activeDrag || activeDrag.pointerId !== event.pointerId) return;
        event.preventDefault();
        event.stopPropagation();
        const dx = event.clientX - activeDrag.startX;
        const dy = event.clientY - activeDrag.startY;
        if (Math.abs(dx) > 2 || Math.abs(dy) > 2) moved.current = true;
        const bounds = event.currentTarget.getBoundingClientRect();
        const maxX = Math.max(0, bounds.width * (scale - 1) / 2);
        const maxY = Math.max(0, bounds.height * (scale - 1) / 2);
        setOffset({
            x: Math.max(-maxX, Math.min(maxX, activeDrag.originX + dx)),
            y: Math.max(-maxY, Math.min(maxY, activeDrag.originY + dy)),
        });
    };

    const onPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
        if (drag.current?.pointerId !== event.pointerId) return;
        drag.current = null;
        setIsDragging(false);
        event.stopPropagation();
        event.currentTarget.releasePointerCapture?.(event.pointerId);
    };

    return <div ref={photoRef} className={`zoomable-photo ${scale > 1 ? (isDragging ? "is-dragging" : "is-zoomed") : ""} ${className}`.trim()}
        title={enableZoom ? "Scroll to zoom · drag to move" : undefined}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
        onClick={event => {
            if (moved.current) { event.preventDefault(); event.stopPropagation(); moved.current = false; return; }
        }}>
        <PostPhoto key={src} src={src} alt={alt} draggable={false} style={{ transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})` }} />
    </div>;
}
