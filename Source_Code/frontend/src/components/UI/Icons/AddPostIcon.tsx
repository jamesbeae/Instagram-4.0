import ZocialIcon from "./ZocialIcon";

export default function AddPostIcon() {
    return <ZocialIcon label="Add photo or video" size={72}>
        <path d="M3 7.5 14 4l7 2.3v12.2l-11 3.3L3 19.4z" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.3"/>
        <path d="m3.4 7.6 6.8 2v12M10.2 9.6 20.6 6.4" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.2"/>
        <path d="m6 16.8 2.5-2.9 1.7 1.7 1.6-1.8 3.2 3z" fill="rgb(var(--theme-accent))" opacity=".7" stroke="none"/>
        <circle cx="16.2" cy="11.8" r="1.2" fill="currentColor"/>
        <path d="m16 18.5 4.7 1.2M18.3 16.2v4.6" stroke="rgb(var(--theme-accent))" strokeLinecap="round" strokeWidth="1.7"/>
    </ZocialIcon>;
}
