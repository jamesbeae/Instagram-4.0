import axios, { type InternalAxiosRequestConfig } from "axios";
import { currentEventSource } from "../eventSource";

const baseURL = import.meta.env.VITE_REACT_API_URL || "http://localhost:8000/v1/api";
const http = axios.create({
    baseURL,
    headers: {
        "Content-Type": "application/json",
    },
    withCredentials: true,
});
const privateHttp = axios.create({
    baseURL,
    headers: {
        "Content-Type": "application/json",
    },
    withCredentials: true,
});
// 3.5.2.9: tell the API which screen a like, save, comment, follow, view or share came from.
const withEventSource = (config: InternalAxiosRequestConfig) => {
    config.headers.set("X-Event-Source", currentEventSource());
    return config;
};
http.interceptors.request.use(withEventSource);
privateHttp.interceptors.request.use(withEventSource);
export default http;
export { privateHttp };
