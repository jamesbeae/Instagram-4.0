import '@testing-library/jest-dom';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { PhotoZoomOverlay } from './index';
import { ZoomablePhoto } from '../UI/VideoPhotoSwiper';

afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it('zooms with the mouse wheel and resets its pan when zooming back out', () => {
    render(<ZoomablePhoto src="/photo.jpg" alt="Post image" />);
    const viewport = screen.getByRole('img', { name: 'Post image' }).parentElement!;
    const image = screen.getByRole('img', { name: 'Post image' });

    fireEvent.wheel(viewport, { deltaY: -100 });
    expect(image).toHaveStyle({ transform: 'translate(0px, 0px) scale(1.15)' });

    fireEvent.wheel(viewport, { deltaY: 100 });
    expect(image).toHaveStyle({ transform: 'translate(0px, 0px) scale(1)' });
});

it('lets the user drag a zoomed photo and suppresses the click after dragging', () => {
    vi.stubGlobal('PointerEvent', MouseEvent);
    const onOpen = vi.fn();
    render(<button type="button" onClick={onOpen}><ZoomablePhoto src="/photo.jpg" alt="Post image" /></button>);
    const viewport = screen.getByRole('img', { name: 'Post image' }).parentElement!;
    const image = screen.getByRole('img', { name: 'Post image' });
    vi.spyOn(viewport, 'getBoundingClientRect').mockReturnValue({
        x: 0, y: 0, left: 0, top: 0, right: 200, bottom: 100, width: 200, height: 100, toJSON: () => ({}),
    });

    fireEvent.wheel(viewport, { deltaY: -100 });
    fireEvent.wheel(viewport, { deltaY: -100 });
    fireEvent.pointerDown(viewport, { pointerId: 1, button: 0, clientX: 40, clientY: 40 });
    fireEvent.pointerMove(viewport, { pointerId: 1, clientX: 60, clientY: 50 });
    fireEvent.pointerUp(viewport, { pointerId: 1 });
    expect(image).toHaveStyle({ transform: 'translate(20px, 10px) scale(1.3)' });

    fireEvent.click(viewport);
    expect(onOpen).not.toHaveBeenCalled();
});

it('uses the wheel in the full-screen photo viewer and keeps only its close control', () => {
    render(<PhotoZoomOverlay photo={{ url: '/photo.jpg', type: 'PHOTO' }} onClose={vi.fn()} />);
    const image = screen.getByRole('img', { name: 'Enlarged post image' });
    expect(screen.queryByRole('button', { name: 'Zoom in' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Zoom out' })).not.toBeInTheDocument();
    fireEvent.wheel(image.parentElement!, { deltaY: -100 });
    expect(image).toHaveStyle({ transform: 'translate(0px, 0px) scale(1.15)' });
});

it('focuses the viewer so Escape reaches the parent and restores the opener on close', () => {
    const opener = document.createElement('button'); document.body.append(opener); opener.focus();
    const onEscape = vi.fn();
    const view = render(<div onKeyDown={event => { if (event.key === 'Escape') onEscape(); }}>
        <PhotoZoomOverlay photo={{ url: '/photo.jpg', type: 'PHOTO' }} onClose={vi.fn()} />
    </div>);
    expect(screen.getByRole('button', { name: 'Close photo viewer' })).toHaveFocus();
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' }); expect(onEscape).toHaveBeenCalledOnce();
    view.unmount(); expect(opener).toHaveFocus(); opener.remove();
});

it('preserves zoom when a photo is retried', () => {
    vi.useFakeTimers();
    render(<ZoomablePhoto src="/uploads/post.jpg" alt="Post image" />);
    const image = screen.getByRole('img', { name: 'Post image' });
    fireEvent.wheel(image.parentElement!, { deltaY: -100 });
    fireEvent.error(image);

    act(() => { vi.advanceTimersByTime(400); });
    const retry = screen.getByRole('img', { name: 'Post image' });
    expect(retry).toHaveStyle({ transform: 'translate(0px, 0px) scale(1.15)' });
    expect(retry).toHaveAttribute('draggable', 'false');
});
