import { useEffect } from 'react';
import { isAxiosError } from 'axios';
import type { Socket } from 'socket.io-client';
import { useAppDispatch, useAppSelector } from './useStore';
import useRefreshToken from './useRefreshToken';
import { authActions } from '../lib/redux/authSlice';
import { socket } from '../socket/socket';

// The server closes a socket when its access token expires and refuses a handshake with an expired
// token. Socket.IO does not reconnect after either, so the hook refreshes the access token: the new
// token reruns this effect, which connects again. One refresh per token avoids a refresh loop.
export const useSocket = (userId?: string) => {
    const token = useAppSelector(s => s.authSlice.accessToken);
    const dispatch = useAppDispatch();
    const refresh = useRefreshToken();
    useEffect(() => {
        if (!userId || !token) {
            socket.disconnect();
            return;
        }
        let refreshed = false;
        let active = true;
        const reconnect = () => {
            if (refreshed) return;
            refreshed = true;
            refresh().then(next => {
                // Same token string: the effect does not rerun, so connect here.
                if (active && next === token) socket.connect();
            }).catch(error => {
                // The session ended (logged out elsewhere, account disabled). A network error keeps the session.
                if (active && isAxiosError(error) && [401, 403].includes(error.response?.status ?? 0))
                    dispatch(authActions.loggedOut());
            });
        };
        const onDisconnect = (reason: Socket.DisconnectReason) => {
            if (reason === 'io server disconnect') reconnect();
        };
        const onConnectError = () => {
            // An active socket retries by itself. An inactive one was refused by the server.
            if (!socket.active) reconnect();
        };
        socket.auth = { token };
        socket.on('disconnect', onDisconnect);
        socket.on('connect_error', onConnectError);
        socket.connect();
        return () => {
            active = false;
            socket.off('disconnect', onDisconnect);
            socket.off('connect_error', onConnectError);
            socket.disconnect();
        };
    }, [userId, token, refresh, dispatch]);
};
