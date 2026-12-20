import { useEffect } from 'react';
import { isAxiosError } from 'axios';
import type { Socket } from 'socket.io-client';
import { useAppDispatch, useAppSelector } from './useStore';
import useRefreshToken from './useRefreshToken';
import { authActions } from '../lib/redux/authSlice';
import { socket } from '../socket/socket';

export const useSocket = (userId?: string) => {
    const token = useAppSelector(s => s.authSlice.accessToken);
    const dispatch = useAppDispatch();
    const refresh = useRefreshToken();
    useEffect(() => {
        if (!userId || !token) {
            socket.disconnect();
            return;
        }

        let active = true;
        let refreshStarted = false;
        let waitingToRetry = false;
        let retryDelay = 1000;
        let retryTimer: ReturnType<typeof setTimeout> | undefined;

        const reconnect = () => {
            if (refreshStarted) return;
            refreshStarted = true;
            refresh().then(next => {
                // A new token reruns the effect. An unchanged token needs an explicit connect.
                if (active && next === token) socket.connect();
            }).catch(error => {
                if (!active) return;
                const status = isAxiosError(error) ? error.response?.status : undefined;
                if (status === 401 || status === 403) {
                    dispatch(authActions.loggedOut());
                } else if (status === undefined || status >= 500) {
                    waitingToRetry = true;
                    // Some connection failures do not trigger an offline/online event.
                    if (navigator.onLine) {
                        retryTimer = setTimeout(() => {
                            retryTimer = undefined;
                            if (navigator.onLine) retryRefresh();
                        }, retryDelay);
                        retryDelay = Math.min(retryDelay * 2, 30000);
                    }
                }
            });
        };
        const retryRefresh = () => {
            if (!waitingToRetry) return;
            clearTimeout(retryTimer);
            retryTimer = undefined;
            waitingToRetry = false;
            refreshStarted = false;
            reconnect();
        };
        const onDisconnect = (reason: Socket.DisconnectReason) => {
            if (reason === 'io server disconnect') reconnect();
        };
        const onConnectError = () => {
            // Socket.IO retries transport failures. A refused handshake needs a fresh token.
            if (!socket.active) reconnect();
        };

        socket.auth = { token };
        socket.on('disconnect', onDisconnect);
        socket.on('connect_error', onConnectError);
        window.addEventListener('online', retryRefresh);
        socket.connect();
        return () => {
            active = false;
            clearTimeout(retryTimer);
            window.removeEventListener('online', retryRefresh);
            socket.off('disconnect', onDisconnect);
            socket.off('connect_error', onConnectError);
            socket.disconnect();
        };
    }, [userId, token, refresh, dispatch]);
};
