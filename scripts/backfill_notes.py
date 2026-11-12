"""把已经入库的 notes 从 raw_json 补投影到列上。

P2 之前入库的行只有 title/content/author_name，指标、发布时间、笔记类型都埋在
raw_json 里。这个脚本不联网，只做本地重算，可重复执行。
"""

from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from sqlalchemy import select  # noqa: E402

from server.engine.core.database import SessionLocal  # noqa: E402
from server.engine.models import Note  # noqa: E402
from server.engine.services.note_metrics import apply_projection, corner_publish_text, snapshot_of  # noqa: E402


def normalized_from_raw(note: Note) -> dict:
    raw = note.raw_json if isinstance(note.raw_json, dict) else {}
    card = raw.get("note_card") if isinstance(raw.get("note_card"), dict) else {}
    interact = card.get("interact_info") if isinstance(card.get("interact_info"), dict) else {}
    user = card.get("user") if isinstance(card.get("user"), dict) else {}
    cover = card.get("cover") if isinstance(card.get("cover"), dict) else {}
    images = card.get("image_list") if isinstance(card.get("image_list"), list) else []

    def pick(*values):
        for value in values:
            if value not in (None, ""):
                return value
        return ""

    return {
        "title": pick(note.title, card.get("display_title")),
        "content": pick(note.content, card.get("desc")),
        "author_id": pick(user.get("user_id"), user.get("id")),
        "author_name": pick(note.author_name, user.get("nickname"), user.get("nick_name")),
        "note_url": pick(raw.get("note_url")),
        "cover_url": pick(cover.get("url_default"), cover.get("url_pre")),
        "image_urls": [url for url in (image.get("url") for image in images if isinstance(image, dict)) if url],
        "likes": pick(raw.get("likes"), interact.get("liked_count")),
        "collects": pick(raw.get("collects"), interact.get("collected_count")),
        "comments": pick(raw.get("comments"), interact.get("comment_count")),
        "shares": pick(raw.get("shares"), interact.get("shared_count")),
        "type": pick(card.get("type")),
        "publish_text": corner_publish_text(card),
    }


def main() -> int:
    db = SessionLocal()
    try:
        notes = db.scalars(select(Note)).all()
        touched = 0
        for note in notes:
            normalized = normalized_from_raw(note)
            if not normalized["image_urls"] and note.cover_url:
                normalized["image_urls"] = [note.cover_url]
            apply_projection(note, normalized, keyword=note.keyword or "")
            db.add(snapshot_of(note))
            touched += 1
        db.commit()

        missing_publish = sum(1 for note in notes if not note.publish_ts)
        missing_keyword = sum(1 for note in notes if not note.keyword)
        print(f"notes={len(notes)} updated={touched} snapshots_created={len(notes)}")
        print(f"缺发布时间={missing_publish} 缺关键词={missing_keyword}")
        print(f"示例: liked={notes[0].liked if notes else 0} publish_text={notes[0].publish_text if notes else ''!r}")
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main())
