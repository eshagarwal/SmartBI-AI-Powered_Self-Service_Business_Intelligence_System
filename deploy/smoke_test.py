"""Ask SmartBI two real questions inside the cluster, then delete the test chat.

Usage: kubectl -n smartbi exec -i deploy/smartbi -- uv run python - < deploy/smoke_test.py
Lines starting with "##" are the result; closing the MCP connection also logs harmless tracebacks.
"""
import asyncio
import os
import sqlite3
import sys
import time

sys.path[:0] = [os.getcwd(), os.path.join(os.getcwd(), "app")]
from google.adk.runners import Runner
from google.adk.sessions.database_session_service import DatabaseSessionService

from adk_service import APP_NAME, USER_ID, run_adk_sync
from business_analyst_agent.agent import root_agent
from database import fetch_events, session_service_config

url, options = session_service_config()
service = DatabaseSessionService(url, **options)
key = dict(app_name=APP_NAME, user_id=USER_ID, session_id=f"smoke_{int(time.time())}")
asyncio.run(service.create_session(**key, state={}))
try:
    runner = Runner(agent=root_agent, app_name=APP_NAME, session_service=service)
    for question in ("How many orders are in the database in total?",
                     "And how many of those were canceled?"):
        start = time.time()
        answer, _ = run_adk_sync(runner, key["session_id"], question)
        print(f"## {time.time() - start:.0f}s | {question} ->", " ".join(answer.split())[:400])
    tools = [p["function_call"]["name"] for e in fetch_events(*key.values())
             for p in e.get("content", {}).get("parts", []) if p.get("function_call")]
    print("## tool calls:", len(tools))
    db = sqlite3.connect("file:data/olist.sqlite?mode=ro", uri=True)
    print("## true values:", db.execute(
        "SELECT COUNT(*), SUM(order_status = 'canceled') FROM orders").fetchone())
finally:
    asyncio.run(service.delete_session(**key))
