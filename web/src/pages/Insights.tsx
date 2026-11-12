import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";

import Empty from "../components/Empty";
import Page from "../components/Page";
import { api } from "../lib/api";
import { formatCount, formatTime } from "../lib/format";
import type { InsightNote, Insights, InsightStructure } from "../lib/types";

const WINDOWS = [
  { days: 7, label: "近 7 天" },
  { days: 30, label: "近 30 天" },
  { days: 0, label: "全部" }
];

function pct(value: number) {
  return `${(value * 100).toFixed(1)}%`;
}

function StructureRow({
  label,
  top,
  rest,
  format,
  pick
}: {
  label: string;
  top: InsightStructure;
  rest: InsightStructure;
  format: (value: number) => string;
  pick: (structure: InsightStructure) => number;
}) {
  return (
    <div className="grid grid-cols-[1fr_72px_72px] items-center gap-2 border-b border-line px-4 py-2 text-[11px] last:border-b-0">
      <span className="text-muted">{label}</span>
      <span className="text-right text-ink">{format(pick(top))}</span>
      <span className="text-right text-muted">{format(pick(rest))}</span>
    </div>
  );
}

function Thumb({ url }: { url: string }) {
  const [failed, setFailed] = useState(false);
  if (!url || failed) {
    return <div className="h-12 w-10 shrink-0 rounded bg-panel-2" />;
  }
  return (
    <div className="h-12 w-10 shrink-0 overflow-hidden rounded bg-panel-2">
      <img src={url} alt="" loading="lazy" onError={() => setFailed(true)} className="h-full w-full object-cover" />
    </div>
  );
}

function NoteRow({ note }: { note: InsightNote }) {
  return (
    <div className="flex items-start gap-3 px-4 py-2.5">
      <Thumb url={note.cover_url} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[12px]">{note.title || "无标题"}</div>
        <div className="mt-1 flex flex-wrap gap-2 text-[10px] text-muted">
          <span>{note.author || "未知作者"}</span>
          {note.author_fans !== null && <span>{formatCount(note.author_fans)} 粉</span>}
          <span>赞 {formatCount(note.liked)}</span>
          <span>藏 {formatCount(note.collected)}</span>
          <span>评 {formatCount(note.comment)}</span>
          <span className="text-accent">{note.velocity}/h</span>
          {note.keyword && <span>{note.keyword}</span>}
        </div>
      </div>
      {note.url && (
        <a
          href={note.url}
          target="_blank"
          rel="noreferrer"
          className="shrink-0 rounded border border-line px-2 py-0.5 text-[10px] text-muted hover:text-ink"
        >
          原文
        </a>
      )}
    </div>
  );
}

