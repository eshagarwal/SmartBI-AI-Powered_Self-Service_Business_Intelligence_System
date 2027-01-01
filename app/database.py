"""Chat history database: SQLite by default, PostgreSQL when DATABASE_URL is set."""

import os

from dotenv import load_dotenv
from sqlalchemy.engine import make_url

load_dotenv()

DEFAULT_DATABASE_URL = "sqlite:///./data/session_data.db"


def chat_database_url() -> str:
    """Return the database URL with the async driver that ADK's session service needs."""
    url = make_url(os.getenv("DATABASE_URL") or DEFAULT_DATABASE_URL)
    driver = "sqlite+aiosqlite" if url.get_backend_name() == "sqlite" else "postgresql+psycopg"
    return url.set(drivername=driver).render_as_string(hide_password=False)
