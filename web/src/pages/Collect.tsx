import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";

import Empty from "../components/Empty";
import Page from "../components/Page";
import { api } from "../lib/api";
import { formatRelative } from "../lib/format";
import type { Account, Page as PageData, Task } from "../lib/types";

type Tab = "keyword" | "links" | "user" | "plugin";

const TABS: Array<{ key: Tab; label: string }> = [
  { key: "keyword", label: "关键词搜索" },
  { key: "links", label: "笔记链接" },
  { key: "user", label: "用户主页" },
  { key: "plugin", label: "插件数据" }
];

const TASK_TYPE: Record<string, string> = {
  search_notes: "关键词",
  note_urls: "链接",
  user_notes: "主页"
};

const STATUS: Record<string, { text: string; className: string }> = {
  completed: { text: "完成", className: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300" },
  running: { text: "进行中", className: "border-accent/40 bg-accent-soft text-accent" },
  pending: { text: "排队", className: "border-line bg-panel-2 text-muted" },
  failed: { text: "失败", className: "border-red-500/30 bg-red-500/10 text-red-300" },
  cancelled: { text: "已取消", className: "border-line bg-panel-2 text-muted" },
  exhausted: { text: "重试耗尽", className: "border-red-500/30 bg-red-500/10 text-red-300" }
};

type CrawlResult = { result_count?: number; saved_count?: number };

function payloadText(task: Task) {
  const payload = task.payload ?? {};
  const parts: string[] = [];
  if (typeof payload.keyword === "string" && payload.keyword) parts.push(payload.keyword);
  if (Array.isArray(payload.urls)) parts.push(`${payload.urls.length} 个链接`);
  if (typeof payload.user_url === "string" && payload.user_url) parts.push(payload.user_url);
  if (typeof payload.error === "string" && payload.error) parts.push(payload.error);
  return parts.join(" · ") || "—";
}

export default function Collect() {
  const [tab, setTab] = useState<Tab>("keyword");
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [accountId, setAccountId] = useState<number | null>(null);
  const [keyword, setKeyword] = useState("");
  const [pageNo, setPageNo] = useState(1);
  const [urls, setUrls] = useState("");
  const [userUrl, setUserUrl] = useState("");
  const [saveToLibrary, setSaveToLibrary] = useState(true);
  const [fetchComments, setFetchComments] = useState(false);
  const [busy, setBusy] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [error, setError] = useState("");

  const loadTasks = useCallback(async () => {
    try {
      const data = await api.get<PageData<Task>>("/tasks?page_size=10");
      setTasks(data.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useEffect(() => {
    api
      .get<PageData<Account>>("/accounts?platform=xhs")
      .then((data) => {
        const usable = data.items.filter((account) => account.sub_type !== "creator");
        setAccounts(usable);
        if (usable.length > 0) setAccountId((current) => current ?? usable[0].id);
      })
      .catch((err) => setError(err instanceof Error ? err.message : String(err)));
    void loadTasks();
  }, [loadTasks]);

  useEffect(() => {
    if (!busy) return;
    const timer = setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => clearInterval(timer);
  }, [busy]);

  const run = async () => {
    if (accountId === null) {
      setError("先在「账号」页绑定一个采集账号");
      return;
    }
    setError("");
    setResult(null);
    setSeconds(0);
    setBusy(true);
    try {
      let path = "";
      let body: Record<string, unknown> = { account_id: accountId, save_to_library: saveToLibrary };
      if (tab === "keyword") {
        if (!keyword.trim()) throw new Error("先填一个关键词");
        path = "/xhs/crawl/search-notes";
        body = { ...body, keyword: keyword.trim(), page: pageNo, fetch_comments: fetchComments };
      } else if (tab === "links") {
        const list = urls
          .split("\n")
          .map((line) => line.trim())
          .filter(Boolean);
        if (list.length === 0) throw new Error("先贴至少一个笔记链接");
        path = "/xhs/crawl/note-urls";
        body = { ...body, urls: list, fetch_comments: fetchComments };
      } else if (tab === "user") {
        if (!userUrl.trim()) throw new Error("先贴用户主页链接");
        path = "/xhs/crawl/user-notes";
        body = { ...body, user_url: userUrl.trim() };
      }

      const data = await api.post<CrawlResult>(path, body);
      const found = data.result_count ?? 0;
      const saved = data.saved_count ?? 0;
      setResult({
        ok: true,
        text: saveToLibrary ? `拉到 ${found} 条，入库 ${saved} 条` : `拉到 ${found} 条，未入库`
      });
    } catch (err) {
      setResult({ ok: false, text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(false);
      await loadTasks();
    }
  };

  const canRun = accountId !== null && !busy && tab !== "plugin";

  return (
    <Page
      title="采集"
      description="用采集账号拉公开笔记。搜索一次大概 10–40 秒，结果直接进内容库。"
      actions={
        <button
          type="button"
          onClick={() => void loadTasks()}
          className="rounded-lg border border-line px-3 py-1.5 text-[12px] text-muted hover:text-ink"
        >
          刷新任务
        </button>
      }
    >
      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[12px] text-red-300">
          {error}
        </div>
      )}

      <div className="rounded-xl border border-line bg-panel p-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {TABS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                setTab(item.key);
                setResult(null);
              }}
              className={[
                "rounded-full border px-2.5 py-1 text-[11px]",
                tab === item.key
                  ? "border-accent/50 bg-accent-soft text-white"
                  : "border-line text-muted hover:text-ink"
              ].join(" ")}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-[11px] text-muted">
            采集账号
            <select
              value={accountId ?? ""}
              onChange={(event) => setAccountId(Number(event.target.value))}
              className="min-w-[160px] rounded-lg border border-line bg-bg px-3 py-2 text-[12px] text-ink outline-none focus:border-accent/60"
            >
              {accounts.length === 0 && <option value="">没有可用账号</option>}
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.nickname || `账号 ${account.id}`}
                </option>
              ))}
            </select>
          </label>

          {tab === "keyword" && (
            <>
              <label className="flex min-w-[220px] flex-1 flex-col gap-1 text-[11px] text-muted">
                关键词
                <input
                  value={keyword}
                  onChange={(event) => setKeyword(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && canRun) void run();
                  }}
                  placeholder="比如：日常记录"
                  className="rounded-lg border border-line bg-bg px-3 py-2 text-[12px] text-ink outline-none placeholder:text-muted focus:border-accent/60"
                />
              </label>
              <label className="flex flex-col gap-1 text-[11px] text-muted">
                页码
                <input
                  type="number"
                  min={1}
                  value={pageNo}
                  onChange={(event) => setPageNo(Math.max(1, Number(event.target.value) || 1))}
                  className="w-[80px] rounded-lg border border-line bg-bg px-3 py-2 text-[12px] text-ink outline-none focus:border-accent/60"
                />
              </label>
            </>
          )}

          {tab === "links" && (
            <label className="flex min-w-[260px] flex-1 flex-col gap-1 text-[11px] text-muted">
              笔记链接，一行一个
              <textarea
                value={urls}
                onChange={(event) => setUrls(event.target.value)}
                rows={3}
                placeholder="https://www.xiaohongshu.com/explore/..."
                className="rounded-lg border border-line bg-bg px-3 py-2 text-[12px] text-ink outline-none placeholder:text-muted focus:border-accent/60"
              />
            </label>
          )}

          {tab === "user" && (
            <label className="flex min-w-[260px] flex-1 flex-col gap-1 text-[11px] text-muted">
              用户主页链接
              <input
                value={userUrl}
                onChange={(event) => setUserUrl(event.target.value)}
                placeholder="https://www.xiaohongshu.com/user/profile/..."
                className="rounded-lg border border-line bg-bg px-3 py-2 text-[12px] text-ink outline-none placeholder:text-muted focus:border-accent/60"
              />
            </label>
          )}

          {tab !== "plugin" && (
            <button
              type="button"
              onClick={() => void run()}
              disabled={!canRun}
              className="rounded-lg bg-accent px-4 py-2 text-[12px] font-medium text-white disabled:opacity-50"
            >
              {busy ? `采集中 ${seconds}s…` : "开始采集"}
            </button>
          )}
        </div>

        {tab !== "plugin" && (
          <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] text-muted">
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={saveToLibrary}
                onChange={(event) => setSaveToLibrary(event.target.checked)}
              />
              入库
            </label>
            {tab !== "user" && (
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={fetchComments}
                  onChange={(event) => setFetchComments(event.target.checked)}
                />
                顺带抓评论（慢很多）
              </label>
            )}
            {busy && <span>请求是同步的，页面卡住是正常的，别关。</span>}
          </div>
        )}

        {result && (
          <div
            className={[
              "mt-3 rounded-lg border px-3 py-2 text-[12px]",
              result.ok
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                : "border-red-500/30 bg-red-500/10 text-red-300"
            ].join(" ")}
          >
            {result.text}
            {result.ok && saveToLibrary && (
              <Link to="/library" className="ml-2 underline decoration-dotted">
                去内容库看看
              </Link>
            )}
          </div>
        )}

        {tab === "plugin" && (
          <p className="mt-4 rounded-lg border border-dashed border-line px-3 py-3 text-[11px] leading-5 text-muted">
            插件数据还没接。浏览器插件在 `extension/`，被动采集到的东西后面从
            `/api/local/ingest` 进这个库，现在先在「账号」和「采集」页用手动搜索。
          </p>
        )}
      </div>

      <section className="overflow-hidden rounded-xl border border-line bg-panel">
        <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
          <h3 className="text-[12px] font-medium">最近任务</h3>
          <span className="text-[11px] text-muted">{tasks.length} 条</span>
        </div>

        {tasks.length === 0 ? (
          <div className="px-4 py-8">
            <Empty title="还没有采集任务" description="上面跑一次搜索，这里会出现任务状态和入库条数。" />
          </div>
        ) : (
          <div className="divide-y divide-line">
            {tasks.map((task) => {
              const status = STATUS[task.status] ?? { text: task.status, className: "border-line bg-panel-2 text-muted" };
              const payload = task.payload ?? {};
              return (
                <div key={task.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-[11px]">
                  <span className="w-[80px] shrink-0 text-muted">{formatRelative(task.created_at)}</span>
                  <span className="rounded border border-line px-1.5 py-0.5 text-[10px] text-muted">
                    {TASK_TYPE[String(payload.crawl_type)] ?? task.task_type}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-ink/90">{payloadText(task)}</span>
                  <span className="text-muted">
                    {typeof payload.result_count === "number" ? `拉取 ${payload.result_count}` : ""}
                    {typeof payload.saved_count === "number" ? ` · 入库 ${payload.saved_count}` : ""}
                  </span>
                  <span className={`rounded-full border px-2 py-0.5 text-[10px] ${status.className}`}>{status.text}</span>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </Page>
  );
}
