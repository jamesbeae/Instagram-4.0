import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { Post } from '../../models/Post';
import { authActions } from './authSlice';
import { postsListActions } from './postsListSlice';

type Feed = 'stories' | 'reels';
type FeedState = { items: Post[]; published: { post: Post; at: number }[] };
type ShortContentState = { viewerId: string | null; stories: FeedState; reels: FeedState };

const emptyState = (viewerId: string | null): ShortContentState => ({
    viewerId,
    stories: { items: [], published: [] },
    reels: { items: [], published: [] },
});

const shortContentSlice = createSlice({
    name: 'shortContent',
    initialState: emptyState(null),
    reducers: {
        received(state, { payload }: PayloadAction<{
            feed: Feed; viewerId: string | null; posts: Post[]; page: number; startedAt: number;
        }>) {
            const { feed, viewerId, posts, page, startedAt } = payload;
            if (state.viewerId !== viewerId) return;
            const list = state[feed];
            const ids = new Set(posts.map(post => post._id));
            if (page === 1) {
                // A request started before publication may not contain the new item yet.
                const pending = list.published.filter(({ post, at }) => at >= startedAt && !ids.has(post._id));
                list.items = [...pending.map(({ post }) => post), ...posts];
                if (feed === 'stories') list.published = pending;
                return;
            }
            const seen = new Set(list.items.map(post => post._id));
            for (const post of posts) {
                if (seen.has(post._id)) continue;
                list.items.push(post);
                seen.add(post._id);
            }
        },
        published(state, { payload }: PayloadAction<{ feed: Feed; post: Post; at: number }>) {
            const { feed, post, at } = payload;
            if (!state.viewerId || post.userId._id !== state.viewerId) return;
            const list = state[feed];
            list.items = [post, ...list.items.filter(item => item._id !== post._id)];
            list.published = [{ post, at }, ...list.published.filter(item => item.post._id !== post._id)];
        },
    },
    extraReducers: builder => builder
        .addCase(authActions.loggedIn, (state, { payload }) => {
            const viewerId = payload.userInfo?._id ?? null;
            if (viewerId !== state.viewerId) return emptyState(viewerId);
        })
        .addCase(authActions.loggedOut, () => emptyState(null))
        .addCase(postsListActions.updatePost, (state, { payload }: PayloadAction<Post>) => {
            for (const list of [state.stories, state.reels]) {
                const index = list.items.findIndex(post => post._id === payload._id);
                if (index !== -1) list.items[index] = payload;
                const published = list.published.find(item => item.post._id === payload._id);
                if (published) published.post = payload;
            }
        })
        .addCase(postsListActions.deletePost, (state, { payload }: PayloadAction<string>) => {
            for (const list of [state.stories, state.reels]) {
                list.items = list.items.filter(post => post._id !== payload);
                list.published = list.published.filter(({ post }) => post._id !== payload);
            }
        }),
});

export const shortContentActions = shortContentSlice.actions;
export default shortContentSlice;