export default function Insights() {
  const [days, setDays] = useState(0);
  const [data, setData] = useState<Insights | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setData(await api.get<Insights>(`/local/insights?days=${days}`));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    void load();
  }, [load]);

  const sample = data?.sample;
  const thin = (sample?.ranked ?? 0) < 200;

  return (
    <Page
      title="分析"
      description="同一批采集里，谁跑得比同组快、为什么快。样本不够时会直接告诉你，不硬凑结论。"
      actions={
        <div className="flex items-center gap-1.5">
          {WINDOWS.map((item) => (
            <button
              key={item.days}
              type="button"
              onClick={() => setDays(item.days)}
              className={[
                "rounded-md border px-2.5 py-1 text-[11px]",
                days === item.days ? "border-accent/50 bg-accent-soft text-white" : "border-line text-muted hover:text-ink"
              ].join(" ")}
            >
              {item.label}
            </button>
          ))}
        </div>
      }
    >
      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[12px] text-red-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-line bg-panel px-4 py-10 text-center text-[12px] text-muted">
          计算中…
        </div>
      ) : !data || sample?.notes === 0 ? (
        <Empty title="还没有可分析的数据" description="先去「采集」跑一次关键词搜索，回来这里就有对比了。" />
      ) : (
        <>
          <div className="rounded-xl border border-line bg-panel px-4 py-3 text-[11px] leading-6 text-muted">
            样本 {sample?.notes} 条，{sample?.dated} 条有发布时间，{sample?.ranked} 条够格排名（互动 ≥ 100 且发布 ≥ 3 小时）；
            其中 {sample?.fans_known} 条知道作者粉丝数（≤ {formatCount(data.novice_fans)} 算小号）。
            涨速 = 加权互动 ÷ 发布小时数，同关键词内才有可比性；累计赞高的多半是老笔记，不代表跑得快。
            {thin && <span className="ml-1 text-amber-300">样本还在攒，结论只当参考。</span>}
          </div>

          <section className="overflow-hidden rounded-xl border border-line bg-panel">
            <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
              <h3 className="text-[13px] font-medium">关键词对比</h3>
              <span className="text-[11px] text-muted">按中位涨速排序</span>
            </div>
            {data.keywords.length === 0 ? (
              <div className="px-4 py-8 text-center text-[11px] text-muted">
                还没有带关键词的数据。新采集的笔记会自动记下关键词。
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-[11px]">
                  <thead>
                    <tr className="border-b border-line text-left text-muted">
                      <th className="px-4 py-2 font-normal">关键词</th>
                      <th className="px-2 py-2 text-right font-normal">样本</th>
                      <th className="px-2 py-2 text-right font-normal">中位互动</th>
                      <th className="px-2 py-2 text-right font-normal">P90 互动</th>
                      <th className="px-2 py-2 text-right font-normal">中位涨速</th>
                      <th className="px-2 py-2 text-right font-normal">藏赞比</th>
                      <th className="px-2 py-2 text-right font-normal">评赞比</th>
                      <th className="px-2 py-2 text-right font-normal">图片数</th>
                      <th className="px-2 py-2 text-right font-normal">小号爆款</th>
                      <th className="px-4 py-2 text-right font-normal">视频占比</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.keywords.map((row) => (
                      <tr key={row.keyword} className="border-b border-line/60 last:border-b-0">
                        <td className="px-4 py-2">{row.keyword}</td>
                        <td className="px-2 py-2 text-right text-muted">{row.notes}</td>
                        <td className="px-2 py-2 text-right">{formatCount(row.median_engagement)}</td>
                        <td className="px-2 py-2 text-right text-muted">{formatCount(row.p90_engagement)}</td>
                        <td className="px-2 py-2 text-right text-accent">{row.median_velocity}</td>
                        <td className="px-2 py-2 text-right text-muted">{pct(row.median_collect_rate)}</td>
                        <td className="px-2 py-2 text-right text-muted">{pct(row.median_comment_rate)}</td>
                        <td className="px-2 py-2 text-right text-muted">{row.median_images}</td>
                        <td className="px-2 py-2 text-right">
                          {row.fans_known === 0 ? (
                            <span className="text-muted">—</span>
                          ) : (
                            <span className={row.novice_hits > 0 ? "text-emerald-300" : "text-muted"}>
                              {row.novice_hits}/{row.fans_known}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2 text-right text-muted">{pct(row.video_share)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="px-4 pb-3 text-[10px] leading-5 text-muted">
              「小号爆款」= 知道粉丝数且 ≤ 1 万的笔记里，互动过 100 的条数 / 知道粉丝数的条数。粉丝数只覆盖了一部分作者，比例会偏低。
            </p>
          </section>

          <div className="grid gap-4 lg:grid-cols-[1fr_1.1fr]">
            <section className="overflow-hidden rounded-xl border border-line bg-panel">
              <div className="border-b border-line px-4 py-2.5">
                <h3 className="text-[13px] font-medium">跑得快的稿件长什么样</h3>
                <p className="mt-1 text-[11px] text-muted">
                  前 20% 和其余稿件的结构对比。差异明显的那几项，就是可以照着做的部分。
                </p>
              </div>
              <div className="grid grid-cols-[1fr_72px_72px] gap-2 border-b border-line px-4 py-2 text-[10px] text-muted">
                <span>指标</span>
                <span className="text-right">前 20%</span>
                <span className="text-right">其余</span>
              </div>
              <StructureRow label="标题字数" top={data.structure.top} rest={data.structure.rest} format={(value) => value.toFixed(0)} pick={(s) => s.median_title_len} />
              <StructureRow label="图片数" top={data.structure.top} rest={data.structure.rest} format={(value) => value.toFixed(1)} pick={(s) => s.median_images} />
              <StructureRow label="视频占比" top={data.structure.top} rest={data.structure.rest} format={pct} pick={(s) => s.video_share} />
              <StructureRow label="藏赞比" top={data.structure.top} rest={data.structure.rest} format={pct} pick={(s) => s.median_collect_rate} />
              <StructureRow label="评赞比" top={data.structure.top} rest={data.structure.rest} format={pct} pick={(s) => s.median_comment_rate} />

              <div className="px-4 py-3">
                <div className="text-[11px] text-muted">高分稿件的标签</div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {data.structure.top.top_tags.length === 0 ? (
                    <span className="text-[11px] text-muted">标签还没采到</span>
                  ) : (
                    data.structure.top.top_tags.map((tag) => (
                      <span key={tag.name} className="rounded-full border border-line px-2 py-0.5 text-[10px] text-muted">
                        #{tag.name} × {tag.count}
                      </span>
                    ))
                  )}
                </div>
              </div>
            </section>

            <section className="overflow-hidden rounded-xl border border-line bg-panel">
              <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
                <h3 className="text-[13px] font-medium">涨得最快</h3>
                <Link to="/library" className="text-[11px] text-muted hover:text-ink">
                  去内容库 →
                </Link>
              </div>
              {data.top_notes.length === 0 ? (
                <div className="px-4 py-8 text-center text-[11px] text-muted">还没有够格的样本。</div>
              ) : (
                <div className="max-h-[360px] divide-y divide-line overflow-auto">
                  {data.top_notes.map((note) => (
                    <NoteRow key={note.id} note={note} />
                  ))}
                </div>
              )}
            </section>
          </div>

          <section className="overflow-hidden rounded-xl border border-line bg-panel">
            <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
              <div>
                <h3 className="text-[13px] font-medium">小号爆款</h3>
                <p className="mt-1 text-[11px] text-muted">
                  粉丝 ≤ 1 万却跑出高互动。这类才学得会——大号发什么都高，不构成方法。
                </p>
              </div>
              <span className="text-[11px] text-muted">{data.novice_hits.length} 条</span>
            </div>
            {data.novice_hits.length === 0 ? (
              <div className="px-4 py-8 text-center text-[11px] text-muted">
                还没有覆盖到小号作者。粉丝数要靠 `xhsops enrich` 低频补。
              </div>
            ) : (
              <div className="grid divide-y divide-line md:grid-cols-2 md:divide-y-0">
                {data.novice_hits.map((note) => (
                  <NoteRow key={note.id} note={note} />
                ))}
              </div>
            )}
          </section>

          <p className="text-[11px] text-muted">生成于 {formatTime(data.generated_at)}</p>
        </>
      )}
    </Page>
  );
}
