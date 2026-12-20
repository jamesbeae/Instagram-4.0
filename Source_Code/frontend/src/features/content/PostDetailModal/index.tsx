import SystemGlyph from "../../../shared/UI/Icons/SystemGlyph";
import React, { useEffect, useId, useLayoutEffect, useRef } from "react";
import { DraftScope, useConfirmDiscard } from "../../../shared/UnsavedChanges";
import { Post } from "../../../models/Post";
import VideoPhotoSwiper, { ZoomablePhoto } from "../../../shared/UI/VideoPhotoSwiper";
import Card from "../../../shared/UI/Card";
import { useAppDispatch, useAppSelector } from "../../../hooks/useStore";
import { postDetailModalActions } from "../../../lib/redux/postDetailModalSlice";
import PostDescription from "./PostDescription";
import "./PostDetailModal.css";
import StoryViewer from "../../story-reels/StoryViewer";
import { faXmark } from "@fortawesome/free-solid-svg-icons";
import type { PhotoVideo } from "../../../models/PhotoVideo";
import useEventSource from "../../../hooks/useEventSource";
const PostDetailModal: React.FC<{
    postData?: Post;
}> = ({ postData }) => {
    const dispatch = useAppDispatch();
    const draftScope = useId();
    const overlayRef = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        const opener = document.activeElement;
        const overlay = overlayRef.current;
        overlay?.querySelector<HTMLElement>('[role="dialog"]')?.focus({ preventScroll: true });
        return () => {
            queueMicrotask(() => {
                if (opener instanceof HTMLElement && opener.isConnected && !overlay?.isConnected &&
                    document.activeElement === document.body) {
                    opener.focus({ preventScroll: true });
                }
            });
        };
    }, []);
    const confirmDiscard = useConfirmDiscard();
    const postDetailSlice = useAppSelector((state) => state.postDetailModalSlice);
    const updatedPost = useAppSelector(s => s.postsListSlice.find(p => p._id === (postData?._id || s.postDetailModalSlice.post?._id)));
    const [postDataState, setPostDataState] = React.useState<Post | null>(updatedPost || postData || postDetailSlice.post);
    const [zoomPhoto, setZoomPhoto] = React.useState<PhotoVideo | null>(null);
    useEffect(() => {
        if (postData) {
            setPostDataState(updatedPost || postData);
        }
        else {
            setPostDataState(updatedPost || postDetailSlice.post);
        }
    }, [postData, postDetailSlice.post, updatedPost]);
    useEffect(() => { setZoomPhoto(null); }, [postDataState?._id]);
    useEffect(() => { const update = (e: Event) => { const p = (e as CustomEvent<Post>).detail; if (p._id === postDataState?._id)
        setPostDataState(p); }; window.addEventListener("post-updated", update); return () => window.removeEventListener("post-updated", update); }, [postDataState?._id]);
    const closePostDetailModal = () => {
        confirmDiscard(() => dispatch(postDetailModalActions.closePostDetailModal()), draftScope);
    };
    const isStory = postDataState?.kind === "STORY";
    useEventSource(isStory ? "STORIES" : "POST_DETAIL");
    return (<DraftScope.Provider value={draftScope}>{isStory ? <StoryViewer
            storyGroups={postDetailSlice.storyGroups || [[postDataState!]]}
            initialGroupIndex={postDetailSlice.storyGroupIndex}
            onClose={closePostDetailModal} /> : <div ref={overlayRef} className="fixed z-50 inset-0 flex justify-center items-center"
            onKeyDown={event => {
                if (event.key === "Escape" && zoomPhoto) {
                    event.preventDefault();
                    event.stopPropagation();
                    setZoomPhoto(null);
                } else if (event.key === "Escape" && !event.defaultPrevented) {
                    event.preventDefault();
                    closePostDetailModal();
                }
            }}>
            {/* This is the backdrop*/}
            <div className="post-detail-backdrop absolute inset-0 z-10" onClick={closePostDetailModal} />
            <Card className="post-detail-dialog relative z-20"
                role="dialog" tabIndex={-1} aria-label="Post details" aria-modal="true">
                <div className="post-detail-media">
                    {postDataState && (postDataState.photoVideo.length
                        ? <VideoPhotoSwiper videoPhotoList={postDataState.photoVideo}
                            onPhotoClick={index => setZoomPhoto(postDataState.photoVideo[index] || null)} enablePhotoZoom />
                        : <p className="post-detail-text">{postDataState.caption}</p>)}
                </div>
                {postDataState && <PostDescription key={postDataState._id} postData={postDataState} onClose={closePostDetailModal} />}
            </Card>
            {zoomPhoto?.type === "PHOTO" && <PhotoZoomOverlay photo={zoomPhoto} onClose={() => setZoomPhoto(null)} />}
        </div>}</DraftScope.Provider>);
};

export function PhotoZoomOverlay({ photo, onClose }: { photo: PhotoVideo; onClose: () => void }) {
    const closeRef = useRef<HTMLButtonElement>(null);
    useLayoutEffect(() => {
        const opener = document.activeElement;
        closeRef.current?.focus({ preventScroll: true });
        return () => { if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true }); };
    }, []);
    return <div className="photo-zoom-overlay" role="dialog" aria-modal="true" aria-label="Photo viewer" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
        <button ref={closeRef} type="button" className="photo-zoom-close" aria-label="Close photo viewer" title="Close" onClick={onClose}><SystemGlyph icon={faXmark} /></button>
        <ZoomablePhoto src={photo.url} alt="Enlarged post image" className="photo-zoom-stage" />
    </div>;
}
export default PostDetailModal;
