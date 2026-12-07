import ZocialIcon from "./ZocialIcon";

export default function CarouselIcon() {
    return <ZocialIcon label="Multiple images" size={20}>
        <path d="m5 7 9-3 6 2v12l-9 3-6-2z" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.6"/>
        <path d="m5 7 6 2v12M11 9l9-3" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.4"/>
        <path d="m7.5 16 2.2-2.5 1.5 1.4 1.4-1.5 2.7 2.6z" fill="rgb(var(--theme-accent))" opacity=".75" stroke="none"/>
        <circle cx="15.7" cy="10.8" r="1" fill="currentColor"/>
    </ZocialIcon>;
}
