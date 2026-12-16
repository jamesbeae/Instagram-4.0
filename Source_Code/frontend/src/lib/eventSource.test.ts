import { describe, expect, it } from "vitest";
import { currentEventSource, showEventSource } from "./eventSource";
import http, { privateHttp } from "./axios/http";

describe("event source (report 3.5.2.9)", () => {
    it("reports the most recently shown screen and falls back when it closes", () => {
        expect(currentEventSource()).toBe("OTHER");
        const hideFeed = showEventSource("FOR_YOU");
        const hideDialog = showEventSource("POST_DETAIL");
        expect(currentEventSource()).toBe("POST_DETAIL");
        hideDialog();
        expect(currentEventSource()).toBe("FOR_YOU");
        hideFeed();
        expect(currentEventSource()).toBe("OTHER");
    });

    it("sends the current screen with every API request", async () => {
        const hide = showEventSource("REELS");
        for (const client of [http, privateHttp]) {
            let sent: unknown;
            await client.post("/like/create-like-post", {}, { adapter: async config => { sent = config.headers.get("X-Event-Source"); return { data: {}, status: 200, statusText: "OK", headers: {}, config }; } });
            expect(sent).toBe("REELS");
        }
        hide();
    });
});
