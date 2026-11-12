import { useState } from "react";

import { formatCount, formatRelative } from "../lib/format";
import { noteMetrics, noteTitle } from "../lib/notes";
import type { Note } from "../lib/types";

type Props = {
  note: Note;
  onOpen: (note: Note) => void;
};

export default function NoteCard({ note, onOpen }: Props) {
  const metrics = noteMetrics(note);
  const [coverFailed, setCoverFailed] = useState(false);
  const showCover = note.cover_url && !coverFailed;

  return (
    <button
      type="button"
      onClick={() => onOpen(note)}
      className="group flex flex-col overflow-hidden rounded-xl border border-line bg-panel text-left transition-colors hover:border-accent/40"
    >
      <div className="relative aspect-[4/5] w-full overflow-hidden bg-panel-2">
        {showCover ? (
          <img
            src={note.cover_url}
            alt=""
            loading="lazy"
            onError={() => setCoverFailed(true)}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
          />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-1 px-2 text-center text-[10px] text-muted">
            <span>{note.note_type === "video" ? "视频" : "无封面"}</span>
            {note.image_count > 0 && <span>{note.image_count} 张图</span>}
          </div>
        )}
        {metrics.url && (
          <span className="absolute right-2 top-2 rounded bg-black/55 px-1.5 py-0.5 text-[10px] text-white/85">
            原文
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-2 px-3 py-3">
        <p className="line-clamp-2 min-h-[32px] text-[12px] leading-4">{noteTitle(note)}</p>
        <div className="flex items-center justify-between gap-2 text-[11px] text-muted">
          <span className="truncate">{note.author_name || "未知作者"}</span>
          <span className="shrink-0">{note.publish_text || formatRelative(note.created_at)}</span>
        </div>
        <div className="mt-auto flex items-center gap-3 text-[11px] text-muted">
          <span>赞 {formatCount(metrics.likes)}</span>
          <span>藏 {formatCount(metrics.collects)}</span>
          <span>评 {formatCount(metrics.comments)}</span>
        </div>
      </div>
    </button>
  );
}
