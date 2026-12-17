import { expect, it } from "vitest";
import calculateTimeAgo from "./calculateTimeAgo";

it("never shows a negative age when the server clock is ahead", () => {
    const inFuture = new Date(Date.now() + 90_000);
    expect(calculateTimeAgo(inFuture)).toBe("0m");
    expect(calculateTimeAgo(inFuture, true)).toBe("0 minutes");
});

it("still counts minutes, hours and days", () => {
    expect(calculateTimeAgo(new Date(Date.now() - 5 * 60_000))).toBe("5m");
    expect(calculateTimeAgo(new Date(Date.now() - 3 * 3_600_000))).toBe("3h");
    expect(calculateTimeAgo(new Date(Date.now() - 2 * 86_400_000))).toBe("2d");
});
