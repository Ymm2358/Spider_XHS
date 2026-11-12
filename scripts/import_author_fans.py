"""把旧库 `data/xhs.db` 里已经补过的作者粉丝数搬到 engine 库。

`authors` 是之前低频调用 `get_user_info` 攒下来的缓存，不在 `data/raw` 里，
重放拿不到。这个脚本只按 author_id 对齐，不动其他字段，可重复执行。

用法：.venv\\Scripts\\python scripts\\import_author_fans.py
"""

from __future__ import annotations

import sqlite3
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from sqlalchemy import select  # noqa: E402

from server.engine.core.database import SessionLocal  # noqa: E402
from server.engine.models import Note  # noqa: E402

OLD_DB = ROOT / "data" / "xhs.db"


def main() -> int:
    if not OLD_DB.exists():
        print(f"找不到旧库：{OLD_DB}")
        return 1

    old = sqlite3.connect(OLD_DB)
    authors = {row[0]: row[1] for row in old.execute("select author_id, fans from authors where fans is not null")}
    old.close()
    print(f"旧库有粉丝数的作者：{len(authors)}")

    db = SessionLocal()
    try:
        touched = 0
        notes = db.scalars(select(Note).where(Note.author_id.in_(list(authors.keys())))).all()
        for note in notes:
            fans = authors.get(note.author_id)
            if fans is None or note.author_fans == fans:
                continue
            note.author_fans = int(fans)
            touched += 1
        db.commit()
        known = len(db.scalars(select(Note.id).where(Note.author_fans.is_not(None))).all())
        print(f"更新 {touched} 条，现在有粉丝数的笔记 {known} 条")
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main())
