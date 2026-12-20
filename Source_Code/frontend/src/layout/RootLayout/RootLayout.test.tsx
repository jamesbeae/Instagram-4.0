import '@testing-library/jest-dom';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import RootLayout from '.';
import authSlice, { authActions } from '../../lib/redux/authSlice';

afterEach(cleanup);

// Report 2.1: the administrator works in the admin area only; the user screens are not theirs.
it.each(['/', '/profile/someone', '/message', '/settings'])('sends an administrator from %s to the admin area', path => {
    const store = configureStore({ reducer: { authSlice: authSlice.reducer } });
    store.dispatch(authActions.loggedIn({ userInfo: { _id: 'admin-id', role: { name: 'admin', id: 'admin-role' } }, accessToken: 'token' }));
    render(<Provider store={store}>
        <MemoryRouter initialEntries={[path]}>
            <Routes>
                <Route path="/admin" element={<p>Admin workspace</p>} />
                <Route path="/" element={<RootLayout />}>
                    <Route index element={<p>Feed</p>} />
                    <Route path="*" element={<p>User screen</p>} />
                </Route>
            </Routes>
        </MemoryRouter>
    </Provider>);
    expect(screen.getByText('Admin workspace')).toBeInTheDocument();
    expect(screen.queryByText('Feed')).not.toBeInTheDocument();
    expect(screen.queryByText('User screen')).not.toBeInTheDocument();
});
