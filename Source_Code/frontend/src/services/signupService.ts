import axios from "axios";
import http from "../lib/axios/http";
import { z } from "zod";

const signUpDataSchema = z.object({
    email: z.string().email({
        message: "Invalid email address",
    }),
    fullName: z.string().min(3, {
        message: "Full name must be at least 3 characters",
    }),
    username: z.string().min(3, {
        message: "Username must be at least 3 characters",
    }),
    password: z.string().regex(/^[a-zA-Z0-9]{8,30}$/, {
        message:
            "Password must be 8 to 30 letters or digits",
    }),
    confirmPassword: z.string().min(1, {
        message: "Confirm your password",
    }),
}).refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
});

export type SignupData = z.infer<typeof signUpDataSchema>;

export const validateSignUpData = (data: SignupData) => {
    return signUpDataSchema.safeParse(data);
};

export const signUp = async (data: SignupData) => {
    try {
        const response = await http.post("/auth/register", data);

        return {
            success: true as const,
            data: response.data,
        };
    } catch (error) {
        if (axios.isAxiosError(error)) {
            return {
                success: false as const,
                status: error.response?.status,
                message:
                    error.response?.data?.message ||
                    "Unable to create the account",
            };
        }

        return {
            success: false as const,
            message: "Unable to reach the server",
        };
    }
};
