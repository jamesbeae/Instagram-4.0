import { act, render, screen } from '@testing-library/react';
import { it, expect, vi } from 'vitest';
import Profile from './index';

const mock = vi.hoisted(() => ({
    story: { _id: 'story-1', caption: 'Old caption' },
    http: {},
    state: {
        authSlice: { userInfo: { _id: 'owner' } },
        shortContentSlice: { reels: { published: [] } },
    },
}));
vi.mock('react-router-dom', () => ({ useParams: () => ({ _id: 'owner' }) }));
vi.mock('../../../hooks/useStore', () => ({
    useAppSelector: (select: (state: typeof mock.state) => unknown) => select(mock.state),
}));
vi.mock('../../../hooks/usePrivateHttp', () => ({ default: () => mock.http }));
vi.mock('../../../hooks/useEventSource', () => ({ default: () => {} }));
vi.mock('../../../services/userService', () => ({
    getUserProfile: async () => ({ data: { profile: { _id: 'owner', posts: [], stories: [mock.story] } } }),
}));
vi.mock('./TopInformation', () => ({ default: () => null }));
vi.mock('../../relationships/RelationshipManager', () => ({ default: () => null }));
vi.mock('./PostList', () => ({
    default: ({ stories }: { stories: { _id: string; caption: string }[] }) =>
        <div data-testid="stories">{stories.map(story => story.caption).join(', ')}</div>,
}));

it('reflects a successful story edit and delete without reloading the profile', async () => {
    render(<Profile />);
    const stories = await screen.findByTestId('stories');
    expect(stories.textContent).toBe('Old caption');
    act(() => { window.dispatchEvent(new CustomEvent('post-updated', { detail: { ...mock.story, caption: 'New caption' } })); });
    expect(stories.textContent).toBe('New caption');
    act(() => { window.dispatchEvent(new CustomEvent('post-deleted', { detail: mock.story._id })); });
    expect(stories.textContent).toBe('');
});
