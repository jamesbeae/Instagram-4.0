import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Avatar from '../../../../shared/UI/Avatar/Avatar';
import Button from '../../../../shared/UI/Button/Button';
import Card from '../../../../shared/UI/Card';
import usePrivateHttp from '../../../../hooks/usePrivateHttp';
import { useAppSelector } from '../../../../hooks/useStore';
import type { Profile } from '../../../../models/Profile';
import type { User } from '../../../../models/User';
import { createFollow, deleteFollow } from '../../../../services/userService';
import EditProfileModal from '../EditProfileModal';
import LoginPromptModal from '../../../auth/LoginPromptModal';
import ReportPostDialog from '../../../moderation/ReportPostDialog';
import RelationshipListModal from '../../../relationships/RelationshipListModal';

export default function TopInformation({ profile, onProfileUpdated, onManageRelationships }: {
    profile: Profile;
    onManageRelationships: () => void;
    onProfileUpdated: (user: User) => void;
}) {
    const navigate = useNavigate();
    const http = usePrivateHttp();
    const currentUserId = useAppSelector(state => state.authSlice.userInfo?._id);
    const currentRole = useAppSelector(state => state.authSlice.userInfo?.role?.name);
    const isOwnProfile = profile._id === currentUserId;
    const name = profile.fullName || profile.username || 'Profile';
    const [editing, setEditing] = useState(false);
    const [followers, setFollowers] = useState(0);
    const [following, setFollowing] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [loginPrompt, setLoginPrompt] = useState(false);
    const [reportOpen, setReportOpen] = useState(false);
    const [reportNotice, setReportNotice] = useState('');
    const [relationshipList, setRelationshipList] = useState<'followers' | 'following' | null>(null);

    useEffect(() => {
        setFollowers(profile.followers?.length ?? 0);
        setFollowing(Boolean(profile.followers?.some(follower => follower._id === currentUserId)));
    }, [profile.followers, currentUserId]);

    async function toggleFollow() {
        if (!currentUserId) { setLoginPrompt(true); return; }
        if (busy) return;
        setBusy(true);
        setError('');
        try {
            const action = following ? deleteFollow : createFollow;
            const response = await action(http, profile._id);
            if (!response || response.status >= 400) throw Error('Follow action failed');
            setFollowing(!following);
            setFollowers(count => following ? Math.max(0, count - 1) : count + 1);
        } catch {
            setError(following ? 'Unable to unfollow this account.' : 'Unable to follow this account.');
        } finally {
            setBusy(false);
        }
    }

    const canMessage = Boolean(currentUserId && currentUserId !== profile._id && following &&
        profile.followings?.some(followed => followed._id === currentUserId));

    return (
        <>
            <Card as="section" className="profile-identity" aria-labelledby="profile-name">
                <span aria-hidden="true"><Avatar avatarUrl={profile.avatar} username={profile.username} className="profile-avatar" /></span>
                <div className="profile-info">
                    <div className="profile-name-row">
                        <div className="profile-name">
                            <h1 id="profile-name">{name}</h1>
                            {profile.username && <p className="profile-muted">@{profile.username}</p>}
                        </div>
                        <div className="profile-actions">
                            {isOwnProfile ? (
                                <>
                                    <Button className="profile-action" onClick={() => setEditing(true)}>Edit profile</Button>
                                    <Button className="profile-action" onClick={onManageRelationships}>Manage Groups</Button>
                                    {currentRole === 'creator' && <Button className="profile-action" onClick={() => navigate('/creator')}>Creator analytics</Button>}
                                </>
                            ) : (
                                <>
                                    <Button className="profile-action" disabled={busy} onClick={toggleFollow}>{following ? 'Unfollow' : 'Follow'}</Button>
                                    <Button className="profile-action" disabled={!!currentUserId && !canMessage} title={currentUserId && !canMessage ? 'Messaging is available only between mutual followers.' : undefined} onClick={() => canMessage ? navigate("/message/" + profile._id, { state: { user: profile } }) : !currentUserId && setLoginPrompt(true)}>Message</Button>
                                    <Button className="profile-action" onClick={() => currentUserId ? setReportOpen(true) : setLoginPrompt(true)}>Report</Button>
                                </>
                            )}
                        </div>
                    </div>
                    <ul className="profile-stats" aria-label="Profile counts">
                        <li><strong>{profile.posts.length}</strong> posts</li>
                        <li><button type="button" onClick={() => setRelationshipList('followers')} className="hover:underline"><strong>{followers}</strong> followers</button></li>
                        <li><button type="button" onClick={() => setRelationshipList('following')} className="hover:underline"><strong>{profile.followings?.length ?? 0}</strong> following</button></li>
                    </ul>
                    {profile.bio && <p className="profile-bio">{profile.bio}</p>}
                    {profile.email && <p className="profile-muted profile-email">{profile.email}</p>}
                    {error && <p className="profile-error" role="alert">{error}</p>}
                </div>
                {reportNotice && <p role="status">{reportNotice}</p>}
            </Card>
            {editing && <EditProfileModal user={profile} onUpdated={onProfileUpdated} onClose={() => setEditing(false)} />}
            {loginPrompt && <LoginPromptModal onClose={() => setLoginPrompt(false)} />}
            {reportOpen && <ReportPostDialog targetUserId={profile._id} subject={profile.username ? `@${profile.username}` : name} onClose={() => setReportOpen(false)} onSubmitted={duplicate => setReportNotice(duplicate ? "A report for this account is already awaiting review." : "Account report submitted and awaiting review.")} />}
            {relationshipList && <RelationshipListModal type={relationshipList} users={relationshipList === 'followers' ? profile.followers || [] : profile.followings || []} onClose={() => setRelationshipList(null)} />}
        </>
    );
}
