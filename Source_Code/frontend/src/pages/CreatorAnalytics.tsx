import SystemGlyph from "../components/UI/Icons/SystemGlyph";
import { useEffect, useMemo, useState } from "react";
import { isAxiosError } from "axios";
import { faImage, faVideo, faEye, faHeart, faComment, faBookmark } from "@fortawesome/free-solid-svg-icons";
import usePrivateHttp from "../hooks/usePrivateHttp";
import Button from "../components/UI/Button/Button";
import Input from "../components/UI/Input/Input";
import Loading from "../components/UI/Loading";
import SelectField from "../components/UI/SelectField";
import type { PhotoVideo } from "../models/PhotoVideo";
import "./CreatorAnalytics.css";

const metricDefinitions = [
    { key: "views", label: "Views", icon: faEye },
    { key: "likes", label: "Likes", icon: faHeart },
    { key: "comments", label: "Comments", icon: faComment },
    { key: "saves", label: "Saves", icon: faBookmark },
] as const;
const tableMetrics = [
    ["views", "Views"], ["likes", "Likes"], ["comments", "Comments"], ["saves", "Saves"], ["shares", "Shares"],
] as const;
type MetricKey = typeof tableMetrics[number][0];
type Counts = Record<MetricKey, number>;
type Content = { id: string; caption: string | null; kind?: string; createdAt?: string };
type AnalyticsPost = Content & Counts & { preview?: Pick<PhotoVideo, "url" | "type"> | null };
type ActivityDay = { date: string } & Counts;
type Analytics = { posts: AnalyticsPost[]; availablePosts: Content[]; dailyActivity?: ActivityDay[] };
type ContentKind = "POST" | "STORY" | "REEL";
type Filters = { from?: string; to?: string; postId?: string; kind?: ContentKind };

const numberFormat = new Intl.NumberFormat();
const title = (post: Content) => post.caption?.trim() || "Untitled post";
const filterTitle = (post: Content) => {
    const text = title(post).replace(/\s+/g, " ");
    return text.length > 34 ? `${text.slice(0, 31)}…` : text;
};
const dateFormat = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
const shortDate = (date: string) => dateFormat.format(new Date(`${date}T00:00:00.000Z`));

function errorMessage(error: unknown, fallback: string) {
    return isAxiosError<{ message?: string }>(error) ? error.response?.data?.message || fallback : fallback;
}

function AnalyticsLineChart({ days }: { days: ActivityDay[] }) {
    const chart = useMemo(() => {
        const width = 760;
        const height = 250;
        const left = 48;
        const right = 18;
        const top = 16;
        const bottom = 38;
        const plotWidth = width - left - right;
        const plotHeight = height - top - bottom;
        const interaction = (day: ActivityDay) => day.likes + day.comments + day.saves;
        const max = Math.max(1, ...days.flatMap(day => [day.views, interaction(day)]));
        const x = (index: number) => left + (days.length <= 1 ? plotWidth / 2 : index * plotWidth / (days.length - 1));
        const y = (value: number) => top + plotHeight - value / max * plotHeight;
        const pathFor = (pick: (day: ActivityDay) => number) => days.map((day, index) => `${index ? "L" : "M"}${x(index)},${y(pick(day))}`).join(" ");
        const labelIndexes = Array.from(new Set([0, Math.floor((days.length - 1) / 4), Math.floor((days.length - 1) / 2), Math.floor((days.length - 1) * 3 / 4), days.length - 1])).filter(index => index >= 0);
        return { width, height, left, right, top, bottom, plotWidth, plotHeight, max, x, y, interaction, pathFor, labelIndexes };
    }, [days]);

    if (!days.length) return <p className="creator-chart-empty">No activity has been recorded for this period yet.</p>;

    return (
        <div className="creator-line-chart" role="img" aria-label={`Daily views and interactions for ${days.length} days. Latest day: ${shortDate(days[days.length - 1].date)}, ${numberFormat.format(days[days.length - 1].views)} views and ${numberFormat.format(chart.interaction(days[days.length - 1]))} interactions`}>
            <div className="creator-chart-legend"><span><i className="views" />Views</span><span><i className="interactions" />Interactions</span></div>
            <svg viewBox={`0 0 ${chart.width} ${chart.height}`} preserveAspectRatio="none" aria-hidden="true">
                {[0, .25, .5, .75, 1].map(step => {
                    const y = chart.top + chart.plotHeight * step;
                    const value = Math.round(chart.max * (1 - step));
                    return <g key={step}>
                        <line x1={chart.left} y1={y} x2={chart.width - chart.right} y2={y} className="creator-chart-gridline" />
                        <text x={chart.left - 10} y={y + 4} textAnchor="end" className="creator-chart-axis-label">{numberFormat.format(value)}</text>
                    </g>;
                })}
                <path d={chart.pathFor(day => day.views)} className="creator-chart-line creator-chart-views" />
                <path d={chart.pathFor(chart.interaction)} className="creator-chart-line creator-chart-interactions" />
                {days.map((day, index) => index === days.length - 1 ? <g key={day.date}>
                    <circle cx={chart.x(index)} cy={chart.y(day.views)} r="4.5" className="creator-chart-point views-point" />
                    <circle cx={chart.x(index)} cy={chart.y(chart.interaction(day))} r="4.5" className="creator-chart-point interactions-point" />
                </g> : null)}
                {chart.labelIndexes.map(index => <text key={days[index]?.date} x={chart.x(index)} y={chart.height - 8} textAnchor={index === 0 ? "start" : index === days.length - 1 ? "end" : "middle"} className="creator-chart-axis-label">{shortDate(days[index].date)}</text>)}
            </svg>
        </div>
    );
}

