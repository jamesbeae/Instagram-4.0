import '@testing-library/jest-dom';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { vi, it, expect, beforeEach, afterEach } from 'vitest';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter } from 'react-router-dom';
import PostDescription from '../content/PostDetailModal/PostDescription';
import FeedComment from './CommentComposer';
import postsListSlice from '../../lib/redux/postsListSlice';
import { Post } from '../../models/Post';

const http = { post: vi.fn(), get: vi.fn(), patch: vi.fn(), delete: vi.fn() };
vi.mock('../../hooks/usePrivateHttp', () => ({ default: () => http }));
vi.mock('@emoji-mart/react', () => ({ default: () => <div>Emoji picker</div> }));
vi.mock('../content/PostDetailModal/PostDescription/PostActions/PostReact', () => ({ default: () => null }));
vi.mock('../content/PostManagement', () => ({ default: () => null }));
const author = { _id: 'owner', username: 'owner', fullName: 'Owner', email: 'owner@example.com', avatar: null, bio: null };
const post: Post = { _id: 'post', caption: 'Example caption', userId: author, photoVideo: [], likes: [], comments: [] };
const comment = { _id: 'comment', content: 'New comment', userId: author, postId: post, createdAt: new Date() };
const mount = (feed = false, currentUser = author, postData = post) => {
    const store = configureStore({ reducer: { authSlice: () => ({ userInfo: currentUser }), postsListSlice: postsListSlice.reducer }, preloadedState: { postsListSlice: [postData] } });
    render(<Provider store={store}><MemoryRouter>{feed ? <FeedComment postId={postData._id} /> : <PostDescription postData={postData} />}</MemoryRouter></Provider>);
    return store;
};
beforeEach(() => {
    vi.resetAllMocks();
    http.get.mockImplementation(url => Promise.resolve({ data: url.startsWith('/comment/') ? { comments: [] } : { post: { ...post, comments: [comment] } } }));
    http.post.mockResolvedValue({ data: { comment } });
    http.patch.mockResolvedValue({ data: { comment: { ...comment, content: 'Edited comment' } } });
});

it('offers edit and delete in the comment options for the author, then saves edits', async () => {
    mount(false, author, { ...post, comments: [comment] });
    fireEvent.click(screen.getByRole('button', { name: 'Comment options' }));
    expect(screen.getByRole('menuitem', { name: 'Edit comment' })).toBeVisible();
    expect(screen.getByRole('menuitem', { name: 'Delete comment' })).toBeVisible();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit comment' }));
    const editor = screen.getByLabelText('Edit comment');
    fireEvent.change(editor, { target: { value: 'Edited comment' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(http.patch).toHaveBeenCalledWith('/comment/comment', { content: 'Edited comment' }));
    expect(await screen.findByText('Edited comment')).toBeVisible();
});

it('lets a post owner delete another user comment but does not offer edit', async () => {
    const commenter = { ...author, _id: 'commenter', username: 'commenter' };
    const otherComment = { ...comment, userId: commenter };
    mount(false, author, { ...post, comments: [otherComment] });
    fireEvent.click(screen.getByRole('button', { name: 'Comment options' }));
    expect(screen.queryByRole('menuitem', { name: 'Edit comment' })).not.toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Delete comment' })).toBeVisible();
});
afterEach(cleanup);

it('sends a detail comment with Enter, shows it and updates the feed count', async () => {
    const store = mount();
    const input = screen.getByPlaceholderText('Add a comment');
    fireEvent.change(input, { target: { value: 'New comment' } });
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });
    await waitFor(() => expect(http.post).toHaveBeenCalledWith('/comment/create-comment', { postId: 'post', content: 'New comment', requestId: expect.stringMatching(/^[0-9a-f-]{36}$/) }));
    expect(await screen.findByText('New comment')).toBeInTheDocument();
    expect(input).toHaveValue('');
    await waitFor(() => expect(store.getState().postsListSlice[0].comments).toHaveLength(1));
});

