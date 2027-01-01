"""Chat history database: SQLite by default, PostgreSQL when DATABASE_URL is set."""

import json
import os
from functools import lru_cache

from dotenv import load_dotenv
from sqlalchemy import DateTime, create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.pool import NullPool

load_dotenv()

DEFAULT_DATABASE_URL = "sqlite:///./data/session_data.db"


def _database_url():
    url = make_url(os.getenv("DATABASE_URL") or DEFAULT_DATABASE_URL)
    if url.get_backend_name() == "postgresql":
        # psycopg works for both the sync and the async engine
        return url.set(drivername="postgresql+psycopg")
    return url


def session_service_config() -> tuple[str, dict]:
    """Return the async database URL and engine options for ADK's session service."""
    url = _database_url()
    options = {}
    if url.get_backend_name() == "sqlite":
        url = url.set(drivername="sqlite+aiosqlite")
    else:
        # Each Streamlit request runs in its own event loop, and async connections
        # cannot move between loops, so they must not be pooled.
        options["poolclass"] = NullPool
    return url.render_as_string(hide_password=False), options


@lru_cache(maxsize=1)
def _engine():
    url = _database_url()
    if url.get_backend_name() == "sqlite":
        url = url.set(drivername="sqlite")
    return create_engine(url, pool_pre_ping=True)


def fetch_sessions(app_name: str, user_id: str, current_session_id: str) -> list:
    """Return (id, create_time) of sessions with messages, plus the current one."""
    query = text(
        """
        SELECT s.id, s.create_time
        FROM sessions AS s
        WHERE s.app_name = :app_name
          AND s.user_id = :user_id
          AND (EXISTS (
                SELECT 1
                FROM events e
                WHERE e.app_name = s.app_name
                  AND e.user_id = s.user_id
                  AND e.session_id = s.id
              ) OR s.id = :current_session_id)
        ORDER BY s.create_time DESC
        """
    ).columns(create_time=DateTime)
    with _engine().connect() as conn:
        rows = conn.execute(
            query,
            {
                "app_name": app_name,
                "user_id": user_id,
                "current_session_id": current_session_id,
            },
        )
        return [tuple(row) for row in rows]


def fetch_events(app_name: str, user_id: str, session_id: str) -> list[dict]:
    """Return the event data of a session, oldest first. Malformed events are skipped."""
    query = text(
        """
        SELECT event_data
        FROM events
        WHERE app_name = :app_name AND user_id = :user_id AND session_id = :session_id
        ORDER BY timestamp ASC
        """
    )
    with _engine().connect() as conn:
        rows = conn.execute(
            query,
            {"app_name": app_name, "user_id": user_id, "session_id": session_id},
        ).scalars().all()

    events = []
    for data in rows:
        if isinstance(data, str):  # SQLite stores JSON as text, PostgreSQL as JSONB
            try:
                data = json.loads(data)
            except json.JSONDecodeError:
                continue
        if isinstance(data, dict):
            events.append(data)
    return events
