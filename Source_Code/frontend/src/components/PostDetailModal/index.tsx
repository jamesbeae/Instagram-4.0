import React, { useEffect, useId, useLayoutEffect, useRef } from "react";
import { DraftScope, useConfirmDiscard } from "../UnsavedChanges";
import { Post } from "../../models/Post";
import VideoPhotoSwiper from "../UI/VideoPhotoSwiper";
import Card from "../UI/Card";
import { useAppDispatch, useAppSelector } from "../../hooks/useStore";
import { postDetailModalActions } from "../../lib/redux/postDetailModalSlice";
import PostDescription from "./PostDescription";
import "./PostDetailModal.css";
import StoryViewer from "../StoryViewer";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faMagnifyingGlassMinus, faMagnifyingGlassPlus, faRotateLeft, faXmark } from "@fortawesome/free-solid-svg-icons";
import type { PhotoVideo } from "../../models/PhotoVideo";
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
    const [activeMediaIndex, setActiveMediaIndex] = React.useState(0);
    const [photoScale, setPhotoScale] = React.useState(1);
    useEffect(() => {
        if (postData) {
            setPostDataState(updatedPost || postData);
        }
        else {
            setPostDataState(updatedPost || postDetailSlice.post);
        }
    }, [postData, postDetailSlice.post, updatedPost]);
    useEffect(() => { setActiveMediaIndex(0); setPhotoScale(1); setZoomPhoto(null); }, [postDataState?._id]);
    useEffect(() => { const update = (e: Event) => { const p = (e as CustomEvent<Post>).detail; if (p._id === postDataState?._id)
        setPostDataState(p); }; window.addEventListener("post-updated", update); return () => window.removeEventListener("post-updated", update); }, [postDataState?._id]);
    const closePostDetailModal = () => {
        confirmDiscard(() => dispatch(postDetailModalActions.closePostDetailModal()), draftScope);
    };
    const isStory = postDataState?.kind === "STORY";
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
                    {postDataState && <VideoPhotoSwiper videoPhotoList={postDataState.photoVideo}
                        onPhotoClick={index => setZoomPhoto(postDataState.photoVideo[index] || null)} photoScale={photoScale}
                        onActiveIndexChange={index => { setActiveMediaIndex(index); setPhotoScale(1); }} />}
                    {postDataState?.photoVideo[activeMediaIndex]?.type === "PHOTO" && <PhotoZoomControls scale={photoScale} onChange={setPhotoScale} />}
                </div>
                {postDataState && <PostDescription key={postDataState._id} postData={postDataState} onClose={closePostDetailModal} />}
            </Card>
            {zoomPhoto?.type === "PHOTO" && <PhotoZoomOverlay photo={zoomPhoto} onClose={() => setZoomPhoto(null)} />}
        </div>}</DraftScope.Provider>);
};

export function PhotoZoomControls({ scale, onChange }: { scale: number; onChange: (scale: number) => void }) {
    const adjust = (amount: number) => onChange(Math.min(4, Math.max(1, Math.round((scale + amount) * 100) / 100)));
    return <div className="post-detail-inline-zoom" role="group" aria-label="Photo zoom controls">
        <span aria-live="polite">{Math.round(scale * 100)}%</span>
        <button type="button" aria-label="Zoom out" title="Zoom out" disabled={scale <= 1} onClick={() => adjust(-0.25)}><FontAwesomeIcon icon={faMagnifyingGlassMinus} /></button>
        <button type="button" aria-label="Reset zoom" title="Reset zoom" disabled={scale === 1} onClick={() => onChange(1)}><FontAwesomeIcon icon={faRotateLeft} /></button>
        <button type="button" aria-label="Zoom in" title="Zoom in" disabled={scale >= 4} onClick={() => adjust(0.25)}><FontAwesomeIcon icon={faMagnifyingGlassPlus} /></button>
    </div>;
}

export function PhotoZoomOverlay({ photo, onClose }: { photo: PhotoVideo; onClose: () => void }) {
    const [scale, setScale] = React.useState(1);
    const adjust = (amount: number) => setScale(value => Math.min(4, Math.max(1, Math.round((value + amount) * 100) / 100)));
    return <div className="photo-zoom-overlay" role="dialog" aria-modal="true" aria-label="Photo viewer" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
        <div className="photo-zoom-toolbar">
            <span>{Math.round(scale * 100)}%</span>
            <button type="button" aria-label="Zoom out" title="Zoom out" disabled={scale <= 1} onClick={() => adjust(-0.25)}><FontAwesomeIcon icon={faMagnifyingGlassMinus} /></button>
            <button type="button" aria-label="Reset zoom" title="Reset zoom" disabled={scale === 1} onClick={() => setScale(1)}><FontAwesomeIcon icon={faRotateLeft} /></button>
            <button type="button" aria-label="Zoom in" title="Zoom in" disabled={scale >= 4} onClick={() => adjust(0.25)}><FontAwesomeIcon icon={faMagnifyingGlassPlus} /></button>
            <button type="button" aria-label="Close photo viewer" title="Close" onClick={onClose}><FontAwesomeIcon icon={faXmark} /></button>
        </div>
        <div className="photo-zoom-stage" onWheel={event => { event.preventDefault(); adjust(event.deltaY < 0 ? 0.15 : -0.15); }}>
            <img src={photo.url} alt="Enlarged post image" draggable={false} style={{ transform: `scale(${scale})` }} />
        </div>
    </div>;
}
export default PostDetailModal;
