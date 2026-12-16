import { useEffect } from "react";
import { showEventSource, type EventSource } from "../lib/eventSource";

/** Marks the calling screen as the source of the behaviour events it triggers while mounted.
 *  Pass null while the screen is mounted but hidden (a closed dialog). */
export default function useEventSource(source: EventSource | null) {
    useEffect(() => (source ? showEventSource(source) : undefined), [source]);
}
