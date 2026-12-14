// request_id sent with creates the user may retry (report 3.5.3). Reusing the same id for a retry
// lets the backend return the row it already stored instead of creating a duplicate.
export function newRequestId(): string {
    if (typeof globalThis.crypto?.randomUUID === "function") return globalThis.crypto.randomUUID();
    const bytes = new Uint8Array(16);
    globalThis.crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

// Keeps one id per attempted payload: a retry of the same payload reuses it, an edited payload gets a new one.
export function retryKey() {
    let current: { id: string; payload: string } | undefined;
    return {
        for(payload: unknown) {
            const serialized = JSON.stringify(payload);
            if (!current || current.payload !== serialized) current = { id: newRequestId(), payload: serialized };
            return current.id;
        },
        reset() { current = undefined; },
    };
}
