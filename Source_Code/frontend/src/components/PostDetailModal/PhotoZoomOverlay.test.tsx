import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { PhotoZoomOverlay } from './index';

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
