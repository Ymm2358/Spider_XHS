import type { Note, RawNote } from "./types";

export type NoteMetrics = {
  likes: number;
  collects: number;
  comments: number;
  shares: number;
  url: string;
  tags: string[];
};

function toNumber(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function tagNames(raw: RawNote | null) {
  const source = raw?.tags ?? raw?.note_card?.tag_list ?? [];
  const names: string[] = [];
  for (const item of source) {
    if (typeof item === "string" && item) names.push(item);
    else if (item && typeof item === "object" && item.name) names.push(item.name);
  }
  return names;
}

/** 指标优先读 notes 表拍平的列，老数据回落到 raw_json。 */
export function noteMetrics(note: Note): NoteMetrics {
  const raw = note.raw_json;
  const interact = raw?.note_card?.interact_info;
  return {
    likes: note.liked || toNumber(raw?.likes) || toNumber(interact?.liked_count),
    collects: note.collected || toNumber(raw?.collects) || toNumber(interact?.collected_count),
    comments: note.comment || toNumber(raw?.comments) || toNumber(interact?.comment_count),
    shares: note.share || toNumber(raw?.shares) || toNumber(interact?.shared_count),
    url: note.url || raw?.note_url || "",
    tags: tagNames(raw)
  };
}

export function noteTitle(note: Note) {
  return note.title || note.raw_json?.note_card?.display_title || "无标题笔记";
}
