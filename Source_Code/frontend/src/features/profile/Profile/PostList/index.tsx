import { useState } from 'react';
import OptionGroup from '../../../../shared/UI/OptionGroup';
import type { Post } from '../../../../models/Post';
import ProfilePostGrid from './ProfilePostGrid';

// 3.6.7: posts, stories and reels are separate tabs; the saved tab is only offered on your own profile.
const options = [{ id: 'posts', label: 'Posts' }, { id: 'stories', label: 'Stories' }, { id: 'reels', label: 'Reels' }, { id: 'saved', label: 'Saved' }] as const;
const empty = { posts: 'No posts yet.', stories: 'No stories right now.', reels: 'No Reels yet.', saved: 'No saved posts yet.' };

export default function ProfilePostList({ posts, stories = [], reels = [], saved, canViewSaved }: { posts: Post[]; stories?: Post[]; reels?: Post[]; saved: Post[]; canViewSaved: boolean }) {
    const [selection, setSelection] = useState<typeof options[number]['id']>('posts');
    const current = selection === 'saved' && !canViewSaved ? 'posts' : selection;
    const visiblePosts = { posts, stories, reels, saved }[current];

    return (
        <section className="profile-collection" aria-label="Profile posts">
            <div className="profile-tabs"><OptionGroup label="Profile collection" options={canViewSaved ? options : options.filter(option => option.id !== 'saved')} value={current} onChange={value => setSelection(value)} /></div>
            {/* The owner manages their own content from the list; saved posts belong to other authors. */}
            <ProfilePostGrid posts={visiblePosts} emptyMessage={empty[current]} manage={canViewSaved && current !== 'saved'} />
        </section>
    );
}
