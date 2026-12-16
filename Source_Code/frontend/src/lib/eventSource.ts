// Report 3.5.2.9: the screen a behaviour event comes from, sent to the API as X-Event-Source.
// Screens and dialogs register while they are shown; the most recently shown one wins, so a post
// dialog opened from the feed reports POST_DETAIL and the feed reports again once it closes.
export type EventSource =
    | "FOR_YOU" | "FOLLOWING" | "EXPLORE" | "REELS" | "STORIES"
    | "PROFILE" | "SEARCH" | "POST_DETAIL" | "NOTIFICATIONS" | "OTHER";

const active: { id: number; source: EventSource }[] = [];
let nextId = 0;

/** Registers a shown screen and returns the function that unregisters it. */
export function showEventSource(source: EventSource): () => void {
    const id = nextId++;
    active.push({ id, source });
    return () => {
        const index = active.findIndex(entry => entry.id === id);
        if (index >= 0) active.splice(index, 1);
    };
}

export function currentEventSource(): EventSource {
    return active.length ? active[active.length - 1].source : "OTHER";
}