it('preserves the draft and shows an error when the server rejects a comment', async () => {
    http.post.mockRejectedValue({ response: { status: 404 } });
    mount();
    const input = screen.getByPlaceholderText('Add a comment');
    fireEvent.change(input, { target: { value: 'Keep this draft' } });
    fireEvent.click(screen.getByText('Post', { exact: true }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/comment|available|permission/i);
    expect(input).toHaveValue('Keep this draft');
    expect(screen.queryByText('New comment')).not.toBeInTheDocument();
    // Retrying the same draft reuses its request_id so the server cannot store it twice.
    fireEvent.click(screen.getByText('Post', { exact: true }));
    await waitFor(() => expect(http.post).toHaveBeenCalledTimes(2));
    const [first, second] = http.post.mock.calls.map(([, body]) => (body as { requestId: string }).requestId);
    expect(second).toBe(first);
    fireEvent.change(input, { target: { value: 'Edited draft' } });
    fireEvent.click(screen.getByText('Post', { exact: true }));
    await waitFor(() => expect(http.post).toHaveBeenCalledTimes(3));
    expect((http.post.mock.calls[2][1] as { requestId: string }).requestId).not.toBe(first);
});

it('does not submit Shift+Enter or an IME composition key', async () => {
    mount();
    const input = screen.getByPlaceholderText('Add a comment');
    fireEvent.change(input, { target: { value: 'Draft' } });
    fireEvent.keyDown(input, { key: 'Enter', shiftKey: true });
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
    await waitFor(() => expect(screen.queryByText('Loading comments…')).not.toBeInTheDocument());
    expect(http.post).not.toHaveBeenCalled();
});

it('prevents duplicate sends while a comment request is in flight', async () => {
    let finish: (value: unknown) => void = () => {};
    http.post.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    mount();
    const input = screen.getByPlaceholderText('Add a comment');
    fireEvent.change(input, { target: { value: 'New comment' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(http.post).toHaveBeenCalledTimes(1));
    finish({ data: { comment } });
    expect(await screen.findByText('New comment')).toBeInTheDocument();
});

it('keeps the saved comment when refreshing the post fails, including feed input', async () => {
    http.get.mockRejectedValue(new Error('refresh offline'));
    const store = mount(true);
    const input = screen.getByPlaceholderText('Add a comment');
    fireEvent.change(input, { target: { value: 'New comment' } });
    fireEvent.click(screen.getByRole('button', { name: 'Post' }));
    await waitFor(() => expect(input).toHaveValue(''));
    await waitFor(() => expect(store.getState().postsListSlice[0].comments).toHaveLength(1));
    expect(http.post).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it('does not let a delayed initial comment list erase a newly saved comment', async () => {
    let resolveList: (value: unknown) => void = () => {};
    http.get.mockImplementation(url => url.startsWith('/comment/') ? new Promise(resolve => { resolveList = resolve; }) : Promise.resolve({ data: { post: { ...post, comments: [comment] } } }));
    mount();
    const input = screen.getByPlaceholderText('Add a comment');
    fireEvent.change(input, { target: { value: 'New comment' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(await screen.findByText('New comment')).toBeInTheDocument();
    resolveList({ data: { comments: [] } });
    await waitFor(() => expect(screen.queryByText('Loading comments…')).not.toBeInTheDocument());
    expect(screen.getByText('New comment')).toBeInTheDocument();
});

it('reveals the newly created reply even when a thread already has more than five replies', async () => {
    const root = { ...comment, _id: 'root', content: 'Root comment', createdAt: new Date('2026-12-01T00:00:00Z') };
    const replies = Array.from({ length: 7 }, (_, index) => ({ ...comment, _id: 'reply-' + index,
        parentCommentId: 'root', content: 'Old reply ' + index, createdAt: new Date('2026-12-02T00:00:00Z') }));
    const added = { ...comment, _id: 'reply-new', parentCommentId: 'root', content: 'My latest reply', createdAt: new Date('2026-12-03T00:00:00Z') };
    const comments = [root, ...replies];
    http.get.mockImplementation(url => Promise.resolve({ data: url.startsWith('/comment/') ? { comments } : { post: { ...post, comments: [...comments, added] } } }));
    http.post.mockResolvedValue({ data: { comment: added } });
    mount(false, author, { ...post, comments });
    await screen.findByRole('button', { name: 'View replies (7)' });
    fireEvent.click(screen.getByRole('button', { name: 'View replies (7)' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Reply' })[0]);
    const input = screen.getAllByPlaceholderText('Add a comment')[0];
    fireEvent.change(input, { target: { value: 'My latest reply' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(await screen.findByText('My latest reply', { selector: 'span' })).toBeVisible();
    expect(http.post).toHaveBeenCalledWith('/comment/create-comment', { postId: 'post', content: 'My latest reply', parentCommentId: 'root', requestId: expect.stringMatching(/^[0-9a-f-]{36}$/) });
});
