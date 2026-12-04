import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { PhotoZoomControls, PhotoZoomOverlay } from './index';

it('shows zoom controls directly on the post detail image', () => {
    let scale = 1;
    const onChange = vi.fn((value: number) => { scale = value; });
    const { rerender } = render(<PhotoZoomControls scale={scale} onChange={onChange} />);
    expect(screen.getByRole('group', { name: 'Photo zoom controls' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(onChange).toHaveBeenLastCalledWith(1.25);
    scale = 1.25;
    rerender(<PhotoZoomControls scale={scale} onChange={onChange} />);
    expect(screen.getByText('125%')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Zoom out' })).toBeEnabled();
});

it('zooms a detail photo in and out and restores the original scale', () => {
    render(<PhotoZoomOverlay photo={{ url: '/photo.jpg', type: 'PHOTO' }} onClose={vi.fn()} />);
    expect(screen.getByText('100%')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(screen.getByText('125%')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Zoom out' }));
    expect(screen.getByText('100%')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset zoom' }));
    expect(screen.getByRole('img', { name: 'Enlarged post image' })).toHaveStyle({ transform: 'scale(1)' });
});
