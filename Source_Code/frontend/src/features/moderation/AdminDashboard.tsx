import SystemGlyph from "../../shared/UI/Icons/SystemGlyph";
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { isAxiosError, type AxiosInstance } from "axios";
import { faArrowRightFromBracket, faChartColumn, faFlag, faImages, faListCheck, faShieldHalved, faUsers } from "@fortawesome/free-solid-svg-icons";
import { useConfirmDiscard, useUnsavedChanges } from "../../shared/UnsavedChanges";
import Avatar from "../../shared/UI/Avatar/Avatar";
import Button from "../../shared/UI/Button/Button";
import Card from "../../shared/UI/Card";
import Input from "../../shared/UI/Input/Input";
import Loading from "../../shared/UI/Loading";
import SelectField from "../../shared/UI/SelectField";
import usePrivateHttp from "../../hooks/usePrivateHttp";
import { useAppDispatch, useAppSelector } from "../../hooks/useStore";
import { authActions } from "../../lib/redux/authSlice";
import type { Post } from "../../models/Post";
import { logout } from "../../services/logoutService";
import { reportReasonLabel } from "../../utils/reportReasons";
import "./AdminDashboard.css";

const sections = [
    { id: "overview", title: "Overview", icon: faChartColumn },
    { id: "reports", title: "Reports", icon: faFlag },
    { id: "content", title: "Content", icon: faImages },
    { id: "accounts", title: "Accounts", icon: faUsers },
    { id: "activity", title: "Activity log", icon: faListCheck },
] as const;
type Section = typeof sections[number]["id"];
const metrics = [
    { id: "accounts", title: "Accounts", icon: faUsers, items: [["users", "Total accounts"], ["activeUsers", "Active"], ["disabledUsers", "Disabled"]] },
    { id: "content", title: "Content", icon: faImages, items: [["posts", "Posts"], ["stories", "Stories"], ["reels", "Reels"]] },
    { id: "reports", title: "Reports", icon: faFlag, items: [["openReports", "Open"], ["resolvedReports", "Resolved"]] },
    { id: "interactions", title: "Interactions", icon: faChartColumn, items: [["follows", "Follows"], ["likes", "Likes"], ["comments", "Comments"], ["saves", "Saves"], ["behaviorEvents", "Behavior events"]] },
] as const;
const featuredMetrics = [
    { key: "users", label: "Total accounts", icon: faUsers },
    { key: "posts", label: "Posts", icon: faImages },
    { key: "openReports", label: "Open reports", icon: faFlag },
] as const;
const defaultStats = { from: "", to: "", category: "all" };
const defaultContent = { q: "", kind: "all", status: "all", page: 1 };
const roleOptions = ["user", "creator", "admin"].map(value => ({ value, label: value[0].toUpperCase() + value.slice(1) }));
const kindOptions = [{ value: "all", label: "All types" }, ...["POST", "STORY", "REEL"].map(value => ({ value, label: value[0] + value.slice(1).toLowerCase() }))];
const visibilityOptions = ["all", "visible", "hidden"].map(value => ({ value, label: value === "all" ? "Any status" : value[0].toUpperCase() + value.slice(1) }));
type Stats = Record<typeof metrics[number]["items"][number][0], number>;
type ReportResolution = { decision: string; actionTaken: string; resolutionReason: string; resolvedAt: string; reviewer?: { username: string } | null };
type Report = {
    id: string; reason: string; description?: string | null; status: string; postId?: string; targetUserId?: string; createdAt: string; resolution?: ReportResolution | null;
    reporter?: { username: string } | null; targetUser?: { username: string } | null; post?: { content?: string | null; user?: { username: string } | null } | null;
};
type Verdict = { conclusion: string; action: string };
const emptyVerdict: Verdict = { conclusion: "", action: "" };
const resultMessages: Record<string, string> = { dismiss: "Report dismissed.", "hide-post": "Reported content hidden.", "disable-user": "Reported account disabled." };
const PENDING_REPORT = "pending";
type Account = { _id: string; username: string; fullName: string; email?: string; avatar?: string; role: string; disabled: boolean };
type AccountDraft = { role: string; status: string };
const storedAccount = (account: Account): AccountDraft => ({ role: account.role, status: account.disabled ? "disabled" : "active" });
type AdminPost = Post & { hidden: boolean };
type Activity = { id: string; action: string; admin?: { username: string }; adminId: string; targetUser?: { username: string }; targetUserId?: string; reportId?: string; createdAt: string; details?: { resolution?: string; decision?: string; postId?: string; role?: string; disabled?: boolean; reason?: string } };

