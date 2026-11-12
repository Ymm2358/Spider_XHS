import { useCallback, useEffect, useMemo, useState } from "react";

import Empty from "../components/Empty";
import Modal from "../components/Modal";
import NoteCard from "../components/NoteCard";
import Page from "../components/Page";
import { api } from "../lib/api";
import { formatCount, formatTime } from "../lib/format";
import { noteMetrics, noteTitle } from "../lib/notes";
import type { Note, NoteSort, Page as PageData, Tag } from "../lib/types";

const PAGE_SIZE = 24;

const SORTS: Array<{ key: NoteSort; label: string; hint: string }> = [
  { key: "latest", label: "最新入库", hint: "按入库时间" },
  { key: "engagement", label: "加权互动", hint: "赞1 藏3 评4 转2" },
  { key: "velocity", label: "涨速", hint: "每小时互动" },
  { key: "collect_rate", label: "藏赞比", hint: "收藏 / 点赞" },
  { key: "comment_rate", label: "评赞比", hint: "评论 / 点赞" }
];

export default function Library() {
  const [keyword, setKeyword] = useState("");
  const [query, setQuery] = useState("");
  const [tagId, setTagId] = useState<number | null>(null);
  const [sort, setSort] = useState<NoteSort>("latest");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<PageData<Note> | null>(null);
  const [tags, setTags] = useState<Tag[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [flash, setFlash] = useState("");
  const [detail, setDetail] = useState<Note | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(keyword.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [keyword]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ page: String(page), page_size: String(PAGE_SIZE), sort });
      if (query) params.set("q", query);
      if (tagId !== null) params.set("tag_id", String(tagId));
      setData(await api.get<PageData<Note>>(`/notes?${params.toString()}`));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [page, query, tagId, sort]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    api
      .get<PageData<Tag>>("/tags?page_size=100")
      .then((result) => setTags(result.items))
      .catch(() => setTags([]));
  }, []);

  const openDetail = async (note: Note) => {
    setDetail(note);
    try {
      setDetail(await api.get<Note>(`/notes/${note.id}`));
    } catch {
      // 列表数据已经够看，详情请求失败就保持原样
    }
  };

  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const detailMetrics = useMemo(() => (detail ? noteMetrics(detail) : null), [detail]);

  const saveAsDraft = async () => {
    if (!detail) return;
    setBusy(true);
    try {
      await api.post("/drafts", { platform: "xhs", source_note_id: detail.id });
      setFlash("已存入草稿，去「写稿」里编辑");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!detail) return;
    if (!window.confirm(`删除「${noteTitle(detail)}」？本地记录的笔记和图片会一起删掉。`)) return;
    setBusy(true);
    try {
      await api.delete(`/notes/${detail.id}`);
      setDetail(null);
      setFlash("已删除");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page
      title="内容库"
      description="采集进来的笔记统一存在这里。指标来自采集时的原始响应，后面补字段也不会影响这一页。"
      actions={
        <span className="rounded-lg border border-line px-3 py-1.5 text-[12px] text-muted">共 {total} 条</span>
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

      <div className="flex flex-wrap items-center gap-2">
        <input
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          placeholder="搜标题、作者、正文"
          className="min-w-[220px] flex-1 rounded-lg border border-line bg-bg px-3 py-2 text-[12px] outline-none placeholder:text-muted focus:border-accent/60"
        />
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setTagId(null);
              setPage(1);
            }}
            className={[
              "rounded-full border px-2.5 py-1 text-[11px]",
              tagId === null ? "border-accent/50 bg-accent-soft text-white" : "border-line text-muted hover:text-ink"
            ].join(" ")}
          >
            全部
          </button>
          {tags.map((tag) => (
            <button
              key={tag.id}
              type="button"
              onClick={() => {
                setTagId(tag.id);
                setPage(1);
              }}
              className={[
                "rounded-full border px-2.5 py-1 text-[11px]",
                tagId === tag.id
                  ? "border-accent/50 bg-accent-soft text-white"
                  : "border-line text-muted hover:text-ink"
              ].join(" ")}
            >
              {tag.name}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-[11px] text-muted">排序</span>
        {SORTS.map((item) => (
          <button
            key={item.key}
            type="button"
            title={item.hint}
            onClick={() => {
              setSort(item.key);
              setPage(1);
            }}
            className={[
              "rounded-md border px-2.5 py-1 text-[11px]",
              sort === item.key
                ? "border-accent/50 bg-accent-soft text-white"
                : "border-line text-muted hover:text-ink"
            ].join(" ")}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="rounded-xl border border-line bg-panel px-4 py-10 text-center text-[12px] text-muted">
          加载中…
        </div>
      ) : !data || data.items.length === 0 ? (
        <Empty
          title={query || tagId !== null ? "没有匹配的笔记" : "内容库还是空的"}
          description={
            query || tagId !== null
              ? "换个关键词或标签试试。"
              : "去「采集」页跑一次关键词搜索，入库的笔记会出现在这里。"
          }
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {data.items.map((note) => (
            <NoteCard key={note.id} note={note} onOpen={openDetail} />
          ))}
        </div>
      )}

      {total > PAGE_SIZE && (
        <div className="flex items-center justify-between text-[11px] text-muted">
          <span>
            第 {page} / {totalPages} 页
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              className="rounded-md border border-line px-3 py-1 disabled:opacity-40"
            >
              上一页
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
              className="rounded-md border border-line px-3 py-1 disabled:opacity-40"
            >
              下一页
            </button>
          </div>
        </div>
      )}

      <Modal open={detail !== null} title="笔记详情" onClose={() => setDetail(null)} width={720}>
        {detail && detailMetrics && (
          <div className="flex max-h-[70vh] flex-col gap-4 overflow-auto">
            <div className="grid gap-4 sm:grid-cols-[180px_1fr]">
              <div className="overflow-hidden rounded-lg border border-line bg-panel-2">
                {detail.cover_url ? (
                  <img src={detail.cover_url} alt="" className="h-full w-full object-cover" />
                ) : (
                  <div className="flex aspect-[4/5] items-center justify-center text-[11px] text-muted">无封面</div>
                )}
              </div>
              <div className="min-w-0">
                <h4 className="text-[14px] font-medium leading-6">{noteTitle(detail)}</h4>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-muted">
                  <span>{detail.author_name || "未知作者"}</span>
                  <span className="text-line">·</span>
                  <span>入库 {formatTime(detail.created_at)}</span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-muted">
                  {detail.publish_text && <span>发布 {detail.publish_text}</span>}
                  {detail.keyword && <span>关键词 {detail.keyword}</span>}
                  {detail.note_type && <span>{detail.note_type === "video" ? "视频" : "图文"}</span>}
                  {detail.image_count > 0 && <span>{detail.image_count} 图</span>}
                </div>
                <div className="mt-3 grid grid-cols-4 gap-2">
                  {[
                    { label: "赞", value: detailMetrics.likes },
                    { label: "藏", value: detailMetrics.collects },
                    { label: "评", value: detailMetrics.comments },
                    { label: "转", value: detailMetrics.shares }
                  ].map((item) => (
                    <div key={item.label} className="rounded-lg bg-panel-2 px-2 py-2 text-center">
                      <div className="text-[13px] font-medium">{formatCount(item.value)}</div>
                      <div className="mt-0.5 text-[10px] text-muted">{item.label}</div>
                    </div>
                  ))}
                </div>
                <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-muted">
                  <span>涨速 {detail.velocity}/h</span>
                  <span>藏赞比 {(detail.collect_rate * 100).toFixed(1)}%</span>
                  <span>评赞比 {(detail.comment_rate * 100).toFixed(1)}%</span>
                </div>
                {detailMetrics.tags.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {detailMetrics.tags.map((tag) => (
                      <span key={tag} className="rounded-full border border-line px-2 py-0.5 text-[10px] text-muted">
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {detail.content ? (
              <p className="whitespace-pre-wrap rounded-lg bg-panel-2 px-3 py-3 text-[12px] leading-6 text-ink/90">
                {detail.content}
              </p>
            ) : (
              <p className="rounded-lg border border-dashed border-line px-3 py-3 text-[11px] leading-5 text-muted">
                搜索结果不带正文，这条只有标题和指标。要正文得单条请求详情，后面接 P2 时一起补。
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void saveAsDraft()}
                disabled={busy}
                className="rounded-lg bg-accent px-3 py-1.5 text-[12px] font-medium text-white disabled:opacity-50"
              >
                存为草稿
              </button>
              {detailMetrics.url && (
                <a
                  href={detailMetrics.url}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-lg border border-line px-3 py-1.5 text-[12px] text-muted hover:text-ink"
                >
                  打开原文
                </a>
              )}
              <button
                type="button"
                onClick={() => void remove()}
                disabled={busy}
                className="ml-auto rounded-lg border border-line px-3 py-1.5 text-[12px] text-muted hover:border-red-500/40 hover:text-red-300 disabled:opacity-50"
              >
                删除
              </button>
            </div>

            <details className="rounded-lg border border-line bg-panel-2 px-3 py-2 text-[11px] text-muted">
              <summary className="cursor-pointer select-none">原始字段</summary>
              <pre className="mt-2 max-h-[200px] overflow-auto whitespace-pre-wrap break-all text-[10px] leading-5">
                {JSON.stringify(detail.raw_json, null, 2)}
              </pre>
            </details>
          </div>
        )}
      </Modal>
    </Page>
  );
}
