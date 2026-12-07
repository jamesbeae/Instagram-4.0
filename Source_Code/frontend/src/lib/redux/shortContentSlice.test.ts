import { configureStore } from '@reduxjs/toolkit';
import { expect, it } from 'vitest';
import shortContentSlice, { shortContentActions } from './shortContentSlice';
import { authActions } from './authSlice';
import { postsListActions } from './postsListSlice';
import type { Post } from '../../models/Post';
const post = (id: string, owner = 'owner') => ({ _id: id, userId: { _id: owner }, kind: 'REEL' } as Post);
const mount = () => {
    const store = configureStore({ reducer: shortContentSlice.reducer });
    store.dispatch(authActions.loggedIn({ userInfo: { _id: 'owner' }, accessToken: 'test' }));
    return store;
};
it('retains a publication during a delayed page-one response and deduplicates pagination', () => {
    const store = mount();
    store.dispatch(shortContentActions.published({ feed: 'reels', post: post('new'), at: 20 }));
    store.dispatch(shortContentActions.received({ feed: 'reels', viewerId: 'owner', posts: [post('old')], page: 1, startedAt: 10 }));
    store.dispatch(shortContentActions.received({ feed: 'reels', viewerId: 'owner', posts: [post('new'), post('old'), post('next')], page: 2, startedAt: 30 }));
    expect(store.getState().reels.items.map(item => item._id)).toEqual(['new', 'old', 'next']);
    store.dispatch(postsListActions.deletePost('new'));
    expect(store.getState().reels.published).toEqual([]);
    expect(store.getState().reels.items.map(item => item._id)).toEqual(['old', 'next']);
});
it('clears private short-content state on account changes and rejects a late prior-account response', () => {
    const store = mount();
    store.dispatch(shortContentActions.published({ feed: 'stories', post: post('story'), at: 20 }));
    store.dispatch(authActions.loggedOut());
    store.dispatch(authActions.loggedIn({ userInfo: { _id: 'other' }, accessToken: 'test2' }));
    store.dispatch(shortContentActions.received({ feed: 'stories', viewerId: 'owner', posts: [post('story')], page: 1, startedAt: 10 }));
    expect(store.getState().stories.items).toEqual([]);
    store.dispatch(shortContentActions.published({ feed: 'reels', post: post('foreign', 'owner'), at: 30 }));
    expect(store.getState().reels.items).toEqual([]);
});
