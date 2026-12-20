import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import ReportPostDialog from "./ReportPostDialog";

const http = { post: vi.fn() };
vi.mock("../../hooks/usePrivateHttp", () => ({ default: () => http }));

beforeAll(() => {
    HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    HTMLDialogElement.prototype.close = function () { this.open = false; };
});
beforeEach(() => http.post.mockReset());
afterEach(cleanup);

function open(props: { postId?: string; targetUserId?: string; subject: string }) {
    const onSubmitted = vi.fn();
    render(<MemoryRouter><ReportPostDialog {...props} onClose={vi.fn()} onSubmitted={onSubmitted} /></MemoryRouter>);
    return onSubmitted;
}

it("shows the reported post and needs a reason, while the description stays optional", async () => {
    http.post.mockResolvedValue({ data: {} });
    const onSubmitted = open({ postId: "post-1", subject: "@owner: Holiday" });
    expect(screen.getByRole("region", { name: "Reported item" })).toHaveTextContent("Reported post@owner: Holiday");
    const submit = screen.getByRole("button", { name: "Submit report" });
    fireEvent.change(screen.getByLabelText("Additional details (optional)"), { target: { value: "Only details" } });
    expect(submit).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Additional details (optional)"), { target: { value: "" } });
    fireEvent.change(screen.getByRole("combobox", { name: "Reason" }), { target: { value: "SPAM" } });
    fireEvent.click(submit);
    await waitFor(() => expect(onSubmitted).toHaveBeenCalledWith(false));
    expect(http.post).toHaveBeenCalledWith("/reports", expect.objectContaining({ postId: "post-1", reason: "SPAM", description: "" }));
});

it("sends the chosen reason and the description for an account and reports duplicates", async () => {
    http.post.mockResolvedValue({ data: { duplicate: true } });
    const onSubmitted = open({ targetUserId: "user-1", subject: "@someone" });
    fireEvent.change(screen.getByRole("combobox", { name: "Reason" }), { target: { value: "MAO_DANH" } });
    fireEvent.change(screen.getByLabelText("Additional details (optional)"), { target: { value: " Uses my photos " } });
    fireEvent.click(screen.getByRole("button", { name: "Submit report" }));
    await waitFor(() => expect(onSubmitted).toHaveBeenCalledWith(true));
    expect(http.post).toHaveBeenCalledWith("/reports", expect.objectContaining({ targetUserId: "user-1", reason: "MAO_DANH", description: "Uses my photos" }));
});
