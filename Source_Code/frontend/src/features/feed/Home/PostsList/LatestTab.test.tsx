import '@testing-library/jest-dom';
import { configureStore } from '@reduxjs/toolkit';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import UnsavedChangesProvider from '../../../../shared/UnsavedChanges';
import authSlice, { authActions } from '../../../../lib/redux/authSlice';
import postsListSlice from '../../../../lib/redux/postsListSlice';
import PostsList from '.';
const http = { get: vi.fn() };
vi.mock('../../../../hooks/usePrivateHttp', () => ({ default: () => http }));
vi.mock('../../PostCard', () => ({ default: ({ postData }: { postData: { caption: string } }) => <article>{postData.caption}</article> }));
afterEach(() => { cleanup(); http.get.mockReset(); });
const latest = { data: {
    postsList: [
        { _id: 'mine', caption: 'My post', userId: { _id: 'member-id' } },
        { _id: 'liked', caption: 'Liked post', userId: { _id: 'other-id' }, likes: [{ userId: 'member-id' }] },
    ],
    pagination: { totalPages: 2 },
} };
function mount(member: boolean) {
    const store = configureStore({ reducer: { authSlice: authSlice.reducer, postsListSlice: postsListSlice.reducer } });
    if (member) store.dispatch(authActions.loggedIn({ userInfo: { _id: 'member-id', email: 'qa@example.com' }, accessToken: 'test-only' }));
    const router = createMemoryRouter([{ element: <UnsavedChangesProvider />, children: [{ path: '/', element: <PostsList /> }] }]);
    render(<Provider store={store}><RouterProvider router={router} /></Provider>);
}

it('Latest lists the newest posts, the viewer\u2019s own included, and pages through /post/feed', async () => {
    http.get.mockResolvedValueOnce({ data: { postsList: [], pagination: { totalPages: 1, feedId: 'ranked' } } })
        .mockResolvedValueOnce(latest)
        .mockResolvedValueOnce({ data: { postsList: [{ _id: 'older', caption: 'Older post' }], pagination: { totalPages: 2 } } });
    mount(true);
    await waitFor(() => expect(http.get).toHaveBeenCalledWith('/post/recommended', expect.anything()));
    await userEvent.click(await screen.findByText('Latest'));
    expect(await screen.findByText('My post')).toBeVisible();
    expect(screen.getByText('Liked post')).toBeVisible();
    expect(http.get).toHaveBeenLastCalledWith('/post/feed', expect.objectContaining({ params: { page: 1, limit: 10 } }));
    await userEvent.click(screen.getByRole('button', { name: 'Load more' }));
    expect(await screen.findByText('Older post')).toBeVisible();
    expect(http.get).toHaveBeenLastCalledWith('/post/feed', expect.objectContaining({ params: { page: 2, limit: 10 } }));
});

it('a guest can open Latest without the login prompt', async () => {
    http.get.mockResolvedValue(latest);
    mount(false);
    await waitFor(() => expect(http.get).toHaveBeenCalledTimes(1));
    await userEvent.click(screen.getByText('Latest'));
    await waitFor(() => expect(http.get).toHaveBeenCalledTimes(2));
    expect(http.get).toHaveBeenLastCalledWith('/post/feed', expect.objectContaining({ params: { page: 1, limit: 10 } }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});
