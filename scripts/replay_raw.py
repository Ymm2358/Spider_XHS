"""把 data/raw 的历史采集重放进 engine 库（data/engine.db）。

来源有两类：
- `data/raw/<date>/search_*.json`：CLI 搜索结果，顶层是 item 列表，文件名里带关键词；
- `data/raw/extension/**/*.json`：插件抓到的响应，`body` 是 JSON 字符串，里面有 homefeed / feed / search 的 items。

只重放元数据和指标，不下载图片。相对时间（"5天前"）按抓取时刻换算，不是按今天。
可重复执行：按 (platform, note_id) 覆盖更新，不会产生重复行。
"""

from __future__ import annotations

import argparse
import glob
import json
import os
import sys
from datetime import datetime
from pathlib import Path
from typing import Any, Optional
from urllib.parse import unquote

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from sqlalchemy import select  # noqa: E402

from server.engine.core.database import SessionLocal  # noqa: E402
from server.engine.models import Note  # noqa: E402
from server.engine.services.note_metrics import apply_projection, engagement, parse_publish_ts, snapshot_of  # noqa: E402
from xhsops.normalize import note_from_item  # noqa: E402

CLI_DIR = ROOT / "data" / "raw"
EXT_DIR = ROOT / "data" / "raw" / "extension"


def _capture_time_from_name(path: Path) -> Optional[datetime]:
    stem = path.stem
    tail = stem.rsplit("_", 1)[-1]
    if tail.isdigit() and len(tail) >= 9:
        return datetime.fromtimestamp(int(tail))
    return None


def _keyword_from_name(path: Path) -> str:
    parts = path.stem.split("_")
    if len(parts) < 4:
        return ""
    return unquote("_".join(parts[2:-1]))


def _load_cli_items() -> list[tuple[dict, str, datetime, str]]:
    rows: list[tuple[dict, str, datetime, str]] = []
    for path in sorted(glob.glob(str(CLI_DIR / "*" / "search_*.json"))):
        file_path = Path(path)
        try:
            payload = json.loads(file_path.read_text(encoding="utf-8"))
        except Exception as exc:
            print(f"[skip] {file_path.name}: {exc}")
            continue
        if not isinstance(payload, list):
            continue
        captured = _capture_time_from_name(file_path) or datetime.fromtimestamp(file_path.stat().st_mtime)
        keyword = _keyword_from_name(file_path)
        for item in payload:
            if isinstance(item, dict):
                rows.append((item, keyword, captured, "replay:search"))
    return rows


def _load_extension_items() -> list[tuple[dict, str, datetime, str]]:
    rows: list[tuple[dict, str, datetime, str]] = []
    for path in sorted(glob.glob(str(EXT_DIR / "**" / "*.json"), recursive=True)):
        file_path = Path(path)
        try:
            envelope = json.loads(file_path.read_text(encoding="utf-8"))
        except Exception:
            continue
        body = envelope.get("body") if isinstance(envelope, dict) else None
        if isinstance(body, str):
            try:
                body = json.loads(body)
            except Exception:
                continue
        if not isinstance(body, dict):
            continue
        data = body.get("data")
        if not isinstance(data, dict):
            continue
        items = data.get("items")
        if not isinstance(items, list) or not items:
            continue
        ts = envelope.get("ts")
        captured = datetime.fromtimestamp(ts / 1000 if isinstance(ts, (int, float)) and ts > 1e12 else (ts or file_path.stat().st_mtime))
        source = "replay:ext"
        for item in items:
            if isinstance(item, dict):
                rows.append((item, "", captured, source))
    return rows


def _normalized(item: dict, keyword: str, captured: datetime, source: str) -> Optional[dict[str, Any]]:
    card = item.get("note_card") or item.get("note") or {}
    if not isinstance(card, dict) or not card:
        if item.get("note_id"):
            card = item
        else:
            return None
    note = note_from_item(item, keyword=keyword, source=source)
    if not note or not note.get("note_id"):
        return None
    if not note.get("title") and not note.get("cover_url"):
        return None
    # 相对时间按抓取时刻换算，避免重放后所有笔记都变成「刚刚发布」
    publish_ts = parse_publish_ts(note.get("publish_text"), now=captured)
    if publish_ts:
        note["publish_ts"] = publish_ts
    note["_captured"] = captured
    return note


