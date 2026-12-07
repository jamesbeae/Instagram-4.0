import ZocialIcon from "./ZocialIcon";

export default function SaveIcon({ saved = false }: { saved?: boolean }) {
    return <ZocialIcon label={saved ? "Saved" : "Save"}>
        <path d="M6 4.8A1.8 1.8 0 0 1 7.8 3h8.4A1.8 1.8 0 0 1 18 4.8V21l-6-3.8L6 21z" fill={saved ? "rgb(var(--theme-accent))" : "none"} stroke="currentColor" strokeLinejoin="round" strokeWidth="1.7"/>
        <path d="m8.2 8.3 7.6 0-5.9 6.1h5.9" stroke={saved ? "var(--theme-card)" : "rgb(var(--theme-accent))"} strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5"/>
    </ZocialIcon>;
}\n