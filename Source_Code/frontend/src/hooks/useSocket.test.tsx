import { configureStore } from "@reduxjs/toolkit";
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { AxiosError, AxiosHeaders } from "axios";
import { Provider } from "react-redux";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import authSlice, { authActions } from "../lib/redux/authSlice";
import { useSocket } from "./useSocket";

const { fakeSocket, handlers, refresh } = vi.hoisted(() => {
    const handlers = new Map<string, (...args: unknown[]) => void>();
    const fakeSocket = {
        auth: {} as Record<string, unknown>,
        active: false,
        connect: vi.fn(),
        disconnect: vi.fn(),
        on: vi.fn((event: string, handler: (...args: unknown[]) => void) => { handlers.set(event, handler); }),
        off: vi.fn((event: string) => { handlers.delete(event); }),
    };
    return { fakeSocket, handlers, refresh: vi.fn<[], Promise<string>>() };
});
vi.mock("../socket/socket", () => ({ socket: fakeSocket }));
vi.mock("./useRefreshToken", () => ({ default: () => refresh }));

function Probe({ userId }: { userId?: string }) {
    useSocket(userId);
    return null;
}

function setup(token = "token-1") {
    const store = configureStore({ reducer: { authSlice: authSlice.reducer } });
    store.dispatch(authActions.loggedIn({ userInfo: { _id: "me", username: "me" }, accessToken: token }));
    render(<Provider store={store}><Probe userId="me" /></Provider>);
    return store;
}

const httpError = (status: number) => new AxiosError("failed", undefined, undefined, undefined,
    { status, statusText: "", data: {}, headers: {}, config: { headers: new AxiosHeaders() } });

beforeEach(() => {
    vi.clearAllMocks();
    handlers.clear();
    fakeSocket.auth = {};
    fakeSocket.active = false;
});
afterEach(cleanup);

it("connects with the access token after login", () => {
    setup();
    expect(fakeSocket.auth).toEqual({ token: "token-1" });
    expect(fakeSocket.connect).toHaveBeenCalledTimes(1);
});

it("refreshes the token and reconnects when the server closes the socket at token expiry", async () => {
    const store = setup();
    refresh.mockImplementation(async () => {
        store.dispatch(authActions.storeNewAccessToken("token-2"));
        return "token-2";
    });
    act(() => handlers.get("disconnect")!("io server disconnect"));
    await waitFor(() => expect(fakeSocket.auth).toEqual({ token: "token-2" }));
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(fakeSocket.connect).toHaveBeenCalledTimes(2);
});

it("does not refresh when the socket drops for a network reason", () => {
    setup();
    act(() => handlers.get("disconnect")!("transport close"));
    expect(refresh).not.toHaveBeenCalled();
});

it("refreshes when the server refuses the handshake, but not while Socket.IO is still retrying", async () => {
    setup();
    refresh.mockResolvedValue("token-1");
    fakeSocket.active = true;
    act(() => handlers.get("connect_error")!(new Error("xhr poll error")));
    expect(refresh).not.toHaveBeenCalled();
    fakeSocket.active = false;
    act(() => handlers.get("connect_error")!(new Error("Authentication required")));
    // The token did not change, so the hook connects again by itself.
    await waitFor(() => expect(fakeSocket.connect).toHaveBeenCalledTimes(2));
    expect(refresh).toHaveBeenCalledTimes(1);
});

it("refreshes at most once per token", async () => {
    setup();
    refresh.mockResolvedValue("token-1");
    act(() => handlers.get("disconnect")!("io server disconnect"));
    act(() => handlers.get("connect_error")!(new Error("Authentication required")));
    await waitFor(() => expect(fakeSocket.connect).toHaveBeenCalledTimes(2));
    expect(refresh).toHaveBeenCalledTimes(1);
});

it("logs out when the session can no longer be refreshed", async () => {
    const store = setup();
    refresh.mockRejectedValue(httpError(403));
    act(() => handlers.get("disconnect")!("io server disconnect"));
    await waitFor(() => expect(store.getState().authSlice.accessToken).toBe(""));
    expect(fakeSocket.disconnect).toHaveBeenCalled();
});

it("keeps the session when the refresh fails for a network reason", async () => {
    const store = setup();
    refresh.mockRejectedValue(new Error("Network Error"));
    act(() => handlers.get("disconnect")!("io server disconnect"));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    await Promise.resolve();
    expect(store.getState().authSlice.accessToken).toBe("token-1");
});

it("refreshes again and reconnects when the network returns after a failed refresh", async () => {
    const store = setup();
    refresh.mockRejectedValueOnce(new Error("Network Error")).mockImplementationOnce(async () => {
        store.dispatch(authActions.storeNewAccessToken("token-2"));
        return "token-2";
    });
    await act(async () => {
        handlers.get("disconnect")!("io server disconnect");
    });
    expect(fakeSocket.connect).toHaveBeenCalledTimes(1);
    act(() => {
        window.dispatchEvent(new Event("online"));
        window.dispatchEvent(new Event("online"));
    });
    await waitFor(() => expect(fakeSocket.auth).toEqual({ token: "token-2" }));
    expect(fakeSocket.connect).toHaveBeenCalledTimes(2);
    expect(refresh).toHaveBeenCalledTimes(2);
});

it("retries a temporary refresh failure even without an online event", async () => {
    vi.useFakeTimers();
    try {
        setup();
        refresh.mockRejectedValueOnce(httpError(503)).mockResolvedValueOnce("token-1");
        await act(async () => {
            handlers.get("disconnect")!("io server disconnect");
        });
        expect(refresh).toHaveBeenCalledTimes(1);
        await act(async () => {
            await vi.advanceTimersByTimeAsync(1000);
        });
        expect(refresh).toHaveBeenCalledTimes(2);
        expect(fakeSocket.connect).toHaveBeenCalledTimes(2);
        await act(async () => {
            await vi.advanceTimersByTimeAsync(30000);
        });
        expect(refresh).toHaveBeenCalledTimes(2);
    } finally {
        vi.useRealTimers();
    }
});
