"""
seed.py — populate the ToneAlign database with a realistic demo dataset.

Usage (from the backend/ directory, with the venv active):

    python seed.py              # insert demo data (skips if already present)
    python seed.py --reset      # drop all rows first, then re-seed
    python seed.py --dry-run    # print what would be inserted, no writes

The script targets the same SQLite file used by the running server
(tonealign.db in the current directory), so you can seed while the server
is stopped and immediately start it afterwards.
"""

import argparse
import sys
from datetime import datetime, timedelta, timezone

# ── Bootstrap the app so models + engine are available ───────────────────────
# Make sure this script is run from the backend/ directory so that the
# 'app' package is on the Python path.
import app.models  # noqa: F401 — registers all ORM classes with Base
from app.database import engine, Base, SessionLocal
from app.models.profile import UserProfile
from app.models.session import ToneSession
from app.models.training import TrainingResult

# ── Demo data ─────────────────────────────────────────────────────────────────

DEMO_USER_ID = "usr_demo"

DEMO_PROFILE = dict(
    user_id                = DEMO_USER_ID,
    display_name           = "Alex Rivera",
    age_group              = "18-24",
    tinnitus_frequency_hz  = 8000.0,
    nearest_supported_band = "7.5–8.5 kHz",
    preferred_mode         = "passive",
    calming_style          = "nature-ambient",
    notch_depth_db         = 20.0,
)

def _ago(**kwargs) -> datetime:
    """Return a UTC datetime offset from now."""
    return datetime.now(timezone.utc) - timedelta(**kwargs)

DEMO_SESSIONS = [
    dict(
        session_id             = "sess_demo_001",
        user_id                = DEMO_USER_ID,
        mode                   = "passive",
        status                 = "completed",
        start_time             = _ago(days=6, hours=1),
        end_time               = _ago(days=6),
        duration_seconds       = 1320.0,   # 22 min
        blocked_band_low_hz    = 7500.0,
        blocked_band_high_hz   = 8500.0,
        predicted_relief_score = 0.68,
        average_gsr            = 0.41,
        notes                  = "First passive session. User reported mild relief.",
    ),
    dict(
        session_id             = "sess_demo_002",
        user_id                = DEMO_USER_ID,
        mode                   = "training",
        status                 = "completed",
        start_time             = _ago(days=5, hours=0, minutes=40),
        end_time               = _ago(days=5),
        duration_seconds       = 600.0,    # 10 min
        blocked_band_low_hz    = None,
        blocked_band_high_hz   = None,
        predicted_relief_score = None,
        average_gsr            = 0.39,
        notes                  = None,
    ),
    dict(
        session_id             = "sess_demo_003",
        user_id                = DEMO_USER_ID,
        mode                   = "passive",
        status                 = "completed",
        start_time             = _ago(days=4, hours=1),
        end_time               = _ago(days=4),
        duration_seconds       = 1800.0,   # 30 min
        blocked_band_low_hz    = 7500.0,
        blocked_band_high_hz   = 8500.0,
        predicted_relief_score = 0.74,
        average_gsr            = 0.37,
        notes                  = "Longer session. Notable stress spike at ~8 min, adapted.",
    ),
    dict(
        session_id             = "sess_demo_004",
        user_id                = DEMO_USER_ID,
        mode                   = "training",
        status                 = "completed",
        start_time             = _ago(days=3, hours=0, minutes=50),
        end_time               = _ago(days=3),
        duration_seconds       = 720.0,    # 12 min
        blocked_band_low_hz    = None,
        blocked_band_high_hz   = None,
        predicted_relief_score = None,
        average_gsr            = 0.40,
        notes                  = None,
    ),
    dict(
        session_id             = "sess_demo_005",
        user_id                = DEMO_USER_ID,
        mode                   = "passive",
        status                 = "completed",
        start_time             = _ago(days=1, hours=0, minutes=30),
        end_time               = _ago(days=1),
        duration_seconds       = 1080.0,   # 18 min
        blocked_band_low_hz    = 7500.0,
        blocked_band_high_hz   = 8500.0,
        predicted_relief_score = 0.71,
        average_gsr            = 0.38,
        notes                  = None,
    ),
]

DEMO_TRAINING_RESULTS = [
    dict(
        session_id               = "sess_demo_002",
        user_id                  = DEMO_USER_ID,
        game_type                = "frequency_discrimination",
        score                    = 210,
        streak                   = 3,
        accuracy                 = 74.0,
        average_reaction_time_ms = 1240.0,
        difficulty_reached       = 2,
        rounds_completed         = 15,
    ),
    dict(
        session_id               = "sess_demo_004",
        user_id                  = DEMO_USER_ID,
        game_type                = "frequency_discrimination",
        score                    = 280,
        streak                   = 4,
        accuracy                 = 68.0,
        average_reaction_time_ms = 1080.0,
        difficulty_reached       = 2,
        rounds_completed         = 15,
    ),
    dict(
        session_id               = None,
        user_id                  = DEMO_USER_ID,
        game_type                = "frequency_discrimination",
        score                    = 420,
        streak                   = 5,
        accuracy                 = 80.0,
        average_reaction_time_ms = 920.0,
        difficulty_reached       = 3,
        rounds_completed         = 15,
    ),
]

