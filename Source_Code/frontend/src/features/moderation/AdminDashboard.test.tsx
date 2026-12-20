import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import AdminDashboard from "./AdminDashboard";

const http = { get: vi.fn(), patch: vi.fn() };
vi.mock("../../hooks/usePrivateHttp", () => ({ default: () => http }));

afterEach(() => {
    cleanup();
    http.get.mockReset();
    http.patch.mockReset();
});

it("opens reported content, pages through filtered results and retains filters after moderation", async () => {
    const post = { _id: "post-1", caption: "Reported item", hidden: false, kind: "POST", userId: { username: "owner" }, photoVideo: [] };
    http.get.mockImplementation(async (endpoint, { params }) => {
        if (endpoint === "/admin/stats") return { data: {
            users: 12, activeUsers: 11, disabledUsers: 1, posts: 7, stories: 5, reels: 1,
            openReports: 1, resolvedReports: 0, follows: 2, likes: 5, comments: 4, saves: 1,
            behaviorEvents: 130,
        } };
        if (endpoint === "/admin/reports") return { data: { reports: [{ id: "report-1", postId: post._id, status: "pending", reason: "KHAC", description: "Reported for review", createdAt: "2026-11-25T00:00:00Z" }] } };
        if (endpoint === "/admin/content") return { data: { postsList: [post], pagination: { page: params.page, totalPages: 2, total: 2 } } };
        throw new Error("Unexpected API call");
    });
    http.patch.mockImplementation(async () => { post.hidden = true; return { data: {} }; });
    const store = configureStore({ reducer: { authSlice: () => ({ userInfo: { _id: "admin", username: "admin" } }) } });
    render(<Provider store={store}><MemoryRouter><AdminDashboard /></MemoryRouter></Provider>);

    const featured = within(await screen.findByRole("region", { name: "Key metrics" }));
    for (const [label, value] of [["Total accounts", "12"], ["Posts", "7"], ["Open reports", "1"]]) {
        expect(featured.getByText(label).nextElementSibling).toHaveTextContent(value);
    }
    expect(screen.queryByText("Messages")).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("combobox", { name: "Category" }), { target: { value: "reports" } });
    const applyFilters = screen.getByRole("button", { name: "Apply filters" });
    expect(applyFilters).toHaveClass("ui-button-primary");
    expect(screen.getByRole("button", { name: "Clear" })).not.toHaveClass("ui-button-primary");
    fireEvent.click(applyFilters);
    expect(await screen.findByText("Resolved")).toBeVisible();
    expect(screen.queryByRole("region", { name: "Key metrics" })).not.toBeInTheDocument();
    expect(screen.queryByText("Total accounts")).not.toBeInTheDocument();
    expect(http.get).toHaveBeenLastCalledWith("/admin/stats", expect.objectContaining({ params: { category: "reports" } }));
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(await screen.findByRole("region", { name: "Key metrics" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Reports" }));
    expect(await screen.findByText("Reported for review")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "View content" }));
    expect(within(await screen.findByRole("article", { name: "Selected content" })).getByText("Reported item")).toBeVisible();
    expect(screen.getByRole("searchbox")).toHaveValue("post-1");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(http.get).toHaveBeenLastCalledWith("/admin/content", expect.objectContaining({ params: { q: "post-1", page: 2, kind: "all", status: "all" } })));
    const decisionNote = await screen.findByLabelText("Decision note");
    fireEvent.change(decisionNote, { target: { value: "Reviewed the content" } });
    fireEvent.click(screen.getByRole("button", { name: "Hide content" }));
    expect(await screen.findByRole("button", { name: "Restore visibility" })).toBeVisible();
    expect(screen.getByText("Page 2 of 2")).toBeVisible();
    expect(http.patch).toHaveBeenCalledWith("/admin/content/post-1/moderate", { action: "hide", resolution: "Reviewed the content" });
    expect(http.get).toHaveBeenLastCalledWith("/admin/content", expect.objectContaining({ params: { q: "post-1", page: 2, kind: "all", status: "all" } }));
});

