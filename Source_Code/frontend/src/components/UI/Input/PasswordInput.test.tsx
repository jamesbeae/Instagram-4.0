import "@testing-library/jest-dom";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import PasswordInput from "./PasswordInput";

afterEach(cleanup);

it("shows and hides the password with the eye button and keeps what was typed", () => {
    const onValue = vi.fn();
    render(<PasswordInput aria-label="Password" getInputValueHandler={onValue} />);
    const field = screen.getByLabelText("Password");
    fireEvent.change(field, { target: { value: "secret123" } });
    expect(field).toHaveAttribute("type", "password");

    fireEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(field).toHaveAttribute("type", "text");
    expect(field).toHaveValue("secret123");
    expect(screen.getByRole("button", { name: "Hide password" })).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(screen.getByRole("button", { name: "Hide password" }));
    expect(field).toHaveAttribute("type", "password");
    expect(onValue).toHaveBeenLastCalledWith("secret123");
});

it("does not submit the form and is off while the field is disabled", () => {
    const submit = vi.fn(event => event.preventDefault());
    render(<form onSubmit={submit}><PasswordInput aria-label="Password" disabled /></form>);
    const toggle = screen.getByRole("button", { name: "Show password" });
    expect(toggle).toBeDisabled();
    expect(toggle).toHaveAttribute("type", "button");
    expect(submit).not.toHaveBeenCalled();
});
