"""本项目自己的接口层，统一挂在 /api/local 下。"""

from server.local.insights import router as insights_router

__all__ = ["insights_router"]