const numberFormat = new Intl.NumberFormat();

function OverviewMetrics({ stats, category }: { stats: Stats; category: string }) {
    const groups = metrics.filter(group => category === "all" || category === group.id);

    return (
        <>
            {category === "all" && (
                <section className="admin-overview-summary" aria-label="Key metrics">
                    {featuredMetrics.map(({ key, label, icon }) => (
                        <Card key={key} className="admin-panel admin-overview-kpi">
                            <span className="admin-overview-icon"><SystemGlyph icon={icon} aria-hidden="true" /></span>
                            <dl>
                                <dt>{label}</dt>
                                <dd>{numberFormat.format(stats[key])}</dd>
                            </dl>
                        </Card>
                    ))}
                </section>
            )}
            <div className="admin-overview-grid" data-filtered={category !== "all"}>
                {groups.map(group => (
                    <Card as="section" key={group.id} className="admin-panel admin-overview-group">
                        <h2><SystemGlyph icon={group.icon} aria-hidden="true" />{group.title}</h2>
                        <dl className="admin-metrics">
                            {group.items.map(([key, label]) => (
                                <div key={key}><dt>{label}</dt><dd>{numberFormat.format(stats[key])}</dd></div>
                            ))}
                        </dl>
                    </Card>
                ))}
            </div>
        </>
    );
}

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
const actionNames: Record<string, string> = {
    RESOLVE_REPORT: "Resolved report", MODERATE_CONTENT: "Moderated content", UPDATE_USER: "Updated account", BOOTSTRAP_ADMIN: "Created first admin",
    dismiss: "Dismissed", "hide-post": "Content hidden", "disable-user": "Account disabled", hide: "Hidden", keep: "Kept visible",
    pending: "Open", resolved: "Resolved", duplicate: "Duplicate",
    none: "No violation", hide_content: "Content hidden", lock_account: "Account disabled",
};
const showAction = (value: string) => actionNames[value] ?? value.replace(/_/g, " ");
function errorMessage(error: unknown, fallback: string) {
    return isAxiosError<{ message?: string }>(error) ? error.response?.data?.message || fallback : fallback;
}

function ReportDetails({ report, onViewContent, onViewAccount, children }: { report: Report; onViewContent: (id: string) => void; onViewAccount: (id: string) => void; children: ReactNode }) {
    const excerpt = report.post?.content?.trim();
    return <section className="admin-report-detail" aria-label="Report details">
        <h3>Report details</h3>
        <dl>
            <div><dt>Reporter</dt><dd>{report.reporter?.username || "Unknown account"}</dd></div>
            <div><dt>{report.postId ? "Reported post" : "Reported account"}</dt>
                <dd>{report.postId ? [report.post?.user?.username, excerpt].filter(Boolean).join(": ") || report.postId : report.targetUser?.username || report.targetUserId}</dd></div>
            <div><dt>Reason</dt><dd>{reportReasonLabel(report.reason)}</dd></div>
            {report.description && <div><dt>Description</dt><dd>{report.description}</dd></div>}
        </dl>
        <div className="admin-row-actions">
            {report.postId && <Button className="admin-button" onClick={() => onViewContent(report.postId!)}>View content</Button>}
            {report.targetUserId && <Button className="admin-button" onClick={() => onViewAccount(report.targetUserId!)}>View account</Button>}
        </div>
        {report.status !== PENDING_REPORT && <div className="admin-report-result">
            <span className="admin-chip" data-state="resolved">{showAction(report.resolution?.actionTaken ?? report.status)}</span>
            {report.resolution && <p className="admin-caption">
                {report.resolution.reviewer?.username ? `${report.resolution.reviewer.username}: ` : ""}{report.resolution.resolutionReason}
            </p>}
        </div>}
        {children}
    </section>;
}

