import '@testing-library/jest-dom';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { vi, describe, it, expect, afterEach } from 'vitest';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter } from 'react-router-dom';
import authSlice from '../../lib/redux/authSlice';
import RelationshipManager from './RelationshipManager';

const http = { get: vi.fn().mockResolvedValue({ data: { groups: [], users: [] } }), post: vi.fn(), put: vi.fn(), delete: vi.fn() };
vi.mock('../../hooks/usePrivateHttp', () => ({ default: () => http }));
afterEach(cleanup);

const owner = { _id: 'me', username: 'me', email: 'me@example.com', fullName: 'Me', bio: null, avatar: null };
const mount = (onClose = vi.fn()) => {
    const store = configureStore({ reducer: { authSlice: authSlice.reducer }, preloadedState: { authSlice: { userInfo: owner, accessToken: 'token' } as never } });
    const view = render(<Provider store={store}><MemoryRouter><div style={{ transform: 'scale(1)' }} data-testid="profile-column">
        <RelationshipManager profile={{ ...owner, followers: [], followings: [] } as never} onClose={onClose} onUnfollow={() => {}} />
    </div></MemoryRouter></Provider>);
    return { onClose, ...view };
};

// 3.6.10: the group manager is a modal over the whole window and closes with Esc.
describe('RelationshipManager', () => {
    it('renders the dialog outside the profile column', async () => {
        mount();
        const dialog = await screen.findByRole('dialog');
        expect(screen.getByTestId('profile-column')).not.toContainElement(dialog);
        expect(dialog.parentElement?.parentElement).toBe(document.body);
    });

    it('closes with Esc', async () => {
        const { onClose } = mount();
        await screen.findByRole('dialog');
        fireEvent.keyDown(document, { key: 'Escape' });
        await waitFor(() => expect(onClose).toHaveBeenCalled());
    });
});
