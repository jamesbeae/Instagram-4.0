import type { ReactNode } from "react";
import ZocialIcon from "./ZocialIcon";

const stroke = { stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
const accentStroke = { ...stroke, stroke: "rgb(var(--theme-accent))" };

function draw(name: string): ReactNode {
    switch (name) {
        case "play": return <path d="M8 5.5 19 12 8 18.5z" fill="currentColor" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.2"/>;
        case "pause": return <path d="M7 5h4v14H7zm6 0h4v14h-4z" fill="currentColor" stroke="currentColor" strokeWidth="1.2"/>;
        case "volume-high": return <><path d="M4 9h3l5-4v14l-5-4H4z" {...stroke}/><path d="M15 9a4.3 4.3 0 0 1 0 6M17.5 6.5a7.8 7.8 0 0 1 0 11" {...stroke}/></>;
        case "volume-xmark": return <><path d="M4 9h3l5-4v14l-5-4H4z" {...stroke}/><path d="m16 9 5 6m0-6-5 6" {...stroke}/></>;
        case "xmark": return <path d="m6 6 12 12M18 6 6 18" {...stroke} strokeWidth="2"/>;
        case "magnifying-glass": return <><circle cx="10" cy="10" r="6.4" {...stroke}/><path d="m14.8 14.8 5.5 5.5" {...stroke}/><path d="m10 6.8.8 2.4 2.4.8-2.4.8-.8 2.4-.8-2.4-2.4-.8 2.4-.8z" fill="rgb(var(--theme-accent))" stroke="none"/></>;
        case "link": return <><path d="m9.3 14.7-1.5 1.5a3.3 3.3 0 0 1-4.7-4.7l3-3a3.3 3.3 0 0 1 4.7 0" {...stroke}/><path d="m14.7 9.3 1.5-1.5a3.3 3.3 0 1 1 4.7 4.7l-3 3a3.3 3.3 0 0 1-4.7 0" {...stroke}/><path d="m9 15 6-6" {...accentStroke}/></>;
        case "arrow-left": case "chevron-left": return <><path d={name === "arrow-left" ? "M19 12H5m0 0 6-6m-6 6 6 6" : "m14.5 5-7 7 7 7"} {...stroke}/><path d="M5 12h5" {...accentStroke}/></>;
        case "arrow-right": case "chevron-right": return <><path d={name === "arrow-right" ? "M5 12h14m0 0-6-6m6 6-6 6" : "m9.5 5 7 7-7 7"} {...stroke}/><path d="M19 12h-5" {...accentStroke}/></>;
        case "chevron-down": return <><path d="m5 9 7 7 7-7" {...stroke}/><path d="m9 13 3 3 3-3" {...accentStroke}/></>;
        case "plus": return <><path d="M12 4v16M4 12h16" {...stroke} strokeWidth="2"/><path d="M12 8v8M8 12h8" {...accentStroke}/></>;
        case "ellipsis": return <><circle cx="5" cy="12" r="1.5" fill="currentColor"/><circle cx="12" cy="12" r="1.7" fill="rgb(var(--theme-accent))"/><circle cx="19" cy="12" r="1.5" fill="currentColor"/></>;
        case "pen": return <><path d="m4 17.5-.7 3.2 3.2-.7L19 7.5 16.5 5z" {...stroke}/><path d="m14.8 6.7 2.5 2.5M3.5 21h8" {...accentStroke}/></>;
        case "trash": return <><path d="M5 7h14m-9-3h4m-7 3 1 13h8l1-13M10 10v7m4-7v7" {...stroke}/><path d="M8 7h8" {...accentStroke}/></>;
        case "image": case "images": return <><rect x="3.5" y="4.5" width="16" height="15" rx="2.4" {...stroke}/><path d="m5.5 16 4-4 3.1 2.5 2.3-2.1 3.1 3.6z" fill="rgb(var(--theme-accent))" opacity=".8" stroke="none"/><circle cx="15.5" cy="8.5" r="1.2" fill="currentColor"/><path d="M7 21h12a2 2 0 0 0 2-2V8" {...accentStroke}/></>;
        case "video": case "clapperboard": return <><rect x="4" y="5" width="16" height="15" rx="3" {...stroke}/><path d="M4.5 9h15M8 5l2 4m3-4 2 4" {...accentStroke}/><path d="m10 11.5 5 3-5 3z" fill="rgb(var(--theme-accent))" stroke="none"/></>;
        case "user": case "id-card": return name === "user" ? <><circle cx="12" cy="8" r="3.4" {...stroke}/><path d="M5 20a7 7 0 0 1 14 0z" {...stroke}/><path d="M5 20h5" {...accentStroke}/></> : <><rect x="3.5" y="5" width="17" height="14" rx="2.5" {...stroke}/><circle cx="8.5" cy="10" r="2" {...accentStroke}/><path d="M5.7 15a3 3 0 0 1 5.6 0m2-4h4m-4 3h4" {...stroke}/></>;
        case "laptop": return <><rect x="5" y="4" width="14" height="11" rx="1.8" {...stroke}/><path d="M3 18h18l-1.5 2h-15z" {...stroke}/><path d="M9 18h6" {...accentStroke}/></>;
        case "lock": return <><rect x="4.5" y="10" width="15" height="11" rx="2.2" {...stroke}/><path d="M8 10V7a4 4 0 0 1 8 0v3" {...accentStroke}/><circle cx="12" cy="15.3" r="1" fill="currentColor"/><path d="M12 16.3v1.8" {...stroke}/></>;
        case "circle-half-stroke": return <><circle cx="12" cy="12" r="8.5" {...stroke}/><path d="M12 3.5a8.5 8.5 0 0 0 0 17z" fill="rgb(var(--theme-accent))" stroke="none"/><path d="M12 3.5v17" {...stroke}/></>;
        case "gear": return <><path d="m12 3 1.3 2.2 2.6.6 2.2-1 1.8 2-1 2.2.7 2.5 2.1 1.4-.5 2.6-2.5.5-1.6 2-.1 2.5-2.4 1-1.9-1.7-2.6-.2-2 1.4-2.4-1.3.2-2.5-1.4-2.2-2.4-.8-.2-2.6 2.2-1.3.8-2.5-1-2.3 1.8-1.9 2.4.9 2.4-.8z" {...stroke}/><circle cx="12" cy="12" r="3" {...accentStroke}/></>;
        case "flag": return <><path d="M5 21V4m0 1c5-3 8 3 14 0v10c-6 3-9-3-14 0" {...stroke}/><path d="M5 8c5-3 8 3 14 0" {...accentStroke}/></>;
        case "list-check": return <><path d="m4 7 1.5 1.5L8 5.8M11 7h9M4 13l1.5 1.5L8 11.8M11 13h9M4 19h5m2 0h9" {...stroke}/><path d="M4 7h1.5" {...accentStroke}/></>;
        case "shield-halved": return <><path d="M12 3 20 6v5.5c0 5-3.3 8-8 9.8-4.7-1.8-8-4.8-8-9.8V6z" {...stroke}/><path d="M12 3v18.3M7 9h4l-2 3h4" {...accentStroke}/></>;
        case "users": return <><circle cx="9" cy="8" r="3" {...stroke}/><path d="M3.5 19a5.5 5.5 0 0 1 11 0z" {...stroke}/><path d="M15 5.5a2.7 2.7 0 0 1 0 5.2m1.2 3a4.8 4.8 0 0 1 4.3 4.8h-4" {...accentStroke}/></>;
        case "chart-column": return <><path d="M4 20V12h4v8zm6 0V5h4v15zm6 0V9h4v11z" fill="currentColor" opacity=".35" stroke="currentColor" strokeWidth="1.3"/><path d="M4 12h4m2-7h4m2 4h4" {...accentStroke}/></>;
        case "bell": return <><path d="M5 17h14l-2-2.5V9a5 5 0 0 0-10 0v5.5z" {...stroke}/><path d="M9 20a3 3 0 0 0 6 0m2-15 1.5-1.5" {...accentStroke}/></>;
        case "house": return <><path d="m3.5 10.5 8.5-7 8.5 7v9a1.5 1.5 0 0 1-1.5 1.5h-5v-6h-4v6h-5A1.5 1.5 0 0 1 3.5 19.5z" {...stroke}/><path d="m7.5 7.2 4.5-3.7 3 2.5" {...accentStroke}/></>;
        case "compass": return <><path d="m19.7 4.3-5.2 13.2a1 1 0 0 1-1.9-.1l-1.4-4.6-4.6-1.4a1 1 0 0 1-.1-1.9z" {...stroke}/><path d="m10.9 12.8 3.6-3.6" {...accentStroke}/></>;
        case "message": return <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v9a2.5 2.5 0 0 1-2.5 2.5H11l-5.5 4v-4.3A2.5 2.5 0 0 1 4 14.5z" {...stroke}/><path d="M8 9h8m-8 3.5h5" {...accentStroke}/></>;
        case "right-from-bracket": case "arrow-right-from-bracket": return <><path d="M10 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5m4-13 5 5-5 5m5-5H8" {...stroke}/><path d="m14 7 5 5-5 5" {...accentStroke}/></>;
        case "plus-small": return <><path d="M12 5v14M5 12h14" {...stroke} strokeWidth="2"/><circle cx="18.5" cy="5.5" r="1.5" fill="rgb(var(--theme-accent))"/></>;
        case "circle-chevron-left": return <><circle cx="12" cy="12" r="9" {...stroke}/><path d="m14 7-5 5 5 5" {...accentStroke} strokeWidth="2"/></>;
        case "circle-chevron-right": return <><circle cx="12" cy="12" r="9" {...stroke}/><path d="m10 7 5 5-5 5" {...accentStroke} strokeWidth="2"/></>;
        case "circle-xmark": return <><circle cx="12" cy="12" r="9" {...stroke}/><path d="m9 9 6 6m0-6-6 6" {...accentStroke}/></>;
        case "ellipsis-vertical": return <><circle cx="12" cy="5" r="1.5" fill="currentColor"/><circle cx="12" cy="12" r="1.7" fill="rgb(var(--theme-accent))"/><circle cx="12" cy="19" r="1.5" fill="currentColor"/></>;
        default: return <><path d="M4 6h16v12H4z" {...stroke}/><path d="m8 15 3-3 2 2 2-2 2 3z" fill="rgb(var(--theme-accent))" stroke="none"/></>;
    }
}

type GlyphIcon = { iconName: string };

export default function SystemGlyph({ name, icon, size = 20, className = "", "aria-hidden": _ariaHidden }: {
    name?: string;
    icon?: GlyphIcon;
    size?: number;
    className?: string;
    "aria-hidden"?: boolean | "true" | "false";
}) {
    const iconName = icon?.iconName ?? name ?? "";
    return <ZocialIcon decorative className={className} size={size}>{draw(iconName)}</ZocialIcon>;
}
