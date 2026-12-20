import { configureStore } from '@reduxjs/toolkit';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import UnsavedChangesProvider from '../../../../shared/UnsavedChanges';
import authSlice, { authActions } from '../../../../lib/redux/authSlice';
import postsListSlice from '../../../../lib/redux/postsListSlice';
import loginService from '../../../../services/loginService';
import PostsList from '.';

const http = { get: vi.fn() };
vi.mock('../../../../hooks/usePrivateHttp', () => ({ default: () => http }));

afterEach(() => {
    cleanup();
    http.get.mockReset();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

it('opens a styled login prompt for a guest and continues to For you after login', async () => {
    const NativeRequest = Request;
    // Node's Request rejects the AbortSignal supplied by jsdom's router.
    vi.stubGlobal('Request', class extends NativeRequest {
        constructor(input: RequestInfo | URL, init?: RequestInit) {
            super(input, { ...init, signal: undefined });
        }
    });
    if (!HTMLDialogElement.prototype.showModal) {
        Object.defineProperties(HTMLDialogElement.prototype, {
            showModal: { configurable: true, value(this: HTMLDialogElement) { this.setAttribute('open', ''); } },
            close: { configurable: true, value(this: HTMLDialogElement) { this.removeAttribute('open'); } },
        });
    }
    http.get.mockResolvedValue({ data: { postsList: [], pagination: { totalPages: 1 } } });
    const login = vi.spyOn(loginService, 'login').mockResolvedValue({
        success: true,
        data: { userInfo: { _id: 'member-id', email: 'member@example.com' }, accessToken: 'token' },
    });
    const store = configureStore({ reducer: { authSlice: authSlice.reducer, postsListSlice: postsListSlice.reducer } });
    const router = createMemoryRouter([{ element: <UnsavedChangesProvider />, children: [{ path: '/', element: <PostsList /> }] }]);
    render(<Provider store={store}><RouterProvider router={router} /></Provider>);
    const user = userEvent.setup();
    await user.click(screen.getByText('For you'));
    const dialog = screen.getByRole('dialog', { name: 'Log in to continue' });
    expect(dialog).toHaveAccessibleDescription('Log in to see personalized posts in your For you feed.');
    expect(within(dialog).getByRole('button', { name: 'Log in' })).toHaveClass('ui-button-primary');
    expect(http.get).not.toHaveBeenCalledWith('/post/recommended', expect.anything());

    await user.type(within(dialog).getByLabelText('Email'), 'member@example.com');
    fireEvent(dialog, new Event('cancel', { cancelable: true }));
    const discard = screen.getByRole('alertdialog', { name: 'Discard changes?' });
    await user.click(within(discard).getByRole('button', { name: 'Keep editing' }));
    expect(within(dialog).getByLabelText('Email')).toHaveValue('member@example.com');

    await user.type(within(dialog).getByLabelText('Password'), 'secret{Enter}');
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(login).toHaveBeenCalledWith({ email: 'member@example.com', password: 'secret' });
    await waitFor(() => expect(http.get).toHaveBeenCalledWith('/post/recommended', expect.objectContaining({ params: { page: 1, limit: 10 } })));
});

it('loads the next ten For you ranks from the same feed and keeps an empty page in that feed', async () => {
    http.get
        .mockResolvedValueOnce({ data: { postsList: [], pagination: { totalPages: 2, feedId: 'stable-feed' } } })
        .mockResolvedValueOnce({ data: { postsList: [], pagination: { totalPages: 2, feedId: 'stable-feed' } } });
    const store = configureStore({ reducer: { authSlice: authSlice.reducer, postsListSlice: postsListSlice.reducer } });
    store.dispatch(authActions.loggedIn({ userInfo: { _id: 'member-id', email: 'member@example.com' }, accessToken: 'token' }));
    const router = createMemoryRouter([{ element: <UnsavedChangesProvider />, children: [{ path: '/', element: <PostsList /> }] }]);
    render(<Provider store={store}><RouterProvider router={router} /></Provider>);

    await userEvent.click(await screen.findByRole('button', { name: 'Load more' }));
    await waitFor(() => expect(http.get).toHaveBeenLastCalledWith('/post/recommended', expect.objectContaining({
        params: { page: 2, limit: 10, feedId: 'stable-feed' },
    })));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument());
    expect(http.get).toHaveBeenCalledTimes(2);
});

it('retries a failed page without advancing past its ten ranks', async () => {
    http.get
        .mockResolvedValueOnce({ data: { postsList: [], pagination: { totalPages: 3, feedId: 'stable-feed' } } })
        .mockRejectedValueOnce(new Error('temporary failure'))
        .mockResolvedValueOnce({ data: { postsList: [], pagination: { totalPages: 3, feedId: 'stable-feed' } } });
    const store = configureStore({ reducer: { authSlice: authSlice.reducer, postsListSlice: postsListSlice.reducer } });
    store.dispatch(authActions.loggedIn({ userInfo: { _id: 'member-id', email: 'member@example.com' }, accessToken: 'token' }));
    const router = createMemoryRouter([{ element: <UnsavedChangesProvider />, children: [{ path: '/', element: <PostsList /> }] }]);
    render(<Provider store={store}><RouterProvider router={router} /></Provider>);
    await userEvent.click(await screen.findByRole('button', { name: 'Load more' }));
    await screen.findByRole('alert');
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByRole('button', { name: 'Load more' });
    expect(http.get.mock.calls.slice(1).map(([, config]) => config.params)).toEqual([
        { page: 2, limit: 10, feedId: 'stable-feed' },
        { page: 2, limit: 10, feedId: 'stable-feed' },
    ]);
});

it('opens a styled login prompt for a guest and continues to Follow after login', async () => {
    const NativeRequest = Request;
    // Node's Request rejects the AbortSignal supplied by jsdom's router.
    vi.stubGlobal('Request', class extends NativeRequest {
        constructor(input: RequestInfo | URL, init?: RequestInit) {
            super(input, { ...init, signal: undefined });
        }
    });
    if (!HTMLDialogElement.prototype.showModal) {
        Object.defineProperties(HTMLDialogElement.prototype, {
            showModal: { configurable: true, value(this: HTMLDialogElement) { this.setAttribute('open', ''); } },
            close: { configurable: true, value(this: HTMLDialogElement) { this.removeAttribute('open'); } },
        });
    }
    http.get.mockResolvedValue({ data: { postsList: [], pagination: { totalPages: 1 } } });
    const login = vi.spyOn(loginService, 'login').mockResolvedValue({
        success: true,
        data: { userInfo: { _id: 'member-id', email: 'member@example.com' }, accessToken: 'token' },
    });
    const store = configureStore({ reducer: { authSlice: authSlice.reducer, postsListSlice: postsListSlice.reducer } });
    const router = createMemoryRouter([{ element: <UnsavedChangesProvider />, children: [{ path: '/', element: <PostsList /> }] }]);
    render(<Provider store={store}><RouterProvider router={router} /></Provider>);
    const user = userEvent.setup();
    await user.click(screen.getByText('Follow'));
    const dialog = screen.getByRole('dialog', { name: 'Log in to continue' });
    expect(dialog).toHaveAccessibleDescription('Log in to see posts from accounts you follow.');
    expect(within(dialog).getByRole('button', { name: 'Log in' })).toHaveClass('ui-button-primary');
    expect(http.get).not.toHaveBeenCalledWith('/post/following', expect.anything());

    await user.type(within(dialog).getByLabelText('Email'), 'member@example.com');
    fireEvent(dialog, new Event('cancel', { cancelable: true }));
    const discard = screen.getByRole('alertdialog', { name: 'Discard changes?' });
    await user.click(within(discard).getByRole('button', { name: 'Keep editing' }));
    expect(within(dialog).getByLabelText('Email')).toHaveValue('member@example.com');

    await user.type(within(dialog).getByLabelText('Password'), 'secret{Enter}');
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(login).toHaveBeenCalledWith({ email: 'member@example.com', password: 'secret' });
    await waitFor(() => expect(http.get).toHaveBeenCalledWith('/post/following', expect.objectContaining({ params: { page: 1, limit: 10 } })));
});