// 3.6.15: content is listed on the left; choosing an item shows its details and decision on the right.
it("selects content from the moderation list to review it", async () => {
    const posts = [
        { _id: "post-a", caption: "First item", hidden: false, kind: "POST", userId: { username: "alice" }, photoVideo: [] },
        { _id: "post-b", caption: "Second item", hidden: true, kind: "REEL", userId: { username: "bob" }, photoVideo: [] },
    ];
    http.get.mockImplementation(async endpoint => {
        if (endpoint === "/admin/stats") return { data: { users: 0, activeUsers: 0, disabledUsers: 0, posts: 0, stories: 0, reels: 0, openReports: 0, resolvedReports: 0, follows: 0, likes: 0, comments: 0, saves: 0, behaviorEvents: 0 } };
        if (endpoint === "/admin/content") return { data: { postsList: posts, pagination: { page: 1, totalPages: 1, total: 2 } } };
        throw new Error("Unexpected API call");
    });
    const store = configureStore({ reducer: { authSlice: () => ({ userInfo: { _id: "admin", username: "admin" } }) } });
    render(<Provider store={store}><MemoryRouter><AdminDashboard /></MemoryRouter></Provider>);
    fireEvent.click(await screen.findByRole("button", { name: "Content" }));
    const detail = await screen.findByRole("article", { name: "Selected content" });
    expect(within(detail).getByRole("heading", { name: "alice" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /bob/ }));
    const chosen = screen.getByRole("article", { name: "Selected content" });
    expect(within(chosen).getByRole("heading", { name: "bob" })).toBeVisible();
    expect(within(chosen).getByRole("button", { name: "Restore visibility" })).toBeVisible();
    expect(within(chosen).getByRole("button", { name: "Cancel" })).toBeVisible();
});
it("shows the stored conclusion of a resolved report without decision buttons", async () => {
    http.get.mockImplementation(async endpoint => {
        if (endpoint === "/admin/stats") return { data: { openReports: 0, resolvedReports: 1 } };
        if (endpoint === "/admin/reports") return { data: { reports: [{
            id: "report-2", targetUserId: "someone", status: "resolved", reason: "SPAM", description: "Spam account", createdAt: "2026-11-25T00:00:00Z",
            resolution: { decision: "no_violation", actionTaken: "none", resolutionReason: "Checked: not spam.", resolvedAt: "2026-11-26T00:00:00Z", reviewer: { username: "moderator" } },
        }] } };
        throw new Error("Unexpected API call");
    });
    const store = configureStore({ reducer: { authSlice: () => ({ userInfo: { _id: "admin", username: "admin" } }) } });
    render(<Provider store={store}><MemoryRouter><AdminDashboard /></MemoryRouter></Provider>);
    await screen.findByRole("region", { name: "Key metrics" });
    fireEvent.click(screen.getByRole("button", { name: "Reports" }));
    fireEvent.change(await screen.findByRole("combobox", { name: "Status" }), { target: { value: "resolved" } });
    expect(await screen.findByText("Spam account")).toBeVisible();
    expect(screen.getByText("No violation")).toBeVisible();
    expect(screen.getByText("moderator: Checked: not spam.")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Save result" })).not.toBeInTheDocument();
});

it("concludes the selected report with a conclusion, a matching action and a note", async () => {
    const reports = [
        { id: "report-3", postId: "post-3", status: "pending", reason: "SPAM", createdAt: "2026-12-12T00:00:00Z", reporter: { username: "minh" }, post: { content: "Buy now", user: { username: "seller" } } },
        { id: "report-4", targetUserId: "user-4", status: "pending", reason: "MAO_DANH", description: "Uses my photos", createdAt: "2026-12-11T00:00:00Z", reporter: { username: "lan" }, targetUser: { username: "fake.lan" } },
    ];
    http.get.mockImplementation(async endpoint => endpoint === "/admin/reports" ? { data: { reports: [...reports] } } : { data: { openReports: 2 } });
    http.patch.mockImplementation(async url => { reports.find(item => url.endsWith(item.id))!.status = "resolved"; return { data: {} }; });
    const store = configureStore({ reducer: { authSlice: () => ({ userInfo: { _id: "admin", username: "admin" } }) } });
    render(<Provider store={store}><MemoryRouter><AdminDashboard /></MemoryRouter></Provider>);
    await screen.findByRole("region", { name: "Key metrics" });
    fireEvent.click(screen.getByRole("button", { name: "Reports" }));
    const details = () => within(screen.getByRole("region", { name: "Report details" }));
    expect(await screen.findByText("seller: Buy now")).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: /Impersonation/ }));
    for (const value of ["lan", "fake.lan", "Uses my photos"]) expect(details().getByText(value)).toBeVisible();
    const save = () => details().getByRole("button", { name: "Save result" });
    const conclude = (value: string) => fireEvent.change(details().getByRole("combobox", { name: "Conclusion" }), { target: { value } });
    const action = () => details().getByRole("combobox", { name: "Action" });
    fireEvent.change(details().getByLabelText("Resolution note"), { target: { value: "Verified impersonation" } });
    expect(action()).toBeDisabled();
    conclude("violation");
    expect(save()).toBeDisabled();
    expect(within(action()).queryByRole("option", { name: "Hide content" })).not.toBeInTheDocument();
    fireEvent.click(details().getByRole("button", { name: "Cancel" }));
    expect(details().getByLabelText("Resolution note")).toHaveValue("");
    expect(http.patch).not.toHaveBeenCalled();

    conclude("violation");
    fireEvent.change(action(), { target: { value: "disable-user" } });
    fireEvent.change(details().getByLabelText("Resolution note"), { target: { value: "Verified impersonation" } });
    fireEvent.click(save());
    expect(await screen.findByText("Reported account disabled.")).toBeVisible();
    expect(http.patch).toHaveBeenCalledWith("/admin/reports/report-4", { action: "disable-user", resolution: "Verified impersonation" });

    await waitFor(() => expect(screen.queryByRole("button", { name: /Impersonation/ })).not.toBeInTheDocument());
    await waitFor(() => expect(details().getByText("seller: Buy now")).toBeVisible());
    conclude("none");
    expect(action()).toHaveValue("dismiss");
    fireEvent.change(details().getByLabelText("Resolution note"), { target: { value: "Not spam at all" } });
    await waitFor(() => expect(save()).toBeEnabled());
    fireEvent.click(save());
    await waitFor(() => expect(http.patch).toHaveBeenLastCalledWith("/admin/reports/report-3", { action: "dismiss", resolution: "Not spam at all" }));
});

