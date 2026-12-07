import type { ReactNode } from "react";

export default function ZocialIcon({ label, children, size = 24, decorative = false, className = "" }: {
    label?: string;
    children: ReactNode;
    size?: number;
    decorative?: boolean;
    className?: string;
}) {
    return <svg aria-label={decorative ? undefined : label} aria-hidden={decorative || undefined}
        className={`zocial-icon ${className}`.trim()} color="currentColor" fill="none"
        focusable="false" height={size} role={decorative ? undefined : "img"} viewBox="0 0 24 24" width={size}>
        {children}
    </svg>;
}
