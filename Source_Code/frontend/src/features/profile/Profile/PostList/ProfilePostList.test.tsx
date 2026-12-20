import '@testing-library/jest-dom';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { vi, describe, it, expect, afterEach } from 'vitest';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter } from 'react-router-dom';
import authSlice from '../../../../lib/redux/authSlice';
import postDetailModalSlice from '../../../../lib/redux/postDetailModalSlice';
import ProfilePostList from './index';

vi.mock('../../../content/PostManagement', () => ({ default: ({ post }: { post: { _id: string } }) => <button type="button">Manage {post._id}</button> }));
afterEach(cleanup);

const author = { _id: 'me', username: 'me', email: 'me@example.com', fullName: 'Me', bio: null, avatar: null };
const item = (id: string, caption: string, visibility: 'public' | 'group' = 'public') =>
    ({ _id: id, caption, visibility, userId: author, photoVideo: [], likes: [], comments: [] });
const mount = (canViewSaved: boolean) => render(<Provider store={configureStore({ reducer: { authSlice: authSlice.reducer, postDetailModalSlice: postDetailModalSlice.reducer } as never })}>
    <MemoryRouter><ProfilePostList posts={[item('p', 'A post', 'group')]} stories={[item('s', 'A story')]} reels={[]} saved={[item('x', 'Saved one')]} canViewSaved={canViewSaved} /></MemoryRouter>
</Provider>);

// 3.6.7: posts, stories and reels tabs; the owner sees each item's audience and its edit/delete actions.
describe('ProfilePostList', () => {
    it('lets the owner switch to stories and manage each item', () => {
        mount(true);
        expect(screen.getByText('Group')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Manage p' })).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Stories' }));
        expect(screen.getByRole('button', { name: /A story/ })).toBeInTheDocument();
        expect(screen.getByText('Public')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Saved' }));
        expect(screen.queryByRole('button', { name: /^Manage/ })).not.toBeInTheDocument();
    });

    it('shows other accounts no management and no saved tab', () => {
        mount(false);
        expect(screen.queryByRole('button', { name: /^Manage/ })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Saved' })).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Stories' })).toBeInTheDocument();
    });
});
