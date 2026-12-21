import '@testing-library/jest-dom';
import { configureStore } from '@reduxjs/toolkit';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import UnsavedChangesProvider from '../../../../shared/UnsavedChanges';
import authSlice, { authActions } from '../../../../lib/redux/authSlice';
import postsListSlice, { postsListActions } from '../../../../lib/redux/postsListSlice';
import PostsList from '.';
const http = { get: vi.fn() };
vi.mock('../../../../hooks/usePrivateHttp', () => ({ default: () => http }));
vi.mock('../../PostCard', () => ({ default: ({ postData }: { postData: { caption: string } }) => <article>{postData.caption}</article> }));
afterEach(() => { cleanup(); http.get.mockReset(); });
const response = (ids: string[], pages = 1) => ({ data: { postsList: ids.map(_id => ({ _id, caption: _id })), pagination: { totalPages: pages } } });
function mount() {
    const store = configureStore({ reducer: { authSlice: authSlice.reducer, postsListSlice: postsListSlice.reducer } });
    store.dispatch(authActions.loggedIn({ userInfo: { _id: 'member-id', email: 'qa@example.com' }, accessToken: 'test-only' }));
    const router = createMemoryRouter([{ element: <UnsavedChangesProvider />, children: [{ path: '/', element: <PostsList /> }] }]);
    render(<Provider store={store}><RouterProvider router={router} /></Provider>);
    return store;
}
it('UI-006 falls back to the public feed when recommendation fails', async () => {
    http.get.mockRejectedValueOnce(new Error('ranker unavailable')).mockResolvedValueOnce(response(['latest-post']));
    mount();
    expect(await screen.findByText('latest-post')).toBeVisible();
    expect(http.get.mock.calls.map(([url]) => url)).toEqual(['/post/recommended', '/post/public-feed']);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});
it('does not retry an expired session as a feed failure', async () => {
    http.get.mockRejectedValueOnce({ isAxiosError: true, response: { status: 401 } });
    mount();
    await screen.findByRole('alert');
    expect(http.get).toHaveBeenCalledTimes(1);
});
it('UI-006 falls back when recommendations have no pages', async () => {
    http.get.mockResolvedValueOnce(response([], 0)).mockResolvedValueOnce(response(['latest-post']));
    mount();
    expect(await screen.findByText('latest-post')).toBeVisible();
    expect(http.get).toHaveBeenLastCalledWith('/post/public-feed', expect.objectContaining({ params: { page: 1, limit: 10 } }));
});
it('UI-007 shows an error when both sources fail and recovers on retry', async () => {
    http.get.mockRejectedValueOnce(new Error('recommendation')).mockRejectedValueOnce(new Error('feed'))
        .mockResolvedValueOnce(response(['recovered-post']));
    mount();
    await screen.findByRole('alert');
    expect(screen.queryByText('No posts yet.')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('recovered-post')).toBeVisible();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});
it('SYS-FEED-005 retains the public feed snapshot after fallback', async () => {
    http.get.mockRejectedValueOnce(new Error('recommendation')).mockResolvedValueOnce({ data: { ...response(['first'], 2).data, pagination: { totalPages: 2, feedId: 'public-feed-id' } } })
        .mockResolvedValueOnce(response(['second'], 2));
    mount();
    await userEvent.click(await screen.findByRole('button', { name: 'Load more' }));
    await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(2));
    expect(http.get).toHaveBeenLastCalledWith('/post/public-feed', expect.objectContaining({ params: { page: 2, limit: 10, feedId: 'public-feed-id' } }));
});

it('For you hides own and already liked posts, including updates made while browsing', async () => {
    const other = { _id: 'other', caption: 'Other post', userId: { _id: 'other-id' }, likes: [{ userId: 'another' }] };
    const likes = [{ userId: 'member-id' }];
    http.get.mockResolvedValueOnce({ data: {
        postsList: [
            { _id: 'mine', caption: 'My post', userId: { _id: 'member-id' } },
            { _id: 'liked', caption: 'Liked post', userId: { _id: 'other-id' }, likes },
            other,
        ],
        pagination: { totalPages: 1, feedId: 'ranked' },
    } });
    const store = mount();
    expect(await screen.findByText('Other post')).toBeVisible();
    expect(screen.getAllByRole('article')).toHaveLength(1);
    act(() => {
        store.dispatch(postsListActions.addPost({ _id: 'new', caption: 'New post', userId: { _id: 'member-id' } }));
        store.dispatch(postsListActions.updatePost({ ...other, likes }));
    });
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
    expect(screen.getByText('No posts yet.')).toBeVisible();
});
