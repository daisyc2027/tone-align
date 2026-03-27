"""
ToneAlign Backend — FastAPI application entry point.

How to run locally:
  1. cd backend
  2. python -m venv .venv && source .venv/bin/activate   (Windows: .venv\\Scripts\\activate)
  3. pip install -r requirements.txt
  4. uvicorn app.main:app --reload --port 8000

Interactive API docs are available at:
  http://localhost:8000/docs    (Swagger UI)
  http://localhost:8000/redoc   (ReDoc)

The SQLite database file (tonealign.db) is created automatically in the
directory where you run uvicorn on first startup.
"""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.database import engine, Base, DATABASE_URL

# Import all models so SQLAlchemy registers them with Base before create_all()
import app.models  # noqa: F401

from app.routes import profile, session, training, calibration


# ── Lifespan ──────────────────────────────────────────────────────────────────
@asynccontextmanager
async def lifespan(app: FastAPI):
    """Create database tables on startup (idempotent — safe to run multiple times)."""
    Base.metadata.create_all(bind=engine)
    print(f"\n  [ToneAlign] Database: {DATABASE_URL}\n")
    yield
    # Nothing to tear down yet.
    # TODO: close connection pools / flush caches here if needed in production.


app = FastAPI(
    title="ToneAlign API",
    description=(
        "Backend for ToneAlign — a tinnitus-aware audio platform.\n\n"
        "Provides persistence for user profiles, sessions, and training results.\n\n"
        "**Note:** AI generation, hardware telemetry, and auth are not yet implemented."
    ),
    version="0.1.0",
    lifespan=lifespan,
)

# ── CORS ──────────────────────────────────────────────────────────────────────
# Dev defaults cover the Vite frontend at localhost:5173.
# To allow additional origins without changing code, set the CORS_ORIGINS
# environment variable to a comma-separated list, e.g.:
#   CORS_ORIGINS="https://myapp.com,https://staging.myapp.com"
import os as _os

_default_origins = [
    "http://localhost:5173",    # Vite (React frontend)
    "http://127.0.0.1:5173",
    "http://localhost:3000",    # alternate dev server
    "http://127.0.0.1:3000",
]
_extra = [o.strip() for o in _os.getenv("CORS_ORIGINS", "").split(",") if o.strip()]
_allowed_origins = list(dict.fromkeys(_default_origins + _extra))  # deduplicated, order preserved

app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Routers ───────────────────────────────────────────────────────────────────
app.include_router(profile.router)
app.include_router(session.router)
app.include_router(training.router)
app.include_router(calibration.router)

# ── Health / root ─────────────────────────────────────────────────────────────
@app.get("/health", tags=["Health"])
def health_check():
    return {"status": "ok", "service": "ToneAlign API", "version": "0.1.0"}


@app.get("/", tags=["Health"])
def root():
    return {
        "message": "ToneAlign API is running.",
        "docs": "http://localhost:8000/docs",
    }
