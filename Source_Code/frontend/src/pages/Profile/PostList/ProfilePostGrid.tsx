import PostManagement from '../../../components/PostManagement';
import { audienceLabel } from '../../../components/PostCard/PostHeader';
import type { Post } from '../../../models/Post';
import ProfilePost from './ProfilePost';

// 3.6.7: on your own profile each item shows who may see it, with its edit and delete actions.
export default function ProfilePostGrid({ posts, emptyMessage, manage = false }: { posts: Post[]; emptyMessage: string; manage?: boolean }) {
    return (
        <div className="profile-post-grid">
            {posts.length ? posts.map(post => manage ? (
                <div key={post._id} className="profile-post-item">
                    <ProfilePost post={post} />
                    <div className="profile-post-manage">
                        <span className="profile-post-audience">{audienceLabel(post.visibility ?? 'public', post.groupName).label}</span>
                        <PostManagement post={post} />
                    </div>
                </div>
            ) : <ProfilePost key={post._id} post={post} />) : (
                <p className="profile-empty">{emptyMessage}</p>
            )}
        </div>
    );
}