def _score(note: dict) -> float:
    return engagement(note.get("liked", 0), note.get("collected", 0), note.get("comment", 0), note.get("share", 0))


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--account-id", type=int, default=1)
    parser.add_argument("--user-id", type=int, default=1)
    parser.add_argument("--limit", type=int, default=0, help="只处理前 N 条，调试用")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    rows = _load_cli_items() + _load_extension_items()
    print(f"扫描到 {len(rows)} 条原始 item")

    best: dict[str, dict] = {}
    for item, keyword, captured, source in rows:
        note = _normalized(item, keyword, captured, source)
        if not note:
            continue
        note_id = note["note_id"]
        current = best.get(note_id)
        if current is None:
            best[note_id] = note
            continue
        # 同一篇笔记出现多次：保留指标最高的一份，关键词优先保留非空的
        if _score(note) > _score(current):
            note["keyword"] = note.get("keyword") or current.get("keyword", "")
            best[note_id] = note
        elif not current.get("keyword") and note.get("keyword"):
            current["keyword"] = note["keyword"]
        if note.get("publish_ts") and not current.get("publish_ts"):
            current["publish_ts"] = note["publish_ts"]
        if note["_captured"] < current["_captured"]:
            current["_captured"] = note["_captured"]

    unique = list(best.values())
    if args.limit:
        unique = unique[: args.limit]
    print(f"去重后 {len(unique)} 篇（原始 {len(rows)} 条）")
    if args.dry_run:
        for note in unique[:5]:
            print(json.dumps({k: note[k] for k in ("note_id", "title", "liked", "collected", "keyword", "publish_text")}, ensure_ascii=False))
        return 0

    db = SessionLocal()
    inserted = updated = 0
    try:
        existing = {
            note.note_id: note
            for note in db.scalars(select(Note).where(Note.user_id == args.user_id)).all()
        }
        for note in unique:
            target = existing.get(note["note_id"])
            is_new = target is None
            if is_new:
                target = Note(
                    user_id=args.user_id,
                    platform_account_id=args.account_id,
                    platform="xhs",
                    note_id=note["note_id"],
                )
                db.add(target)
                inserted += 1
            else:
                updated += 1
            target.raw_json = note.get("raw") if isinstance(note.get("raw"), dict) else {}
            apply_projection(
                target,
                {
                    "title": note.get("title"),
                    "content": note.get("desc"),
                    "author_id": note.get("author_id"),
                    "author_name": note.get("author_nick"),
                    "likes": note.get("liked"),
                    "collects": note.get("collected"),
                    "comments": note.get("comment"),
                    "shares": note.get("share"),
                    "type": note.get("note_type"),
                    "note_url": note.get("url"),
                    "cover_url": note.get("cover_url"),
                    "image_count": note.get("image_count"),
                    "publish_text": note.get("publish_text"),
                    "publish_ts": note.get("publish_ts"),
                },
                keyword=note.get("keyword") or "",
                now=note["_captured"],
            )
            target.created_at = note["_captured"] if is_new else target.created_at
            target.last_seen = note["_captured"]
            db.flush()
            db.add(snapshot_of(target))
        db.commit()

        count = len(db.scalars(select(Note.id).where(Note.user_id == args.user_id)).all())
        missing_ts = len(db.scalars(select(Note.id).where(Note.user_id == args.user_id, Note.publish_ts.is_(None))).all())
        missing_kw = len(db.scalars(select(Note.id).where(Note.user_id == args.user_id, Note.keyword == "")).all())
        print(f"完成：新增 {inserted}，更新 {updated}，库内共 {count} 条")
        print(f"缺发布时间 {missing_ts}，无关键词 {missing_kw}")
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main())
