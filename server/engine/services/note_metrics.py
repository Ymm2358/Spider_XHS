"""笔记字段投影与指标计算。

只做确定性计算，不调用模型。所有分数用于排序和比较，不追求绝对值准确：
- 互动数是平台展示值，有取整和延迟；
- 涨速用「互动 / 发布小时数」近似，重复快照后才准确。
"""

from __future__ import annotations

import re
import time
from datetime import datetime, timedelta
from typing import Any, Optional

# 收藏 > 评论 > 转发 > 点赞：收藏代表「有用」，评论代表「想聊」，点赞最廉价。
ENGAGEMENT_WEIGHTS = {"liked": 1.0, "collected": 3.0, "comment": 4.0, "share": 2.0}

_UNIT = {"万": 10_000, "w": 10_000, "W": 10_000, "亿": 100_000_000}
_COUNT_RE = re.compile(r"^(\d+(?:\.\d+)?)\s*([万wW亿]?)\s*\+?$")
_REL_RE = re.compile(r"(\d+)\s*(秒|分钟|小时|天|周|个月|月)前")
_DATE_RE = re.compile(r"^(\d{4})-(\d{1,2})-(\d{1,2})")
_SHORT_DATE_RE = re.compile(r"^(\d{1,2})-(\d{1,2})$")
_REL_SECONDS = {"秒": 1, "分钟": 60, "小时": 3600, "天": 86_400, "周": 604_800, "个月": 2_592_000, "月": 2_592_000}


def parse_count(value: Any) -> int:
    """'1.2万' / '10+' / 数字 统一转 int。"""
    if value is None or isinstance(value, bool):
        return 0
    if isinstance(value, (int, float)):
        return int(value)
    text = str(value).strip().replace(",", "").replace("+", "")
    if not text:
        return 0
    match = _COUNT_RE.match(text)
    if not match:
        return 0
    return int(float(match.group(1)) * _UNIT.get(match.group(2), 1))


def parse_publish_ts(text: Any, now: Optional[datetime] = None) -> Optional[int]:
    """把 '3天前' / '昨天 17:52' / '10-05' / '2026-10-05' 转成 epoch 秒。"""
    if not text:
        return None
    now = now or datetime.now()
    text = str(text).strip()
    if text in {"刚刚", "刚才"}:
        return int(now.timestamp())
    clock = re.search(r"(\d{1,2}):(\d{2})", text)
    if text.startswith("昨天") or text.startswith("前天"):
        base = now - timedelta(days=1 if text.startswith("昨天") else 2)
        if clock:
            base = base.replace(hour=int(clock.group(1)), minute=int(clock.group(2)), second=0, microsecond=0)
        return int(base.timestamp())

    rel = _REL_RE.search(text)
    if rel:
        return int((now - timedelta(seconds=int(rel.group(1)) * _REL_SECONDS[rel.group(2)])).timestamp())

    full = _DATE_RE.match(text)
    if full:
        year, month, day = (int(part) for part in full.groups())
        return int(datetime(year, month, day).timestamp())

    short = _SHORT_DATE_RE.match(text)
    if short:
        month, day = int(short.group(1)), int(short.group(2))
        candidate = datetime(now.year, month, day)
        if candidate > now + timedelta(days=1):
            candidate = candidate.replace(year=now.year - 1)
        return int(candidate.timestamp())

    return None


def corner_publish_text(card: dict[str, Any]) -> str:
    """搜索结果的发布时间藏在 corner_tag_info 里，type=publish_time。"""
    tags = card.get("corner_tag_info") or []
    if not isinstance(tags, list):
        return ""
    for tag in tags:
        if isinstance(tag, dict) and tag.get("type") == "publish_time" and tag.get("text"):
            return str(tag["text"])
    return ""


def engagement(liked: int, collected: int, comment: int, share: int) -> float:
    return (
        liked * ENGAGEMENT_WEIGHTS["liked"]
        + collected * ENGAGEMENT_WEIGHTS["collected"]
        + comment * ENGAGEMENT_WEIGHTS["comment"]
        + share * ENGAGEMENT_WEIGHTS["share"]
    )


def age_hours(publish_ts: Optional[int], now: Optional[float] = None) -> Optional[float]:
    if not publish_ts:
        return None
    return max(0.0, ((now or time.time()) - publish_ts) / 3600.0)


def velocity(eng: float, hours: Optional[float]) -> float:
    """每小时加权互动。少于 6 小时按 6 小时算，避免刚发布的笔记分数虚高。"""
    if hours is None:
        return 0.0
    return eng / max(hours, 6.0)


def rate(part: int, whole: int) -> float:
    if whole <= 0:
        return 0.0
    return round(part / whole, 4)


def apply_projection(note, normalized: dict[str, Any], *, keyword: str = "", now: Optional[datetime] = None) -> None:
    """把采集归一化结果写进 notes 的列。调用方负责 commit。"""
    from server.engine.core.time import shanghai_now

    note.title = str(normalized.get("title") or "")
    note.content = str(normalized.get("content") or "")
    note.author_id = str(normalized.get("author_id") or "")
    note.author_name = str(normalized.get("author_name") or "")
    note.liked = parse_count(normalized.get("likes"))
    note.collected = parse_count(normalized.get("collects"))
    note.comment = parse_count(normalized.get("comments"))
    note.share = parse_count(normalized.get("shares"))
    note.note_type = str(normalized.get("type") or normalized.get("note_type") or "")
    note.url = str(normalized.get("note_url") or "")
    note.cover_url = str(normalized.get("cover_url") or "")
    image_urls = [url for url in (normalized.get("image_urls") or []) if url]
    declared_images = normalized.get("image_count")
    note.image_count = int(declared_images) if isinstance(declared_images, (int, float)) else len(image_urls)

    publish_text = str(normalized.get("publish_text") or "")
    note.publish_text = publish_text
    publish_ts = normalized.get("publish_ts")
    if not isinstance(publish_ts, (int, float)) or publish_ts <= 0:
        publish_ts = parse_publish_ts(publish_text, now)
    if publish_ts:
        note.publish_ts = int(publish_ts)

    if keyword:
        note.keyword = keyword
    note.last_seen = shanghai_now()


def snapshot_of(note):
    """按当前列值生成一条快照，用来算互动增量。"""
    from server.engine.models import NoteSnapshot

    return NoteSnapshot(
        note_id=note.id,
        liked=note.liked,
        collected=note.collected,
        comment=note.comment,
        share=note.share,
    )
