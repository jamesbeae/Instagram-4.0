import React, { useEffect, useRef, useState } from "react";
import { Swiper, SwiperSlide } from "swiper/react";
import { Navigation, Pagination } from "swiper/modules";
import "swiper/css";
import "swiper/css/pagination";
import "swiper/css/navigation";
import SwiperPaginationNavigation from "../SwiperPaginationNavigation";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCircleXmark } from "@fortawesome/free-solid-svg-icons";
import Button from "../Button/Button";
import PostPhoto from "./PostPhoto";
import { PhotoVideo } from "../../../models/PhotoVideo";

const VideoPhotoSwiper: React.FC<{
    videoPhotoList: PhotoVideo[];
    deleteVideoPhoto?: (index: number) => void;
    onPhotoClick?: (index: number) => void;
    enablePhotoZoom?: boolean;
}> = ({ videoPhotoList, deleteVideoPhoto, onPhotoClick, enablePhotoZoom = false }) => {
    return (
        <Swiper grabCursor centeredSlides slidesPerView={1} className="my-auto swiper-container relative h-full"
            modules={[Navigation, Pagination]} pagination={{ el: ".swiper-pagination", clickable: true }}
            navigation={{ prevEl: ".swiper-button-prev", nextEl: ".swiper-button-next" }} wrapperClass="h-full">
            {videoPhotoList.map((item, index) => (
                <SwiperSlide key={item._id ?? index} className="h-full">
                    {item.type === "PHOTO" && typeof item.url === "string"
                        ? onPhotoClick ? <button type="button" aria-label={`Open photo ${index + 1} details`} onClick={() => onPhotoClick(index)} className="swiper-photo-open"><ZoomablePhoto src={item.url} alt={`Photo ${index + 1}`} enableZoom={enablePhotoZoom} /></button>
                            : <PostPhoto key={item.url} src={item.url} alt={`Photo ${index + 1}`} className="w-full h-full object-contain" />
                        : <video controls muted playsInline className="object-cover w-full h-full">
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