function TopContent({ posts }: { posts: AnalyticsPost[] }) {
    const top = [...posts].sort((a, b) => b.views - a.views).slice(0, 5);
    const max = Math.max(1, ...top.map(post => post.views));
    if (!top.length) return <p className="creator-chart-empty">No content matches these filters.</p>;
    return <ol className="creator-top-content">
        {top.map((post, index) => (
            <li key={post.id}>
                <span className="creator-top-rank">{index + 1}</span>
                {post.preview?.type === "PHOTO" && post.preview.url ? <img src={post.preview.url} alt="" loading="lazy" /> : <span className="creator-top-thumb" aria-hidden="true"><SystemGlyph icon={faVideo} /></span>}
                <div className="creator-top-details">
                    <span className="creator-top-title">{title(post)}</span>
                    <div className="creator-top-track"><span style={{ width: `${post.views / max * 100}%` }} /></div>
                </div>
                <strong>{numberFormat.format(post.views)}</strong>
            </li>
        ))}
    </ol>;
}

export default function CreatorAnalytics() {
    const http = usePrivateHttp();
    const [data, setData] = useState<Analytics>();
    const [filters, setFilters] = useState<Filters>({});
    const [refreshKey, setRefreshKey] = useState(0);
    const [postId, setPostId] = useState("");
    const [kind, setKind] = useState<"all" | ContentKind>("all");
    const [dateReset, setDateReset] = useState(0);
    const [loading, setLoading] = useState(true);
    const [canEnable, setCanEnable] = useState(false);
    const [enabling, setEnabling] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        setError("");
        void http.get<Analytics>("/creator/analytics", { params: filters, signal: controller.signal })
            .then(({ data: result }) => {
                if (controller.signal.aborted) return;
                setData(result);
                setCanEnable(false);
            })
            .catch((reason: unknown) => {
                if (controller.signal.aborted) return;
                if (isAxiosError(reason) && reason.response?.status === 403) {
                    setData(undefined);
                    setCanEnable(true);
                } else setError(errorMessage(reason, "Unable to load analytics."));
            })
            .finally(() => { if (!controller.signal.aborted) setLoading(false); });
        return () => controller.abort();
    }, [filters, http, refreshKey]);

    const summary = useMemo(() => metricDefinitions.map(metric => ({
        ...metric,
        value: data?.posts.reduce((sum, post) => sum + post[metric.key], 0) || 0,
    })), [data]);
    const dailyActivity = useMemo(() => {
        const source = data?.dailyActivity || [];
        if (!source.length) return [];
        const recorded = new Map(source.map(day => [day.date, day]));
        const finalDate = filters.to || source[source.length - 1].date;
        const requestedStart = filters.from || source[0].date;
        const start = new Date(`${requestedStart}T00:00:00.000Z`);
        const end = new Date(`${finalDate}T00:00:00.000Z`);
        const span = Math.max(1, Math.floor((end.getTime() - start.getTime()) / 86400000) + 1);
        const visibleStart = span > 30 ? new Date(end.getTime() - 29 * 86400000) : start;
        const count = Math.min(span, 30);
        return Array.from({ length: count }, (_, index) => {
            const date = new Date(visibleStart.getTime() + index * 86400000).toISOString().slice(0, 10);
            return recorded.get(date) || { date, views: 0, likes: 0, comments: 0, saves: 0, shares: 0 };
        });
    }, [data, filters.from, filters.to]);

    const enableCreator = async () => {
        setEnabling(true);
        setError("");
        try {
            await http.post("/user/become-creator");
            setCanEnable(false);
            setFilters({});
        } catch (reason) {
            setError(errorMessage(reason, "Unable to enable your creator account."));
        } finally { setEnabling(false); }
    };

    return (
        <main className="creator-analytics">
            <div className="creator-analytics-content">
                <header className="creator-analytics-heading">
                    <div><span>ZOCIAL / STUDIO</span><h1>Creator analytics</h1><p>Track how your content is performing</p></div>
                    {data && <form className="creator-analytics-filters" aria-label="Filter creator analytics" onSubmit={event => {
                        event.preventDefault();
                        const form = new FormData(event.currentTarget);
                        const from = String(form.get("from") || "");
                        const to = String(form.get("to") || "");
                        if (from && to && from > to) {
                            setError("Choose an end date on or after the start date.");
                            return;
                        }
                        setFilters({ from: from || undefined, to: to || undefined, ...(postId ? { postId } : {}), ...(kind !== "all" ? { kind } : {}) });
                    }}>
                        <label key={`from-${dateReset}`}>From<Input type="date" name="from" disabled={loading} /></label>
                        <label key={`to-${dateReset}`}>To<Input type="date" name="to" disabled={loading} /></label>
                        <SelectField label="Type" value={kind} onChange={value => { setKind(value as "all" | ContentKind); setPostId(""); }} disabled={loading}
                            options={[{ value: "all", label: "All types" }, ...(["POST", "STORY", "REEL"] as const).map(value => ({ value, label: value[0] + value.slice(1).toLowerCase() }))]} />
                        <SelectField label="Content" value={postId} onChange={setPostId} disabled={loading}
                            options={[{ value: "", label: "All content" }, ...data.availablePosts.filter(post => kind === "all" || post.kind === kind).map(post => ({ value: post.id, label: filterTitle(post) }))]} />
                        <Button className="creator-analytics-button" type="submit" variant="primary" aria-label="Apply filters" disabled={loading}>Apply</Button>
                        <Button className="creator-analytics-button creator-analytics-clear" type="button" disabled={loading} onClick={() => setRefreshKey(value => value + 1)}>Refresh</Button>
                        <Button className="creator-analytics-button creator-analytics-clear" type="button" disabled={loading} onClick={() => {
                            setDateReset(current => current + 1);
                            setPostId("");
                            setKind("all");
                            setFilters({});
                        }} aria-label="Clear filters">Clear</Button>
                    </form>}
                </header>

                {canEnable && <Button variant="primary" className="creator-analytics-button" onClick={() => void enableCreator()} disabled={enabling}>
                    {enabling ? "Enabling…" : "Enable creator account"}
                </Button>}
                {error && <p role="alert" className="creator-analytics-error">{error}</p>}
                {!data && error && !canEnable && <Button variant="primary" className="creator-analytics-button" onClick={() => setFilters({ ...filters })}>Try again</Button>}
                {loading && <Loading message="Loading analytics…" align="start" />}

                {data && <div className="creator-analytics-results" aria-busy={loading}>
                    <dl className="creator-analytics-summary" aria-label="Analytics overview">
                        {summary.map(metric => <div key={metric.key}>
                            <dt><SystemGlyph icon={metric.icon} />{metric.label}</dt>
                            <dd>{numberFormat.format(metric.value)}</dd>
                        </div>)}
                    </dl>

                    <div className="creator-analytics-charts">
                        <section className="creator-analytics-panel creator-analytics-trend" aria-labelledby="creator-analytics-trend-title">
                            <div className="creator-panel-heading"><div><h2 id="creator-analytics-trend-title">Views and interactions</h2><p>Daily activity{dailyActivity.length ? ` · ${shortDate(dailyActivity[0].date)} – ${shortDate(dailyActivity[dailyActivity.length - 1].date)}` : ""}</p></div></div>
                            {dailyActivity.length ? <AnalyticsLineChart days={dailyActivity} /> : <p className="creator-chart-empty">No activity recorded for your content in this period. Activity on other creators’ posts is not included. Refresh after someone views or interacts with one of your posts.</p>}
                        </section>
                        <section className="creator-analytics-panel creator-analytics-top" aria-labelledby="creator-analytics-top-title">
                            <div className="creator-panel-heading"><div><h2 id="creator-analytics-top-title">Top content</h2><p>Your posts ranked by views</p></div></div>
                            <TopContent posts={data.posts} />
                        </section>
                    </div>

                    <section className="creator-analytics-panel creator-analytics-performance" aria-labelledby="creator-analytics-performance-title">
                        <div className="creator-panel-heading"><div><h2 id="creator-analytics-performance-title">Content performance</h2><p>Detailed metrics for your content</p></div></div>
                        {data.posts.length ? <div className="creator-table-scroll"><table className="creator-content-table">
                            <thead><tr><th scope="col">Content</th><th scope="col">Type</th>{tableMetrics.map(([, label]) => <th scope="col" key={label}>{label}</th>)}</tr></thead>
                            <tbody>{data.posts.map(post => <tr key={post.id}>
                                <td><div className="creator-table-content">
                                    {post.preview?.type === "PHOTO" && post.preview.url ? <img src={post.preview.url} alt="" loading="lazy" /> : <span className="creator-top-thumb" aria-hidden="true"><SystemGlyph icon={post.preview?.type === "VIDEO" ? faVideo : faImage} /></span>}
                                    <span><strong>{title(post)}</strong>{post.createdAt && <small>{new Date(post.createdAt).toLocaleDateString()}</small>}</span>
                                </div></td>
                                <td><span className="creator-type-badge">{post.kind || "Post"}</span></td>
                                {tableMetrics.map(([key]) => <td key={key}>{numberFormat.format(post[key])}</td>)}
                            </tr>)}</tbody>
                        </table></div> : <p role="status" className="creator-chart-empty">No statistics match these filters.</p>}
                    </section>
                </div>}
            </div>
        </main>
    );
}
