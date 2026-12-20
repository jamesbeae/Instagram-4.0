import '@testing-library/jest-dom';
import { render, screen, cleanup } from '@testing-library/react';
import { vi, describe, it, expect, afterEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import Home from './index';

vi.mock('./PostsList', () => ({ default: () => <p>Posts feed</p> }));
vi.mock('../../story-reels/StoryList', () => ({ default: () => <p>Story strip</p> }));
vi.mock('../../search/SuggestedAccounts', () => ({ default: () => null }));
afterEach(cleanup);

// 3.6.5: the home page shows the story strip above the posts, with no content-type tabs.
describe('Home', () => {
    it('shows the story strip and posts without Posts / Reels tabs', () => {
        render(<MemoryRouter><Home /></MemoryRouter>);
        expect(screen.getByRole('heading', { name: 'Your feed' })).toBeInTheDocument();
        expect(screen.getByText('Story strip')).toBeInTheDocument();
        expect(screen.getByText('Posts feed')).toBeInTheDocument();
        expect(screen.queryByRole('group', { name: 'Content type' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Reels' })).not.toBeInTheDocument();
    });
});
