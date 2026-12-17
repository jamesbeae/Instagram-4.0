import axios from "axios";
import { z } from "zod";
import http from "../lib/axios/http";

// Login with Facebook.
// Backend PostgreSQL hiện chưa hỗ trợ chức năng này.
const loginWithFacebook = async (data: { accessToken?: string }) => {
    try {
        const response = await http.post("/auth/login-with-facebook", {
            accessToken: data.accessToken,
        });

        return {
            success: true as const,
            data: response.data,
        };
    } catch (error) {
        if (axios.isAxiosError(error)) {
            return {
                success: false as const,
                message:
                    error.response?.data?.message ||
                    "Facebook Login is not supported yet",
            };
        }

        return {
            success: false as const,
            message: "Unable to reach the server",
        };
    }
};

// Kiểm tra dữ liệu đăng nhập ở frontend.
const loginDataSchema = z.object({
    email: z.string().email({ message: "Invalid email address" }),
    password: z.string().min(1, {
        message: "Enter your password",
    }),
});

type LoginData = z.infer<typeof loginDataSchema>;

const validateLoginData = (data: LoginData) => {
    return loginDataSchema.safeParse(data);
};

// Gọi API đăng nhập.
const login = async (data: LoginData, endpoint = "/auth/login") => {
    try {
        const response = await http.post(endpoint, data);

        return {
            success: true as const,
            data: response.data,
        };
    } catch (error) {
        if (axios.isAxiosError(error)) {
            const message = error.response?.data?.message;

            if (message === "email") {
                return {
                    success: false as const,
                    message: "No account uses this email",
                };
            }

            if (message === "password") {
                return {
                    success: false as const,
                    message: "Incorrect password",
                };
            }

            return {
                success: false as const,
                message: message || "Log in failed",
            };
        }

        return {
            success: false as const,
            message: "Unable to reach the server",
        };
    }
};

const loginService = {
    loginWithFacebook,
    validateLoginData,
    login,
    loginAdmin: (data: LoginData) => login(data, "/auth/admin/login"),
};

export default loginService;
