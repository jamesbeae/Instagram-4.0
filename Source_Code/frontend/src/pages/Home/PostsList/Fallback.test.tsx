import '@testing-library/jest-dom';
import { configureStore } from '@reduxjs/toolkit';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import UnsavedChangesProvider from '../../../components/UnsavedChanges';
import authSlice, { authActions } from '../../../lib/redux/authSlice';
import postsListSlice from '../../../lib/redux/postsListSlice';
import PostsList from '.';
const http = { get: vi.fn() };
vi.mock('../../../hooks/usePrivateHttp', () => ({ default: () => http }));
vi.mock('../../../components/PostCard', () => ({ default: ({ postData }: { postData: { caption: string } }) => <article>{postData.caption}</article> }));
afterEach(() => { cleanup(); http.get.mockReset(); });
const response = (ids: string[], pages = 1) => ({ data: { postsList: ids.map(_id => ({ _id, caption: _id })), pagination: { totalPages: pages } } });
function mount() {
    const store = configureStore({ reducer: { authSlice: authSlice.reducer, postsListSlice: postsListSlice.reducer } });
    store.dispatch(authActions.loggedIn({ userInfo: { _id: 'member-id', email: 'qa@example.com' }, accessToken: 'test-only' }));
    const router = createMemoryRouter([{ element: <UnsavedChangesProvider />, children: [{ path: '/', element: <PostsList /> }] }]);
    render(<Provider store={store}><RouterProvider router={router} /></Provider>);
}
it('UI-006 falls back to Latest when recommendation fails', async () => {
    http.get.mockRejectedValueOnce(new Error('ranker unavailable')).mockResolvedValueOnce(response(['latest-post']));
    mount();
    expect(await screen.findByText('latest-post')).toBeVisible();
    expect(http.get.mock.calls.map(([url]) => url)).toEqual(['/post/recommended', '/post/feed']);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});
it('UI-006 falls back when recommendations have no pages', async () => {
    http.get.mockResolvedValueOnce(response([], 0)).mockResolvedValueOnce(response(['latest-post']));
    mount();
    expect(await screen.findByText('latest-post')).toBeVisible();
    expect(http.get).toHaveBeenLastCalledWith('/post/feed', expect.objectContaining({ params: { page: 1, limit: 10 } }));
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
it('SYS-FEED-005 retains Latest pagination after fallback', async () => {
    http.get.mockRejectedValueOnce(new Error('recommendation')).mockResolvedValueOnce(response(['first'], 2))
        .mockResolvedValueOnce(response(['second'], 2));
    mount();
    await userEvent.click(await screen.findByRole('button', { name: 'Load more' }));
    await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(2));
    expect(http.get).toHaveBeenLastCalledWith('/post/feed', expect.objectContaining({ params: { page: 2, limit: 10 } }));
});
