import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import PostPage from './PostPage';
import type { Post } from '../models/Post';

const { httpClient } = vi.hoisted(() => ({ httpClient: { get: vi.fn() } }));
vi.mock('../hooks/usePrivateHttp', () => ({ default: () => httpClient }));
vi.mock('../components/PostDetailModal/PostDescription', () => ({ default: () => null }));

const post = {
    _id: 'post-1',
    userId: { _id: 'author-1', username: 'author', fullName: 'Author', avatar: null },
    photoVideo: [{ _id: 'photo-1', url: '/photo.jpg', type: 'PHOTO' as const }],
} as unknown as Post;

beforeEach(() => {
    httpClient.get.mockReset().mockResolvedValue({ data: { post } });
});

it('opens a post photo in the zoom viewer and zooms with the wheel', async () => {
    const store = configureStore({ reducer: { authSlice: () => ({ userInfo: null }) } });
    render(<Provider store={store}><MemoryRouter initialEntries={['/post/post-1']}>
        <Routes><Route path="/post/:postId" element={<PostPage />} /></Routes>
    </MemoryRouter></Provider>);

    const feedImage = await screen.findByRole('img', { name: 'Photo 1' });
    fireEvent.click(feedImage);
    const zoomImage = await screen.findByRole('img', { name: 'Enlarged post image' });
    fireEvent.wheel(zoomImage, { deltaY: -100 });

    expect(zoomImage).toHaveStyle({ transform: 'translate(0px, 0px) scale(1.15)' });
});