function useAdminQuery<T>(http: AxiosInstance, endpoint: string, active: boolean, revision: number, params?: object) {
    const [result, setResult] = useState<{ params?: object; data?: T; pending: boolean; error: string }>({ pending: true, error: "" });
    useEffect(() => {
        if (!active) return;
        const controller = new AbortController();
        setResult(previous => ({ params, data: previous.params === params ? previous.data : undefined, pending: true, error: "" }));
        void http.get<T>(endpoint, { params, signal: controller.signal }).then(response => {
            if (!controller.signal.aborted) setResult({ params, data: response.data, pending: false, error: "" });
        }).catch(reason => {
            if (!controller.signal.aborted) setResult(previous => ({ ...previous, pending: false, error: errorMessage(reason, "Unable to load this section.") }));
        });
        return () => controller.abort();
    }, [active, endpoint, http, params, revision]);
    return result.params === params ? result : { data: undefined, pending: true, error: "" };
}

export default function AdminDashboard() {
    const http = usePrivateHttp();
    const [section, setSection] = useState<Section>("overview");
    const [revision, setRevision] = useState(0);
    const [statsDraft, setStatsDraft] = useState(defaultStats);
    const [statsFilters, setStatsFilters] = useState(defaultStats);
    const [contentDraft, setContentDraft] = useState(defaultContent);
    const [contentFilters, setContentFilters] = useState(defaultContent);
    const [reportFilter, setReportFilter] = useState("open");
    const [accountQuery, setAccountQuery] = useState("");
    const [reportedAccountId, setReportedAccountId] = useState("");
    const [notes, setNotes] = useState<Record<string, string>>({});
    const [verdicts, setVerdicts] = useState<Record<string, Verdict>>({});
    const [selectedReportId, setSelectedReportId] = useState("");
    const [selectedContentId, setSelectedContentId] = useState("");
    const [accountDrafts, setAccountDrafts] = useState<Record<string, AccountDraft | undefined>>({});
    const [selectedAccountId, setSelectedAccountId] = useState("");
    const [busy, setBusy] = useState("");
    const [feedback, setFeedback] = useState<{ text: string; error?: boolean }>();
    const mainRef = useRef<HTMLElement>(null);
    const statsParams = useMemo(() => ({
        category: statsFilters.category, ...(statsFilters.from && { from: statsFilters.from }), ...(statsFilters.to && { to: statsFilters.to }),
    }), [statsFilters]);
    const stats = useAdminQuery<Stats>(http, "/admin/stats", section === "overview", revision, statsParams);
    const reports = useAdminQuery<{ reports: Report[] }>(http, "/admin/reports", section === "reports", revision);
    const content = useAdminQuery<{ postsList: AdminPost[]; pagination: { page: number; totalPages: number; total: number } }>(http, "/admin/content", section === "content", revision, contentFilters);
    const accountParams = useMemo(() => reportedAccountId ? { id: reportedAccountId } : undefined, [reportedAccountId]);
    const accounts = useAdminQuery<{ users: Account[] }>(http, "/admin/users", section === "accounts", revision, accountParams);
    const activity = useAdminQuery<{ actions: Activity[] }>(http, "/admin/actions", section === "activity", revision);
    const requests = { overview: stats, reports, content, accounts, activity };
    const current = requests[section];
    const user = useAppSelector(state => state.authSlice.userInfo);
    const dispatch = useAppDispatch();
    const navigate = useNavigate();
    const confirmDiscard = useConfirmDiscard();
    useUnsavedChanges(Object.values(notes).some(note => Boolean(note.trim())) || Object.values(verdicts).some(item => Boolean(item.conclusion)) || Object.values(accountDrafts).some(Boolean),
        () => { setNotes({}); setVerdicts({}); setAccountDrafts({}); });

    useEffect(() => { if (mainRef.current) mainRef.current.scrollTop = 0; }, [section]);

    async function update(id: string, url: string, payload: object, message: string) {
        if (busy) return;
        setBusy(id);
        setFeedback(undefined);
        try {
            await http.patch(url, payload);
            clearDecision(id);
            setRevision(value => value + 1);
            setFeedback({ text: message });
        } catch (error) {
            setFeedback({ text: errorMessage(error, "Unable to complete this action."), error: true });
        } finally {
            setBusy("");
        }
    }

    async function signOut() {
        const result = await logout(http);
        if (!result.success) {
            setFeedback({ text: result.message, error: true });
            return;
        }
        dispatch(authActions.loggedOut());
        navigate("/admin/login", { replace: true });
    }

    function viewReportedContent(id: string) {
        const next = { ...defaultContent, q: id };
        setContentDraft(next);
        setContentFilters(next);
        setFeedback(undefined);
        setSection("content");
    }

    // The reported account opens in Account management: administrators stay in the admin area (report 2.1).
    function viewReportedAccount(id: string) {
        setAccountQuery("");
        setReportedAccountId(id);
        setSelectedAccountId(id);
        setFeedback(undefined);
        setSection("accounts");
    }

    function clearDecision(id: string) {
        setNotes(previous => ({ ...previous, [id]: "" }));
        setVerdicts(previous => ({ ...previous, [id]: emptyVerdict }));
        setAccountDrafts(previous => ({ ...previous, [id]: undefined }));
    }

    // Only the fields that differ from the stored account are sent.
    function accountChanges(account: Account) {
        const draft = accountDrafts[account._id];
        const stored = storedAccount(account);
        if (!draft || (draft.role === stored.role && draft.status === stored.status)) return null;
        return { ...(draft.role !== stored.role && { role: draft.role }), ...(draft.status !== stored.status && { disabled: draft.status === "disabled" }) };
    }

    function saveAccount(account: Account) {
        const changes = accountChanges(account);
        if (changes && canDecide(account._id))
            void update(account._id, `/admin/users/${account._id}`, { ...changes, reason: notes[account._id].trim() }, "Account updated.");
    }

    function saveResolution(report: Report) {
        const { action } = verdicts[report.id] ?? emptyVerdict;
        if (action && canDecide(report.id)) decision(report.id, action, `/admin/reports/${report.id}`, resultMessages[action]);
    }

    function decision(id: string, action: string, url: string, message: string) {
        void update(id, url, { action, resolution: notes[id]?.trim() }, message);
    }

    function decisionNote(id: string, label: string) {
        return <label className="admin-field">{label}
            <textarea className="admin-input" value={notes[id] || ""} maxLength={1000} rows={2}
                placeholder="At least 5 characters" disabled={busy === id}
                onChange={event => setNotes(previous => ({ ...previous, [id]: event.target.value }))} />
        </label>;
    }

    function toolbar(submit: (event: FormEvent<HTMLFormElement>) => void, children: ReactNode) {
        return <form className="admin-toolbar" onSubmit={submit}>{children}</form>;
    }

    const canDecide = (id: string) => !busy && !current.pending && (notes[id] || "").trim().length >= 5;
    const visibleReports = reports.data?.reports.filter(item => reportFilter === "all" || (reportFilter === "open" ? item.status === PENDING_REPORT : item.status !== PENDING_REPORT)) ?? [];
    const selectedReport = visibleReports.find(item => item.id === selectedReportId) ?? visibleReports[0];
    const verdict = verdicts[selectedReport?.id] ?? emptyVerdict;
    const visibleAccounts = accounts.data?.users.filter(item => `${item.username} ${item.fullName} ${item.email ?? ""}`.toLowerCase().includes(accountQuery.trim().toLowerCase())) ?? [];
    const selectedAccount = reportedAccountId
        ? visibleAccounts.find(item => item._id === reportedAccountId)
        : visibleAccounts.find(item => item._id === selectedAccountId) ?? visibleAccounts[0];
    const accountDraft = selectedAccount && (accountDrafts[selectedAccount._id] ?? storedAccount(selectedAccount));
    const pagination = content.data?.pagination;
    // 3.6.15: the list on the left selects the item whose details and decision are shown on the right.
    const contentList = content.data?.postsList ?? [];
    const selectedContent = contentList.find(item => item._id === selectedContentId) ?? contentList[0];
    const currentTitle = sections.find(item => item.id === section)?.title;

    return (
        <div className="admin-dashboard">
            <aside className="admin-sidebar" aria-label="Admin workspace">
                <div className="admin-brand"><span className="admin-brand-icon"><SystemGlyph icon={faShieldHalved} /></span><strong>Administration</strong></div>
                <nav className="admin-nav" aria-label="Admin sections">
                    {sections.map(item => <Button key={item.id} className="admin-nav-item" aria-current={section === item.id ? "page" : undefined}
                        onClick={() => { setSection(item.id); setFeedback(undefined); }}>
                        <SystemGlyph icon={item.icon} aria-hidden="true" />{item.title}
                    </Button>)}
                </nav>
                <div className="admin-sidebar-footer">
                    <Button className="admin-nav-item" onClick={() => confirmDiscard(() => void signOut())}>
                        <SystemGlyph icon={faArrowRightFromBracket} aria-hidden="true" />Log out
                    </Button>
                </div>
            </aside>

            <main ref={mainRef} className="admin-main">
                <header className="admin-header">
                    <h1>{currentTitle}</h1>
                    <div className="admin-identity">
                        <Avatar className="h-9 w-9 shrink-0" avatarUrl={user?.avatar} username={user?.username} />
                        <span><strong>{user?.username || "Admin"}</strong><small>Administrator</small></span>
                    </div>
                </header>
                {feedback && <p className="admin-feedback" role={feedback.error ? "alert" : "status"} data-error={Boolean(feedback.error)}>{feedback.text}</p>}
                {current.error && <p className="admin-feedback" role="alert" data-error="true">{current.error} <Button className="admin-button" onClick={() => setRevision(value => value + 1)}>Retry</Button></p>}

                {section === "overview" && <>
                    {toolbar(event => { event.preventDefault(); setStatsFilters({ ...statsDraft }); }, <>
                        <label className="admin-field">From<input className="admin-input" type="date" value={statsDraft.from} onChange={event => setStatsDraft({ ...statsDraft, from: event.target.value })} /></label>
                        <label className="admin-field">To<input className="admin-input" type="date" value={statsDraft.to} onChange={event => setStatsDraft({ ...statsDraft, to: event.target.value })} /></label>
                        <SelectField label="Category" value={statsDraft.category} options={[{ value: "all", label: "All categories" }, ...metrics.map(group => ({ value: group.id, label: group.title }))]} onChange={category => setStatsDraft({ ...statsDraft, category })} />
                        <Button variant="primary" className="admin-button" type="submit">Apply filters</Button>
                        <Button className="admin-button" onClick={() => { setStatsDraft(defaultStats); setStatsFilters({ ...defaultStats }); }}>Clear</Button>
                    </>)}
                    {stats.data && <OverviewMetrics stats={stats.data} category={statsFilters.category} />}
                </>}

                {section === "reports" && <Card as="section" className="admin-panel">
                    <div className="admin-section-heading"><h2>Report queue</h2>
                        <SelectField label="Status" value={reportFilter} onChange={setReportFilter}
                            options={[{ value: "open", label: "Open" }, { value: "resolved", label: "Resolved" }, { value: "all", label: "All reports" }]} />
                    </div>
                    {selectedReport && <div className="admin-report-review">
                        <table className="admin-report-list">
                            <thead><tr><th scope="col">Report</th><th scope="col">Item</th></tr></thead>
                            <tbody>{visibleReports.map(report => <tr key={report.id} data-selected={report.id === selectedReport.id}>
                                <td><button type="button" aria-pressed={report.id === selectedReport.id} onClick={() => setSelectedReportId(report.id)}>
                                    <strong>{reportReasonLabel(report.reason)}</strong>
                                    <time dateTime={report.createdAt}>{dateFormat.format(new Date(report.createdAt))}</time>
                                </button></td>
                                <td>{report.postId ? "Post" : "Account"}</td>
                            </tr>)}</tbody>
                        </table>
                        <ReportDetails key={selectedReport.id} report={selectedReport}
                            onViewContent={viewReportedContent} onViewAccount={viewReportedAccount}>
                            {selectedReport.status === PENDING_REPORT && <form className="admin-report-form" onSubmit={event => { event.preventDefault(); saveResolution(selectedReport); }}>
                                <SelectField label="Conclusion" value={verdict.conclusion} disabled={busy === selectedReport.id}
                                    options={[{ value: "", label: "Choose a conclusion", disabled: true }, { value: "violation", label: "Violation" }, { value: "none", label: "No violation" }]}
                                    onChange={conclusion => setVerdicts(previous => ({ ...previous, [selectedReport.id]: { conclusion, action: conclusion === "none" ? "dismiss" : "" } }))} />
                                <SelectField label="Action" value={verdict.action} disabled={verdict.conclusion !== "violation" || busy === selectedReport.id}
                                    options={verdict.conclusion === "none" ? [{ value: "dismiss", label: "No action" }] : [
                                        { value: "", label: "Choose an action", disabled: true },
                                        selectedReport.postId ? { value: "hide-post", label: "Hide content" }
                                            : { value: "disable-user", label: "Disable account", disabled: selectedReport.targetUserId === user?._id },
                                    ]}
                                    onChange={action => setVerdicts(previous => ({ ...previous, [selectedReport.id]: { ...verdict, action } }))} />
                                {decisionNote(selectedReport.id, "Resolution note")}
                                <div className="admin-row-actions">
                                    <Button className="admin-button" disabled={Boolean(busy)} onClick={() => clearDecision(selectedReport.id)}>Cancel</Button>
                                    <Button variant="primary" type="submit" className="admin-button" disabled={!verdict.action || !canDecide(selectedReport.id)}>Save result</Button>
                                </div>
                            </form>}
                        </ReportDetails>
                    </div>}
                    {!current.pending && !current.error && !visibleReports.length && <p className="admin-empty">No reports match this status.</p>}
                </Card>}

                {section === "content" && <Card as="section" className="admin-panel">
                    <h2>Content moderation</h2>
                    {toolbar(event => { event.preventDefault(); setContentFilters({ ...contentDraft, q: contentDraft.q.trim(), page: 1 }); }, <>
                        <label className="admin-field admin-search">Search by caption or ID
                            <Input key={contentFilters.q} className="admin-input" type="search" maxLength={120} defaultValue={contentDraft.q} getInputValueHandler={q => setContentDraft(previous => ({ ...previous, q }))} />
                        </label>
                        <SelectField label="Type" value={contentDraft.kind} options={kindOptions} onChange={kind => setContentDraft({ ...contentDraft, kind })} />
                        <SelectField label="Status" value={contentDraft.status} options={visibilityOptions} onChange={status => setContentDraft({ ...contentDraft, status })} />
                        <Button variant="primary" className="admin-button" type="submit">Search</Button>
                    </>)}
                    {selectedContent && <div className="admin-report-review admin-content-review">
                        <table className="admin-report-list">
                            <thead><tr><th scope="col">Content</th><th scope="col">Status</th></tr></thead>
                            <tbody>{contentList.map(item => <tr key={item._id} data-selected={item._id === selectedContent._id}>
                                <td><button type="button" aria-pressed={item._id === selectedContent._id} onClick={() => setSelectedContentId(item._id)}>
                                    <strong>{item.userId?.username || "Unknown account"}</strong>
                                    <span>{item.caption?.trim() || item.kind}</span>
                                </button></td>
                                <td><span className="admin-chip" data-state={item.hidden ? "hidden" : "active"}>{item.hidden ? "Hidden" : "Visible"}</span></td>
                            </tr>)}</tbody>
                        </table>
                        <article className="admin-list-row admin-content-row" key={selectedContent._id} aria-label="Selected content">
                            <div className="admin-media">
                                {selectedContent.photoVideo?.map((media, index) => media.type === "VIDEO"
                                    ? <video key={media._id || index} src={media.url} controls preload="none" />
                                    : <img key={media._id || index} src={media.url} loading="lazy" alt={`Media ${index + 1} under review`} />)}
                            </div>
                            <div className="admin-content-detail">
                                <div className="admin-row-meta"><span className="admin-chip" data-state={selectedContent.hidden ? "hidden" : "active"}>{selectedContent.hidden ? "Hidden" : "Visible"}</span><span>{selectedContent.kind}</span></div>
                                <h3>{selectedContent.userId?.username || "Unknown account"}</h3>
                                {selectedContent.caption && <p className="admin-caption">{selectedContent.caption}</p>}
                                <p className="admin-id">{selectedContent._id}</p>
                                {decisionNote(selectedContent._id, "Decision note")}
                                <div className="admin-row-actions">
                                    <Button className="admin-button" disabled={Boolean(busy)} onClick={() => clearDecision(selectedContent._id)}>Cancel</Button>
                                    <Button className={`admin-button ${selectedContent.hidden ? "" : "danger"}`} disabled={!canDecide(selectedContent._id)}
                                        onClick={() => decision(selectedContent._id, selectedContent.hidden ? "keep" : "hide", `/admin/content/${selectedContent._id}/moderate`, selectedContent.hidden ? "Content restored." : "Content hidden.")}>
                                        {selectedContent.hidden ? "Restore visibility" : "Hide content"}
                                    </Button>
                                    {!selectedContent.hidden && <Button className="admin-button" disabled={!canDecide(selectedContent._id)}
                                        onClick={() => decision(selectedContent._id, "keep", `/admin/content/${selectedContent._id}/moderate`, "Decision recorded. Content stays visible.")}>
                                        Keep visible
                                    </Button>}
                                </div>
                            </div>
                        </article>
                    </div>}
                    {!current.pending && !current.error && !content.data?.postsList.length && <p className="admin-empty">No content matches these filters.</p>}
                    {pagination && (contentFilters.page > 1 || pagination.totalPages > 1) && <div className="admin-pager">
                        <Button className="admin-button" disabled={current.pending || contentFilters.page <= 1} onClick={() => setContentFilters(previous => ({ ...previous, page: previous.page - 1 }))}>Previous</Button>
                        <span>Page {contentFilters.page} of {Math.max(contentFilters.page, pagination.totalPages)}</span>
                        <Button className="admin-button" disabled={current.pending || contentFilters.page >= pagination.totalPages} onClick={() => setContentFilters(previous => ({ ...previous, page: previous.page + 1 }))}>Next</Button>
                    </div>}
                </Card>}

                {section === "accounts" && <Card as="section" className="admin-panel">
                    <div className="admin-section-heading"><h2>Account management</h2>
                        {reportedAccountId ? <Button className="admin-button" onClick={() => setReportedAccountId("")}>Show all accounts</Button>
                            : <Input className="admin-input" type="search" placeholder="Email or username" aria-label="Search accounts" defaultValue={accountQuery} getInputValueHandler={setAccountQuery} />}
                    </div>
                    {selectedAccount && accountDraft && <div className="admin-report-review">
                        <table className="admin-report-list">
                            <thead><tr><th scope="col">Account</th><th scope="col">Status</th></tr></thead>
                            <tbody>{visibleAccounts.map(account => <tr key={account._id} data-selected={account._id === selectedAccount._id}>
                                <td><button type="button" aria-pressed={account._id === selectedAccount._id} onClick={() => setSelectedAccountId(account._id)}>
                                    <strong>{account.fullName || account.username}</strong><small>@{account.username}</small>
                                </button></td>
                                <td>{account.disabled ? "Disabled" : "Active"}</td>
                            </tr>)}</tbody>
                        </table>
                        <section className="admin-report-detail" aria-label="Selected account">
                            <h3>Selected account</h3>
                            <div className="admin-identity">
                                <Avatar className="h-10 w-10 shrink-0" avatarUrl={selectedAccount.avatar} username={selectedAccount.username} />
                                <span><strong>{selectedAccount.fullName || selectedAccount.username}</strong><small>{selectedAccount.email || `@${selectedAccount.username}`}</small></span>
                            </div>
                            {selectedAccount._id === user?._id ? <p className="admin-id">Your account · Admin</p>
                                : <form className="admin-report-form" onSubmit={event => { event.preventDefault(); saveAccount(selectedAccount); }}>
                                    <SelectField label="Role" value={accountDraft.role} options={roleOptions} disabled={Boolean(busy)}
                                        onChange={role => setAccountDrafts(previous => ({ ...previous, [selectedAccount._id]: { ...accountDraft, role } }))} />
                                    <SelectField label="Status" value={accountDraft.status} disabled={Boolean(busy)}
                                        options={[{ value: "active", label: "Active" }, { value: "disabled", label: "Disabled" }]}
                                        onChange={status => setAccountDrafts(previous => ({ ...previous, [selectedAccount._id]: { ...accountDraft, status } }))} />
                                    {decisionNote(selectedAccount._id, "Reason for change")}
                                    <div className="admin-row-actions">
                                        <Button className="admin-button" disabled={Boolean(busy)} onClick={() => clearDecision(selectedAccount._id)}>Cancel</Button>
                                        <Button variant="primary" type="submit" className="admin-button" disabled={!accountChanges(selectedAccount) || !canDecide(selectedAccount._id)}>Save changes</Button>
                                    </div>
                                </form>}
                        </section>
                    </div>}
                    {!current.pending && !current.error && !selectedAccount && <p className="admin-empty">{reportedAccountId ? "Reported account not found." : "No matching accounts."}</p>}
                </Card>}

                {section === "activity" && <Card as="section" className="admin-panel">
                    <h2>Recent admin actions</h2>
                    {activity.data?.actions.map(action => <article className="admin-list-row" key={action.id}>
                        <div className="admin-row-meta"><time dateTime={action.createdAt}>{dateFormat.format(new Date(action.createdAt))}</time></div>
                        <h3>{showAction(action.action)}</h3>
                        <p className="admin-id">{action.admin?.username || action.adminId} · {action.targetUser?.username || action.targetUserId || action.details?.postId || action.reportId || "System"}</p>
                        {action.details?.decision && <span className="admin-chip">{showAction(action.details.decision)}</span>}
                        {(action.details?.resolution || action.details?.reason) && <p className="admin-caption">{action.details.resolution || action.details.reason}</p>}
                    </article>)}
                    {!current.pending && !current.error && !activity.data?.actions.length && <p className="admin-empty">No actions recorded yet.</p>}
                </Card>}
                {current.pending && <Loading message="Loading…" className="admin-loading" />}
            </main>
        </div>
    );
}
