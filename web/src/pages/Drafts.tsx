import { useCallback, useEffect, useState } from "react";

import Page from "../components/Page";
import { api } from "../lib/api";
import { formatRelative } from "../lib/format";
import type { Draft, Page as PageData } from "../lib/types";

export default function Drafts() {
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [flash, setFlash] = useState("");

  const selected = drafts.find((draft) => draft.id === selectedId) ?? null;

  const load = useCallback(async (keepId?: number | null) => {
    try {
      const data = await api.get<PageData<Draft>>("/drafts?page_size=100");
      setDrafts(data.items);
      setSelectedId((current) => {
        const target = keepId ?? current;
        if (target !== null && data.items.some((draft) => draft.id === target)) return target;
        return data.items[0]?.id ?? null;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!selected) {
      setTitle("");
      setBody("");
      setDirty(false);
      return;
    }
    setTitle(selected.title);
    setBody(selected.body);
    setDirty(false);
  }, [selected]);

  const save = async () => {
    if (!selected) return;
    setBusy(true);
    setError("");
    try {
      await api.patch(`/drafts/${selected.id}`, { title, body });
      setDirty(false);
      setFlash("已保存");
      await load(selected.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const create = async () => {
    setBusy(true);
    setError("");
    try {
      const draft = await api.post<Draft>("/drafts", { platform: "xhs" });
      await load(draft.id);
      setSelectedId(draft.id);
      setFlash("新建草稿");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!selected) return;
    if (!window.confirm("删除这条草稿？")) return;
    setBusy(true);
    try {
      await api.delete(`/drafts/${selected.id}`);
      await load(null);
      setFlash("已删除");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page
      title="写稿"
      description="内容库里的笔记可以「存为草稿」，在这里改标题和正文。发布入口暂停，稿子先攒着。"
      actions={
        <button
          type="button"
          onClick={() => void create()}
          disabled={busy}
          className="rounded-lg bg-accent px-3 py-1.5 text-[12px] font-medium text-white disabled:opacity-50"
        >
          新建草稿
        </button>
      }
    >
      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[12px] text-red-300">
          {error}
        </div>
      )}
      {flash && (
        <div className="flex items-center justify-between rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[12px] text-emerald-300">
          <span>{flash}</span>
          <button type="button" onClick={() => setFlash("")} className="text-[11px] text-emerald-300/70">
            关闭
          </button>
        </div>
      )}

      <div className="grid min-h-[460px] gap-4 lg:grid-cols-[260px_1fr]">
        <aside className="flex flex-col rounded-xl border border-line bg-panel p-2">
          <div className="mb-2 flex items-center justify-between px-2 pt-1">
            <span className="text-[12px] font-medium">草稿</span>
            <span className="text-[11px] text-muted">{drafts.length}</span>
          </div>
          <div className="flex-1 space-y-1 overflow-auto">
            {drafts.length === 0 && (
              <div className="rounded-lg border border-dashed border-line px-3 py-6 text-center text-[11px] text-muted">
                还没有草稿
              </div>
            )}
            {drafts.map((draft) => (
              <button
                key={draft.id}
                type="button"
                onClick={() => {
                  if (dirty && !window.confirm("当前修改还没保存，确定切换？")) return;
                  setSelectedId(draft.id);
                }}
                className={[
                  "w-full rounded-lg px-2.5 py-2 text-left transition-colors",
                  draft.id === selectedId ? "bg-accent-soft text-white" : "text-muted hover:bg-panel-2 hover:text-ink"
                ].join(" ")}
              >
                <div className="truncate text-[12px]">{draft.title || "无标题草稿"}</div>
                <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-muted">
                  <span>#{draft.id}</span>
                  <span>·</span>
                  <span>{formatRelative(draft.created_at)}</span>
                  {draft.source_note_id !== null && <span>· 来自笔记</span>}
                </div>
              </button>
            ))}
          </div>
        </aside>

        <section className="flex flex-col rounded-xl border border-line bg-panel">
          <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
            <span className="text-[12px] text-muted">
              {selected ? `草稿 #${selected.id}${dirty ? " · 未保存" : ""}` : "编辑区"}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void remove()}
                disabled={!selected || busy}
                className="rounded-md border border-line px-2.5 py-1 text-[11px] text-muted hover:border-red-500/40 hover:text-red-300 disabled:opacity-40"
              >
                删除
              </button>
              <button
                type="button"
                onClick={() => void save()}
                disabled={!selected || busy || !dirty}
                className="rounded-md bg-accent px-2.5 py-1 text-[11px] font-medium text-white disabled:opacity-40"
              >
                {busy ? "保存中…" : "保存"}
              </button>
            </div>
          </div>

          {selected ? (
            <div className="flex flex-1 flex-col gap-3 px-4 py-4">
              <input
                value={title}
                onChange={(event) => {
                  setTitle(event.target.value);
                  setDirty(true);
                }}
                placeholder="标题"
                className="rounded-lg border border-line bg-bg px-3 py-2 text-[14px] font-medium outline-none placeholder:text-muted focus:border-accent/60"
              />
              <textarea
                value={body}
                onChange={(event) => {
                  setBody(event.target.value);
                  setDirty(true);
                }}
                placeholder="正文…"
                className="min-h-[300px] flex-1 resize-none rounded-lg border border-line bg-bg px-3 py-3 text-[12px] leading-6 outline-none placeholder:text-muted focus:border-accent/60"
              />
              <p className="text-[11px] text-muted">
                正文 {body.length} 字。agent 改写还没接，等模型配置好再放进来。
              </p>
            </div>
          ) : (
            <div className="flex flex-1 items-center justify-center px-4 py-10 text-center text-[12px] text-muted">
              左边选一条草稿，或者从内容库「存为草稿」。
            </div>
          )}
        </section>
      </div>
    </Page>
  );
}
