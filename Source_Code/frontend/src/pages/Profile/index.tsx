import Loading from "../../components/UI/Loading";
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useAppSelector } from "../../hooks/useStore";
import type { Profile as ProfileType } from "../../models/Profile";
import type { Post } from "../../models/Post";
import { getUserProfile } from "../../services/userService";
import usePrivateHttp from "../../hooks/usePrivateHttp";
import TopInformation from "./TopInformation";
import PostList from "./PostList";
import "./Profile.css";
import RelationshipManager from "./RelationshipManager";
import useEventSource from "../../hooks/useEventSource";
const Profile = () => {
    useEventSource("PROFILE");
    const { _id } = useParams<{
        _id: string;
    }>();
    const privateHttp = usePrivateHttp();
    const currentUserId = useAppSelector(state => state.authSlice.userInfo?._id);
    const publishedReels = useAppSelector(state => state.shortContentSlice.reels.published);
    const [profile, setProfile] = useState<ProfileType | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [errorMessage, setErrorMessage] = useState("");
    const [relationshipsOpen, setRelationshipsOpen] = useState(false);
    useEffect(() => {
        let active = true;
        setRelationshipsOpen(false);
        const getProfile = async () => {
            if (!_id) {
                setErrorMessage("Không tìm thấy ID người dùng");
                setIsLoading(false);
                return;
            }
            setIsLoading(true);
            setErrorMessage("");
            try {
                const response = await getUserProfile(privateHttp, _id);
                if (active) setProfile(response.data.profile);
            }
            catch (error) {
                if (!active) return;
                console.error(error);
                setErrorMessage("Không thể tải hồ sơ người dùng");
                setProfile(null);
            }
            finally {
                if (active) setIsLoading(false);
            }
        };
        void getProfile();
        return () => { active = false; };
    }, [_id, privateHttp]);
    useEffect(() => {
        const updateCollections = (transform: (items: Post[]) => Post[]) => setProfile(current => current ? {
            ...current,
            posts: transform(current.posts),
            stories: transform(current.stories ?? []),
            reels: transform(current.reels ?? []),
            saved: transform(current.saved ?? []),
        } : current);
        const remove = (event: Event) => {
            const postId = (event as CustomEvent<string>).detail;
            updateCollections(items => items.filter(post => post._id !== postId));
        };
        const update = (event: Event) => {
            const post = (event as CustomEvent<Post>).detail;
            updateCollections(items => items.map(item => item._id === post._id ? post : item));
        };
        window.addEventListener('post-deleted', remove);
        window.addEventListener('post-updated', update);
        return () => { window.removeEventListener('post-deleted', remove); window.removeEventListener('post-updated', update); };
    }, []);
    if (isLoading || (profile && profile._id !== _id && !errorMessage)) {
        return <Loading message="Đang tải hồ sơ..." className="self-start flex-1 mt-10 text-foreground" />;
    }
    if (errorMessage) {
        return (<div className="text-red-500 text-center mt-10">
                {errorMessage}
            </div>);
    }
    if (!profile) {
        return (<div className="text-foreground text-center mt-10">
                Không tìm thấy người dùng
            </div>);
    }
    const canViewSaved = profile._id === currentUserId;
    const profileReels = profile.reels || [];
    const recordedReelIds = new Set(profileReels.map(reel => reel._id));
    const newReels = canViewSaved ? publishedReels.filter(({ post }) => !recordedReelIds.has(post._id)).map(({ post }) => post) : [];
    return (
        <main className="profile-page" aria-labelledby="profile-name">
            <div className="profile-content" key={profile._id}>
                <div className="profile-page-heading"><span>ZOCIAL / PROFILE</span><i aria-hidden="true" /></div>
                <TopInformation profile={profile} onManageRelationships={() => setRelationshipsOpen(true)}
                    onProfileUpdated={user => setProfile(current => current?._id === profile._id ? { ...current, ...user } : current)} />
                {canViewSaved && relationshipsOpen && <RelationshipManager profile={profile} onClose={() => setRelationshipsOpen(false)}
                    onUnfollow={userId => setProfile(current => current ? { ...current, followings: current.followings?.filter(user => user._id !== userId) } : current)} />}
            <PostList posts={profile.posts || []} stories={profile.stories || []} reels={[...newReels, ...profileReels]} saved={profile.saved || []} canViewSaved={canViewSaved} />
            </div>
        </main>
    );
};
export default Profile;
