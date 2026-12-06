import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import "./ExpandableCaption.css";

export default function ExpandableCaption({ children, className = "" }: {
    children: ReactNode;
    className?: string;
}) {
    const content = useRef<HTMLParagraphElement>(null);
    const [expanded, setExpanded] = useState(false);
    const [hasMore, setHasMore] = useState(false);

    useLayoutEffect(() => {
        const element = content.current;
        if (!element || expanded) return;
        const measure = () => setHasMore(element.scrollHeight > element.clientHeight + 1);
        measure();
        if (typeof ResizeObserver === "undefined") {
            window.addEventListener("resize", measure);
            return () => window.removeEventListener("resize", measure);
        }
        const observer = new ResizeObserver(measure);
        observer.observe(element);
        return () => observer.disconnect();
    }, [children, expanded]);

    return <div className={`expandable-caption ${className}`.trim()}>
        <p ref={content} className="expandable-caption-text" data-expanded={expanded}>
            {children}
        </p>
        {hasMore && <button type="button" className="expandable-caption-toggle"
            aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>
            {expanded ? "less" : "more"}
        </button>}
    </div>;
}
