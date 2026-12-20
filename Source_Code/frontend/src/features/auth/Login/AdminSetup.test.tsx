import "@testing-library/jest-dom";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import AdminSetup from "./AdminSetup";

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock("../../../lib/axios/http", () => ({ default: http }));

afterEach(() => { cleanup(); http.get.mockReset(); http.post.mockReset(); });

function Notice() {
    return <p>{(useLocation().state as { notice?: string } | null)?.notice}</p>;
}
const mount = () => render(<MemoryRouter initialEntries={["/admin/setup"]}><Routes>
    <Route path="/admin/setup" element={<AdminSetup />} />
    <Route path="/admin/login" element={<Notice />} />
</Routes></MemoryRouter>);

const fill = (values: Record<string, string>) => Object.entries(values)
    .forEach(([label, value]) => fireEvent.change(screen.getByLabelText(label), { target: { value } }));
const account = {
    "Setup code": "setup-code-0123456789abcdef", Username: "admin", "Full name": "System Admin",
    Email: "admin@example.com", Password: "a long admin phrase", "Confirm password": "a long admin phrase",
};

it("creates the first admin with the setup code and goes to admin sign in", async () => {
    http.get.mockResolvedValue({ data: { open: true } });
    http.post.mockResolvedValue({ data: { status: 201 } });
    mount();
    await screen.findByRole("form", { name: "Create the first admin" });
    fill(account);
    fireEvent.click(screen.getByRole("button", { name: "Create admin account" }));
    expect(await screen.findByText("Admin account created. Sign in to continue.")).toBeVisible();
    expect(http.post).toHaveBeenCalledWith("/auth/admin/setup", {
        setupToken: "setup-code-0123456789abcdef", username: "admin", fullName: "System Admin",
        email: "admin@example.com", password: "a long admin phrase", confirmPassword: "a long admin phrase",
    });
});

it("checks the password before sending and explains a wrong setup code", async () => {
    http.get.mockResolvedValue({ data: { open: true } });
    http.post.mockRejectedValue(Object.assign(new Error("Forbidden"), { isAxiosError: true, response: { status: 403, data: {} } }));
    mount();
    await screen.findByRole("form", { name: "Create the first admin" });
    fill({ ...account, Password: "short", "Confirm password": "short" });
    fireEvent.click(screen.getByRole("button", { name: "Create admin account" }));
    expect(screen.getByRole("alert")).toHaveTextContent("at least 12 characters");
    expect(http.post).not.toHaveBeenCalled();
    fill(account);
    fireEvent.click(screen.getByRole("button", { name: "Create admin account" }));
    expect(await screen.findByText("The setup code is not correct.")).toBeVisible();
});

it("says setup is closed once an admin exists", async () => {
    http.get.mockResolvedValue({ data: { open: false } });
    mount();
    expect(await screen.findByText(/Admin setup is closed/)).toBeVisible();
    expect(screen.queryByRole("form")).not.toBeInTheDocument();
});
