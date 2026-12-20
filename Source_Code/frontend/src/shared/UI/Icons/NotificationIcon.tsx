import ZocialIcon from "./ZocialIcon";

export default function NotificationIcon() {
    return <ZocialIcon label="Notifications">
        <path d="M5 16.5h14l-1.7-2.2V9.5a5.3 5.3 0 0 0-10.6 0v4.8z" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.7"/>
        <path d="M9.5 19a2.7 2.7 0 0 0 5 0" stroke="currentColor" strokeLinecap="round" strokeWidth="1.7"/>
        <path d="m18.6 3.3.6 1.6 1.6.6-1.6.6-.6 1.6L18 6.1l-1.6-.6 1.6-.6z" fill="rgb(var(--theme-accent))" stroke="none"/>
        <path d="M4 5 5 6" stroke="currentColor" strokeLinecap="round" strokeWidth="1.5"/>
    </ZocialIcon>;
}