# ── Helpers ───────────────────────────────────────────────────────────────────

def _exists(db, model, **filters) -> bool:
    return db.query(model).filter_by(**filters).first() is not None


def _print(msg: str, dry_run: bool = False) -> None:
    prefix = "[dry-run] " if dry_run else ""
    print(f"  {prefix}{msg}")


# ── Core seeding logic ────────────────────────────────────────────────────────

def reset(db) -> None:
    """Delete all rows from the three demo tables (not the tables themselves)."""
    deleted = db.query(TrainingResult).filter_by(user_id=DEMO_USER_ID).delete()
    print(f"  Deleted {deleted} training result(s).")
    deleted = db.query(ToneSession).filter_by(user_id=DEMO_USER_ID).delete()
    print(f"  Deleted {deleted} session(s).")
    deleted = db.query(UserProfile).filter_by(user_id=DEMO_USER_ID).delete()
    print(f"  Deleted {deleted} profile(s).")
    db.commit()


def seed(db, dry_run: bool = False) -> dict:
    counts = {"profile": 0, "sessions": 0, "training": 0,
              "skipped_profile": 0, "skipped_sessions": 0, "skipped_training": 0}

    # Profile
    if _exists(db, UserProfile, user_id=DEMO_USER_ID):
        _print(f"Profile '{DEMO_USER_ID}' already exists — skipped.", dry_run)
        counts["skipped_profile"] += 1
    else:
        _print(f"Creating profile for '{DEMO_USER_ID}' ({DEMO_PROFILE['display_name']})…", dry_run)
        if not dry_run:
            db.add(UserProfile(**DEMO_PROFILE))
            db.commit()
        counts["profile"] += 1

    # Sessions
    for s in DEMO_SESSIONS:
        if _exists(db, ToneSession, session_id=s["session_id"]):
            _print(f"Session '{s['session_id']}' already exists — skipped.", dry_run)
            counts["skipped_sessions"] += 1
        else:
            _print(f"Creating session '{s['session_id']}' ({s['mode']}, {int((s['duration_seconds'] or 0) / 60)} min)…", dry_run)
            if not dry_run:
                db.add(ToneSession(**s))
                db.commit()
            counts["sessions"] += 1

    # Training results
    for t in DEMO_TRAINING_RESULTS:
        # Training results have no unique ID we control, so key by session_id + game_type
        existing_query = db.query(TrainingResult).filter_by(
            session_id=t["session_id"],
            game_type=t["game_type"],
            user_id=DEMO_USER_ID,
        )
        if t["session_id"] and existing_query.first():
            _print(f"Training result for session '{t['session_id']}' already exists — skipped.", dry_run)
            counts["skipped_training"] += 1
        else:
            _print(f"Creating training result (score={t['score']}, accuracy={t['accuracy']}%, difficulty={t['difficulty_reached']})…", dry_run)
            if not dry_run:
                db.add(TrainingResult(**t))
                db.commit()
            counts["training"] += 1

    return counts


# ── Entry point ───────────────────────────────────────────────────────────────

def main() -> None:
    parser = argparse.ArgumentParser(description="Seed ToneAlign demo data.")
    parser.add_argument("--reset",   action="store_true", help="Delete existing demo data before seeding.")
    parser.add_argument("--dry-run", action="store_true", help="Print what would be inserted without writing.")
    args = parser.parse_args()

    # Ensure tables exist
    Base.metadata.create_all(bind=engine)

    db = SessionLocal()
    try:
        print("ToneAlign seed script")
        print("=" * 40)

        if args.reset and not args.dry_run:
            print("Resetting existing demo data…")
            reset(db)

        print(f"\nSeeding demo user '{DEMO_USER_ID}'…")
        counts = seed(db, dry_run=args.dry_run)

        print()
        print("Done.")
        if args.dry_run:
            print("(dry-run — nothing was written)")
        else:
            print(f"  Created : {counts['profile']} profile, {counts['sessions']} session(s), {counts['training']} training result(s)")
            print(f"  Skipped : {counts['skipped_profile']} profile, {counts['skipped_sessions']} session(s), {counts['skipped_training']} training result(s)")
        print()
        print(f"  User ID  : {DEMO_USER_ID}")
        print(f"  API docs : http://localhost:8000/docs")

    finally:
        db.close()


if __name__ == "__main__":
    main()
