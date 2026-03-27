"""
database.py — SQLAlchemy engine, session factory, and dependency injection.

Database file location
----------------------
Default:  <backend>/data/tonealign.db

The path is resolved relative to THIS FILE (database.py), not the working
directory where uvicorn is launched. This prevents the "readonly database"
error that occurs when SQLite tries to open a relative path in a directory
the process cannot write to.

Override via environment variable if needed:
    DATABASE_URL="sqlite:////absolute/path/to/mydb.db" uvicorn app.main:app

TODO: Switch DATABASE_URL to PostgreSQL for production deployment.
"""

import os
from pathlib import Path
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base

# ── Resolve database path ─────────────────────────────────────────────────────
# __file__ → backend/app/database.py
# .parent  → backend/app/
# .parent  → backend/
_BACKEND_DIR = Path(__file__).resolve().parent.parent
_DATA_DIR    = _BACKEND_DIR / "data"
_DATA_DIR.mkdir(parents=True, exist_ok=True)   # create data/ if it doesn't exist

_DEFAULT_DB_URL = f"sqlite:///{_DATA_DIR / 'tonealign.db'}"
DATABASE_URL    = os.getenv("DATABASE_URL", _DEFAULT_DB_URL)

# ── Engine ────────────────────────────────────────────────────────────────────
# check_same_thread=False is required for SQLite with FastAPI's threaded request handling
engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {},
    echo=False,  # set True to log every SQL statement during development
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()


def get_db():
    """FastAPI dependency — yields a database session and closes it after the request."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
