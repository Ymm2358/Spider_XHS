"""本项目自己的分析接口：哪些方向流量好、高分稿件长什么样。

只做确定性统计，不调用模型。样本不足时会如实返回样本数，不硬凑结论。
"""

from __future__ import annotations

import statistics
import time
from typing import Any, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from server.engine.core.database import get_db
from server.engine.core.deps import get_current_user
from server.engine.models import Note, Tag, User, note_tags
from server.engine.services.note_metrics import age_hours, engagement, parse_count, rate, velocity

router = APIRouter(prefix="/local", tags=["local"])

MIN_ENGAGEMENT = 100
MIN_AGE_HOURS = 3
NOVICE_FANS = 10_000


def _median(values: list[float]) -> float:
    return round(float(statistics.median(values)), 3) if values else 0.0


def _percentile(values: list[float], q: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    if len(ordered) == 1:
        return float(ordered[0])
    pos = (len(ordered) - 1) * max(0.0, min(1.0, q))
    low = int(pos)
    high = min(low + 1, len(ordered) - 1)
    return round(float(ordered[low] + (ordered[high] - ordered[low]) * (pos - low)), 3)


def _metrics(note: Note, now: float) -> dict[str, Any]:
    raw = note.raw_json if isinstance(note.raw_json, dict) else {}
    liked = note.liked or parse_count(raw.get("likes"))
    collected = note.collected or parse_count(raw.get("collects"))
    comment = note.comment or parse_count(raw.get("comments"))
    share = note.share or parse_count(raw.get("shares"))
    eng = engagement(liked, collected, comment, share)
    hours = age_hours(note.publish_ts, now)
    return {
        "liked": liked,
        "collected": collected,
        "comment": comment,
        "share": share,
        "engagement": round(eng, 1),
        "age_hours": round(hours, 1) if hours is not None else None,
        "velocity": round(velocity(eng, hours), 2),
        "collect_rate": rate(collected, liked),
        "comment_rate": rate(comment, liked),
    }


def _brief(note: Note, metrics: dict[str, Any], tags: list[str]) -> dict[str, Any]:
    return {
        "id": note.id,
        "note_id": note.note_id,
        "title": note.title,
        "author": note.author_name,
        "author_fans": note.author_fans,
        "url": note.url,
        "keyword": note.keyword,
        "publish_text": note.publish_text,
        "note_type": note.note_type,
        "image_count": note.image_count,
        "cover_url": note.cover_url,
        "tags": tags,
        **metrics,
    }


def _group_summary(rows: list[dict[str, Any]]) -> dict[str, Any]:
    dated = [row for row in rows if row["age_hours"] is not None]
    velocities = [row["velocity"] for row in dated]
    engagements = [row["engagement"] for row in rows]
    return {
        "notes": len(rows),
        "dated": len(dated),
        "median_engagement": _median(engagements),
        "p90_engagement": _percentile(engagements, 0.9),
        "median_velocity": _median(velocities),
        "p90_velocity": _percentile(velocities, 0.9),
        "median_collect_rate": _median([row["collect_rate"] for row in rows]),
        "median_comment_rate": _median([row["comment_rate"] for row in rows]),
        "video_share": round(sum(1 for row in rows if row["note_type"] == "video") / len(rows), 3) if rows else 0.0,
        "median_images": _median([float(row["image_count"] or 0) for row in rows if row["note_type"] != "video"]),
    }


def _structure(rows: list[dict[str, Any]]) -> dict[str, Any]:
    titles = [len(row["title"] or "") for row in rows]
    images = [row["image_count"] or 0 for row in rows if row["note_type"] != "video"]
    tag_counter: dict[str, int] = {}
    for row in rows:
        for tag in row["tags"]:
            tag_counter[tag] = tag_counter.get(tag, 0) + 1
    top_tags = sorted(tag_counter.items(), key=lambda item: item[1], reverse=True)[:8]
    return {
        "count": len(rows),
        "median_title_len": _median([float(value) for value in titles]),
        "median_images": _median([float(value) for value in images]),
        "video_share": round(sum(1 for row in rows if row["note_type"] == "video") / len(rows), 3) if rows else 0.0,
        "median_collect_rate": _median([row["collect_rate"] for row in rows]),
        "median_comment_rate": _median([row["comment_rate"] for row in rows]),
        "top_tags": [{"name": name, "count": count} for name, count in top_tags],
    }


@router.get("/insights")
def get_insights(
    days: int = Query(0, ge=0, le=365, description="0 表示不限时间"),
    keyword: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    now = time.time()
    statement = select(Note).where(Note.user_id == current_user.id)
    if keyword:
        statement = statement.where(Note.keyword == keyword)
    notes = db.scalars(statement).all()
    if days:
        cutoff = now - days * 86400
        notes = [note for note in notes if not note.publish_ts or note.publish_ts >= cutoff]

    tag_map: dict[int, list[str]] = {}
    if notes:
        note_ids = [note.id for note in notes]
        for note_id, name in db.execute(
            select(note_tags.c.note_id, Tag.name).join(Tag, Tag.id == note_tags.c.tag_id).where(
                note_tags.c.note_id.in_(note_ids)
            )
        ).all():
            tag_map.setdefault(note_id, []).append(name)

    rows = [_brief(note, _metrics(note, now), tag_map.get(note.id, [])) for note in notes]

    keywords: list[dict[str, Any]] = []
    for name in sorted({row["keyword"] for row in rows if row["keyword"]}):
        group = [row for row in rows if row["keyword"] == name]
        summary = _group_summary(group)
        summary["keyword"] = name
        summary["top_notes"] = sorted(group, key=lambda row: row["velocity"], reverse=True)[:3]
        summary["fans_known"] = sum(1 for row in group if row["author_fans"] is not None)
        summary["novice_hits"] = sum(
            1
            for row in group
            if row["author_fans"] is not None and row["author_fans"] <= NOVICE_FANS and row["engagement"] >= MIN_ENGAGEMENT
        )
        keywords.append(summary)
    keywords.sort(key=lambda item: (item["median_velocity"], item["median_engagement"]), reverse=True)

    dated = [row for row in rows if row["age_hours"] is not None and row["engagement"] >= MIN_ENGAGEMENT]
    dated.sort(key=lambda row: row["velocity"], reverse=True)
    top_count = max(1, int(len(dated) * 0.2)) if dated else 0
    top_rows = dated[:top_count]
    rest_rows = dated[top_count:]

    novice_hits = [
        row
        for row in dated
        if row["author_fans"] is not None and row["author_fans"] <= NOVICE_FANS
    ][:12]

    return {
        "generated_at": time.strftime("%Y-%m-%dT%H:%M:%S"),
        "window_days": days,
        "novice_fans": NOVICE_FANS,
        "sample": {
            "notes": len(rows),
            "dated": len([row for row in rows if row["age_hours"] is not None]),
            "ranked": len(dated),
            "keywords": len(keywords),
            "fans_known": len([row for row in rows if row["author_fans"] is not None]),
        },
        "overall": _group_summary(rows),
        "keywords": keywords,
        "structure": {"top": _structure(top_rows), "rest": _structure(rest_rows)},
        "top_notes": dated[:12],
        "novice_hits": novice_hits,
    }
