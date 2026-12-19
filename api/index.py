"""Serve the API on the same origin as the Vite build."""
import os

if os.getenv("VERCEL"):
    if not os.getenv("SECRET_KEY") or not os.getenv("DATABASE_URL", "").startswith(
        ("postgres://", "postgresql://", "postgresql+psycopg://")
    ):
        raise RuntimeError("Configure SECRET_KEY and a hosted PostgreSQL DATABASE_URL.")
    if not os.getenv("FRONTEND_ORIGIN"):
        os.environ["FRONTEND_ORIGIN"] = "https://" + os.environ["VERCEL_PROJECT_PRODUCTION_URL"]
    os.environ.setdefault("GEMINI_ENABLED", "false")

from backend.app.main import app

__all__ = ["app"]
