import '@testing-library/jest-dom';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { vi, describe, it, expect, afterEach } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Home from './index';

vi.mock('./PostsList', () => ({ default: () => <p>Posts feed</p> }));
vi.mock('./StoryList', () => ({ default: () => <p>Story strip</p> }));
vi.mock('./RightSide', () => ({ default: () => null }));
afterEach(cleanup);

const mount = () => render(<MemoryRouter initialEntries={['/']}><Routes>
    <Route path="/" element={<Home />} /><Route path="/reels" element={<p>Reels page</p>} />
</Routes></MemoryRouter>);

// 3.6.5: the feed has tabs for posts, stories and reels.
describe('Home content tabs', () => {
    it('shows posts by default and switches to stories', () => {
        mount();
        expect(screen.getByRole('button', { name: 'Bài viết' })).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getByText('Posts feed')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Story' }));
        expect(screen.queryByText('Posts feed')).not.toBeInTheDocument();
        expect(screen.getByText('Story strip')).toBeInTheDocument();
    });

    it('opens the reels viewer from the Reels tab', () => {
        mount();
        fireEvent.click(screen.getByRole('button', { name: 'Reels' }));
        expect(screen.getByText('Reels page')).toBeInTheDocument();
    });
});
