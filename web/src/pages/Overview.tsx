import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";

import Page from "../components/Page";
import StatCard from "../components/StatCard";
import { api } from "../lib/api";
import { formatCount, formatRelative } from "../lib/format";
import type { Account, AnalyticsOverview, Page as PageData, Task } from "../lib/types";

const STATUS: Record<string, { text: string; className: string }> = {
  completed: { text: "完成", className: "text-emerald-300" },
  running: { text: "进行中", className: "text-accent" },
  pending: { text: "排队", className: "text-muted" },
  failed: { text: "失败", className: "text-red-300" },
  cancelled: { text: "已取消", className: "text-muted" },
  exhausted: { text: "重试耗尽", className: "text-red-300" }
};

const TASK_TYPE: Record<string, string> = {
  search_notes: "关键词",
  note_urls: "链接",
  user_notes: "主页"
};

export default function Overview() {
  const [overview, setOverview] = useState<AnalyticsOverview | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [overviewData, taskData, accountData] = await Promise.all([
        api.get<AnalyticsOverview>("/xhs/analytics/overview"),
        api.get<PageData<Task>>("/tasks?page_size=5"),
        api.get<PageData<Account>>("/accounts?platform=xhs")
      ]);
      setOverview(overviewData);
      setTasks(taskData.items);
      setAccounts(accountData.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <Page
      title="今天"
      description="采集、入库、账号状态的实时快照。数字直接来自后端，库里有变化这里就跟着变。"
      actions={
        <button
          type="button"
          onClick={() => void load()}
          className="rounded-lg border border-line px-3 py-1.5 text-[12px] text-muted hover:text-ink"
        >
          刷新
        </button>
      }
    >
      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[12px] text-red-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="今日采集"
          value={loading ? "…" : String(overview?.today_crawls ?? 0)}
          hint="今天新入库的笔记"
          tone="accent"
        />
        <StatCard
          label="内容库"
          value={loading ? "…" : String(overview?.saved_notes ?? 0)}
          hint={`累计互动 ${formatCount(overview?.total_engagement ?? 0)}`}
        />
        <StatCard
          label="待发布"
          value={loading ? "…" : String(overview?.pending_publishes ?? 0)}
          hint="发布入口暂停，先手工"
        />
        <StatCard
          label="账号健康"
          value={loading ? "…" : `${overview?.healthy_accounts ?? 0} / ${accounts.length}`}
          hint={overview?.at_risk_accounts ? `${overview.at_risk_accounts} 个需要检查` : "都正常"}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <section className="overflow-hidden rounded-xl border border-line bg-panel">
          <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
            <h3 className="text-[13px] font-medium">最近任务</h3>
            <Link to="/collect" className="text-[11px] text-muted hover:text-ink">
              去采集 →
            </Link>
          </div>
          {tasks.length === 0 ? (
            <div className="px-4 py-10 text-center text-[12px] text-muted">还没有任务</div>
          ) : (
            <div className="divide-y divide-line">
              {tasks.map((task) => {
                const payload = task.payload ?? {};
                const status = STATUS[task.status] ?? { text: task.status, className: "text-muted" };
                return (
                  <div key={task.id} className="flex items-center gap-3 px-4 py-2.5 text-[11px]">
                    <span className="w-[70px] shrink-0 text-muted">{formatRelative(task.created_at)}</span>
                    <span className="rounded border border-line px-1.5 py-0.5 text-[10px] text-muted">
                      {TASK_TYPE[String(payload.crawl_type)] ?? task.task_type}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-ink/90">
                      {String(payload.keyword ?? payload.user_url ?? "—")}
                    </span>
                    <span className="shrink-0 text-muted">
                      {typeof payload.saved_count === "number" ? `入库 ${payload.saved_count}` : ""}
                    </span>
                    <span className={`w-[52px] shrink-0 text-right ${status.className}`}>{status.text}</span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <div className="flex flex-col gap-4">
          <section className="rounded-xl border border-line bg-panel p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-[13px] font-medium">账号</h3>
              <Link to="/accounts" className="text-[11px] text-muted hover:text-ink">
                管理 →
              </Link>
            </div>
            {accounts.length === 0 ? (
              <p className="mt-3 text-[11px] text-muted">还没有绑定账号。</p>
            ) : (
              <ul className="mt-3 flex flex-col gap-2">
                {accounts.map((account) => (
                  <li key={account.id} className="flex items-center gap-2 text-[12px]">
                    <span
                      className={[
                        "inline-block h-1.5 w-1.5 rounded-full",
                        account.status === "active" || account.status === "ok" ? "bg-emerald-400" : "bg-red-400"
                      ].join(" ")}
                    />
                    <span className="min-w-0 flex-1 truncate">{account.nickname || `账号 ${account.id}`}</span>
                    <span className="text-[10px] text-muted">{account.sub_type === "creator" ? "发布" : "采集"}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-xl border border-line bg-panel p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-[13px] font-medium">最近入库</h3>
              <Link to="/library" className="text-[11px] text-muted hover:text-ink">
                内容库 →
              </Link>
            </div>
            {!overview || overview.recent_activity.length === 0 ? (
              <p className="mt-3 text-[11px] text-muted">还没有入库记录。</p>
            ) : (
              <ul className="mt-3 flex flex-col gap-2">
                {overview.recent_activity.slice(0, 6).map((item, index) => (
                  <li key={`${item.title}-${index}`} className="truncate text-[11px] text-muted">
                    <span className="mr-1.5 text-[10px] text-line">·</span>
                    {item.title || "无标题"}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </Page>
  );
}