it("changes an account only with a reason and sends just the changed fields", async () => {
    const users = [
        { _id: "admin", username: "admin", fullName: "Admin", email: "admin@example.com", role: "admin", disabled: false },
        { _id: "user-1", username: "minh", fullName: "Minh", email: "minh@example.com", role: "user", disabled: false },
    ];
    http.get.mockImplementation(async endpoint => endpoint === "/admin/users" ? { data: { users: users.map(user => ({ ...user })) } } : { data: { users: 2 } });
    http.patch.mockImplementation(async () => { users[1].disabled = true; return { data: {} }; });
    const store = configureStore({ reducer: { authSlice: () => ({ userInfo: { _id: "admin", username: "admin" } }) } });
    render(<Provider store={store}><MemoryRouter><AdminDashboard /></MemoryRouter></Provider>);
    await screen.findByRole("region", { name: "Key metrics" });
    fireEvent.click(screen.getByRole("button", { name: "Accounts" }));
    const details = () => within(screen.getByRole("region", { name: "Selected account" }));
    expect(await screen.findByText("Your account · Admin")).toBeVisible();

    fireEvent.change(screen.getByRole("searchbox", { name: "Search accounts" }), { target: { value: "minh@example" } });
    await waitFor(() => expect(details().getByText("minh@example.com")).toBeVisible());
    const save = () => details().getByRole("button", { name: "Save changes" });
    fireEvent.change(details().getByLabelText("Reason for change"), { target: { value: "Repeated spam" } });
    expect(save()).toBeDisabled();
    fireEvent.change(details().getByRole("combobox", { name: "Status" }), { target: { value: "disabled" } });
    expect(save()).toBeEnabled();
    fireEvent.click(details().getByRole("button", { name: "Cancel" }));
    expect(details().getByRole("combobox", { name: "Status" })).toHaveValue("active");

    fireEvent.change(details().getByRole("combobox", { name: "Status" }), { target: { value: "disabled" } });
    expect(save()).toBeDisabled();
    fireEvent.change(details().getByLabelText("Reason for change"), { target: { value: " Repeated spam " } });
    fireEvent.click(save());
    expect(await screen.findByText("Account updated.")).toBeVisible();
    expect(http.patch).toHaveBeenCalledWith("/admin/users/user-1", { disabled: true, reason: "Repeated spam" });
    await waitFor(() => expect(details().getByRole("combobox", { name: "Status" })).toHaveValue("disabled"));
});

it.each([true, false])("loads the reported account by ID without selecting a different account (exists: %s)", async exists => {
    const target = { _id: "target", username: "target", fullName: "Reported User", email: "target@example.com", role: "user", disabled: true };
    const unrelated = { ...target, _id: "other", email: "other@example.com" };
    http.get.mockImplementation(async (endpoint, { params }) => {
        if (endpoint === "/admin/stats") return { data: {} };
        if (endpoint === "/admin/reports") return { data: { reports: [{
            id: "report-target", targetUserId: target._id, status: "pending", reason: "SPAM",
            description: "Reported user", createdAt: "2026-12-20T00:00:00Z",
        }] } };
        if (endpoint === "/admin/users") {
            if (params?.id === target._id) return { data: { users: exists ? [target] : [unrelated] } };
            return { data: { users: [unrelated] } };
        }
        throw new Error("Unexpected API call");
    });
    const store = configureStore({ reducer: { authSlice: () => ({ userInfo: { _id: "admin", username: "admin" } }) } });
    render(<Provider store={store}><MemoryRouter><AdminDashboard /></MemoryRouter></Provider>);
    fireEvent.click(screen.getByRole("button", { name: "Reports" }));
    fireEvent.click(await screen.findByRole("button", { name: "View account" }));
    if (exists) {
        const detail = within(await screen.findByRole("region", { name: "Selected account" }));
        expect(detail.getByText("target@example.com")).toBeVisible();
        expect(detail.getByRole("combobox", { name: "Status" })).toHaveValue("disabled");
    } else {
        expect(await screen.findByText("Reported account not found.")).toBeVisible();
        expect(screen.queryByRole("region", { name: "Selected account" })).not.toBeInTheDocument();
    }
    expect(http.get).toHaveBeenCalledWith("/admin/users", expect.objectContaining({ params: { id: "target" } }));
    fireEvent.click(screen.getByRole("button", { name: "Show all accounts" }));
    expect(within(await screen.findByRole("region", { name: "Selected account" })).getByText("other@example.com")).toBeVisible();
});
