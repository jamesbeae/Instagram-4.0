import { Post } from '../../models/Post';
import VideoPhotoSwiper from '../UI/VideoPhotoSwiper';
import PostActions from '../PostActions';
import { useAppDispatch, useAppSelector } from '../../hooks/useStore';
import { postDetailModalActions } from '../../lib/redux/postDetailModalSlice';
import { useLocation, Link } from 'react-router-dom';
import usePrivateHttp from '../../hooks/usePrivateHttp';
import { useEffect, useRef } from 'react';
import ExpandableCaption from '../ExpandableCaption';
export default function PostContent({ postData }: {
    postData: Post;
}) {
    const dispatch = useAppDispatch(), location = useLocation(), http = usePrivateHttp(), ref = useRef<HTMLDivElement>(null), userId = useAppSelector(state => state.authSlice.userInfo?._id);
    useEffect(() => { if (!userId) return; const observer = new IntersectionObserver(entries => { if (entries.some(e => e.isIntersecting)) {
        http.post('/post/' + postData._id + '/interaction', { type: 'VIEW' }).catch(() => { });
        observer.disconnect();
    } }, { threshold: 0.5 }); if (ref.current)
        observer.observe(ref.current); return () => observer.disconnect(); }, [postData._id, http, userId]);
    const open = () => dispatch(postDetailModalActions.openPostDetailModal({ post: postData, prePath: location.pathname }));
    return <div ref={ref} className="w-full"><div className="feed-post-media border border-lightDark rounded-2xl overflow-hidden"><VideoPhotoSwiper videoPhotoList={postData.photoVideo} onPhotoClick={open} adaptiveHeight/></div><PostActions post={postData} onComment={open}/>{postData.caption && <ExpandableCaption className="text-sm"><Link className="font-semibold mr-1" to={'/profile/' + postData.userId._id}>{postData.userId.username}</Link>{postData.caption}</ExpandableCaption>}<button type="button" className="text-sm text-textSecondGray" onClick={open}>View all comments</button></div>;
}
