import ZocialIcon from "./ZocialIcon";

export default function CreateIcon() {
    return <ZocialIcon label="Bài viết mới">
        <path d="M12 3.4v17.2M3.4 12h17.2" stroke="currentColor" strokeLinecap="round" strokeWidth="1.8"/>
        <path d="M12 7.5v9M7.5 12h9" stroke="rgb(var(--theme-accent))" strokeLinecap="round" strokeWidth="2.4"/>
        <path d="m18.4 4.2.5 1.4 1.4.5-1.4.5-.5 1.4-.5-1.4-1.4-.5 1.4-.5z" fill="rgb(var(--theme-accent))" stroke="none"/>
    </ZocialIcon>;
}\n