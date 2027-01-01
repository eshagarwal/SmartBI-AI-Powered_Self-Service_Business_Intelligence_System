"""MCP server for the Olist sales data in PostgreSQL. Runs as its own service over HTTP.

Settings: OLIST_DATABASE_URL (use the read-only role smartbi_reader), MCP_HOST, MCP_PORT.
"""

import os
import secrets
from datetime import date, datetime, time
from decimal import Decimal
from typing import Any

import psycopg
from dotenv import load_dotenv
from mcp.server.mcpserver import MCPServer
from starlette.requests import Request
from starlette.responses import JSONResponse

load_dotenv()

MAX_ROWS = 1000
MAX_TEXT = 500  # characters kept of one text value

mcp_server = MCPServer("Olist sales data")

SCHEMA_SQL = """
SELECT c.relname, obj_description(c.oid, 'pg_class'), a.attname,
       format_type(a.atttypid, a.atttypmod), col_description(c.oid, a.attnum)
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = 'public'
JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
WHERE c.relkind IN ('r', 'v')
ORDER BY c.relname, a.attnum
"""


def _connect():
    return psycopg.AsyncConnection.connect(os.environ["OLIST_DATABASE_URL"], connect_timeout=5)


def _plain(value):
    """Turn a database value into one that JSON can hold."""
    if isinstance(value, Decimal):
        return float(value)
    if isinstance(value, datetime):
        return value.date().isoformat() if value.time() == time.min else value.isoformat(" ", "seconds")
    if value is None or isinstance(value, (bool, int, float)):
        return value
    if isinstance(value, date):
        return value.isoformat()
    text = str(value)
    return text if len(text) <= MAX_TEXT else text[:MAX_TEXT] + "…"


def _kind(type_code: int) -> str:
    known = psycopg.adapters.types.get(type_code)
    type_name = known.name if known else ""
    if type_name in ("int2", "int4", "int8"):
        return "integer"
    if type_name in ("numeric", "float4", "float8"):
        return "number"
    if type_name in ("date", "timestamp", "timestamptz"):
        return "date"
    return "text"


@mcp_server.tool()
async def describe_database() -> dict[str, Any]:
    """List every table and column of the sales database, with types and notes on how to use them.

    Call this once before writing the first query of a conversation.
    """
    try:
        async with await _connect() as conn:
            rows = await (await conn.execute(SCHEMA_SQL)).fetchall()
    except psycopg.Error:
        return {"status": "error", "message": "The sales database is not available."}
    tables: dict[str, list[str]] = {}
    for table, table_note, column, type_name, note in rows:
        lines = tables.setdefault(table, [table_note or ""])
        lines.append(f"{column} {type_name}" + (f" -- {note}" if note else ""))
    return {"status": "success", "tables": {name: "\n".join(lines) for name, lines in tables.items()}}


@mcp_server.tool()
async def run_query(sql: str) -> dict[str, Any]:
    """Run one read-only PostgreSQL SELECT (or WITH ... SELECT) query on the sales database.

    Returns a query_id, which the display tools use, and at most 1000 rows. Queries stop after 15 seconds.

    Args:
        sql: The query, in PostgreSQL syntax.
    """
    sql = sql.strip().rstrip(";").strip()
    if not sql:
        return {"status": "error", "message": "The query is empty."}
    try:
        async with await _connect() as conn:
            await conn.set_read_only(True)
            # A server-side cursor accepts a single SELECT only, and keeps large results in the database
            async with conn.cursor(name="result") as cursor:
                await cursor.execute(sql)
                rows = await cursor.fetchmany(MAX_ROWS + 1)
                columns = [
                    {"name": c.name, "type": _kind(c.type_code)} for c in cursor.description
                ]
    except psycopg.errors.QueryCanceled:
        return {"status": "error", "message": "The query took longer than 15 seconds. Make it simpler."}
    except psycopg.OperationalError:
        return {"status": "error", "message": "The sales database is not available."}
    except psycopg.Error as e:
        return {"status": "error", "message": str(e).strip()}
    names = [c["name"] for c in columns]
    if len(set(names)) != len(names):
        return {"status": "error", "message": "Two columns have the same name. Give each one its own alias."}
    return {
        "status": "success",
        "query_id": "q_" + secrets.token_hex(3),
        "sql": sql,
        "columns": columns,
        "rows": [[_plain(v) for v in row] for row in rows[:MAX_ROWS]],
        "row_count": min(len(rows), MAX_ROWS),
        "truncated": len(rows) > MAX_ROWS,
    }


@mcp_server.custom_route("/health", methods=["GET"])
async def health(_: Request) -> JSONResponse:
    try:
        async with await _connect() as conn:
            await conn.execute("SELECT 1")
        return JSONResponse({"status": "ok"})
    except (psycopg.Error, KeyError):
        return JSONResponse({"status": "database not available"}, status_code=503)


if __name__ == "__main__":
    mcp_server.run(
        transport="streamable-http",
        host=os.getenv("MCP_HOST", "127.0.0.1"),
        port=int(os.getenv("MCP_PORT", "8000")),
        stateless_http=True,
        json_response=True,
    )
