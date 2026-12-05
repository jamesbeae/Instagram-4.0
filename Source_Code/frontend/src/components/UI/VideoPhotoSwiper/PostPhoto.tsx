import { useEffect, useState, type ComponentPropsWithoutRef } from "react";

const retryDelays = [400, 1200];

function retrySource(src: string, attempt: number) {
    if (!attempt) return src;
    try {
        const url = new URL(src, window.location.href);
        if (url.origin !== window.location.origin || !url.pathname.startsWith("/uploads/")) return src;
        url.searchParams.set("_media_retry", String(attempt));
        return url.href;
    } catch {
        return src;
    }
}

type PostPhotoProps = Pick<ComponentPropsWithoutRef<"img">, "className" | "draggable" | "style"> & {
    src: string;
    alt: string;
};

export default function PostPhoto({ src, alt, ...imageProps }: PostPhotoProps) {
    const [attempt, setAttempt] = useState(0);
    const [failed, setFailed] = useState(false);
    const canRetry = attempt < retryDelays.length && /^(https?:\/\/|\/(?!\/))/i.test(src);

    useEffect(() => {
        if (!failed || !canRetry) return;
        const timer = window.setTimeout(() => {
            setAttempt(attempt + 1);
            setFailed(false);
        }, retryDelays[attempt]);
        return () => window.clearTimeout(timer);
    }, [attempt, canRetry, failed]);

    if (failed) {
        return (
            <span role="status" className="grid min-h-[10rem] w-full place-items-center px-4 py-6 text-sm text-textSecondGray">
                {canRetry ? "Retrying photo…" : "This photo could not be loaded."}
            </span>
        );
    }

    return (
        <img {...imageProps} src={retrySource(src, attempt)} alt={alt}
            onError={() => setFailed(true)} />
    );
}
