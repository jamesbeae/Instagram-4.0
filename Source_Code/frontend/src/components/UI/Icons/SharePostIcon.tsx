import ZocialIcon from "./ZocialIcon";

export default function SharePostIcon() {
    return <ZocialIcon label="Share post">
        <circle cx="6" cy="12" r="2.3" stroke="currentColor" strokeWidth="1.7"/>
        <circle cx="18" cy="5" r="2.3" stroke="currentColor" strokeWidth="1.7"/>
        <circle cx="18" cy="19" r="2.3" stroke="currentColor" strokeWidth="1.7"/>
        <path d="m8.1 10.8 7.6-4.4M8.1 13.2l7.6 4.4" stroke="currentColor" strokeLinecap="round" strokeWidth="1.7"/>
        <path d="m11.2 9.1 2 1.2-2 1.2M11.2 12.5l2 1.2-2 1.2" stroke="rgb(var(--theme-accent))" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.4"/>
    </ZocialIcon>;
}\n