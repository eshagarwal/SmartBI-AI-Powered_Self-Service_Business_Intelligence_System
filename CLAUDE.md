# SmartBI: context for Claude

SmartBI answers plain-English questions about an e-commerce database. A Streamlit page passes the
question to a Google ADK agent, which queries SQLite through an MCP server.

For the state of the cluster deployment and open work, read [HANDOVER.md](HANDOVER.md) first.

## Code map

- `app/smartbi.py`: the Streamlit page. It is a script that runs top to bottom on every interaction.
- `app/adk_service.py`: ADK runner and session service. Each question runs in its own event loop.
- `app/database.py`: chat history database, SQLite or PostgreSQL.
- `business_analyst_agent/agent.py`: model, instructions and MCP connection.
- `server/sqlite_mcp_server.py`: read-only access to the sales data. The agent starts it as a subprocess.
- `data/olist.sqlite`: sales data, 107 MB, stored in Git LFS. `data/session_data.db`: local chat history.
- `deploy/`: scripts and Helm charts for K3s on SLICES.

## Run

```bash
uv sync
cp .env.example .env    # then fill in the API key
uv run main.py
```

Run from the repository root: the database paths are relative to it.

| Setting | Meaning | Default |
|---|---|---|
| `SMARTBI_MODEL` | Model name, with the `openai/` prefix for OpenAI-style APIs | `openai/glm-5:cloud` |
| `OPENAI_API_BASE`, `OPENAI_API_KEY` | Where the model runs | none |
| `DATABASE_URL` | Chat history, for example `postgresql://USER:PASSWORD@HOST:5432/DB` | `data/session_data.db` |

There is no automated test suite. `deploy/smoke_test.py` asks two real questions inside the cluster.

## Things that are easy to break

- **No connection pool for PostgreSQL.** Async connections cannot move between event loops, and each
  question gets a new loop. Keep `NullPool` in `session_service_config()`.
- **Create the session before reading history** in `smartbi.py`. Creating it makes the tables in a new database.
- **Event data differs per database**: text in SQLite, already parsed (JSONB) in PostgreSQL. `fetch_events()` handles both.
- **All visitors are one user**: `USER_ID = "esha_user"` is set in both `smartbi.py` and `adk_service.py`.
- **Tracebacks after each answer** ("Attempted to exit cancel scope in a different task") come from
  closing the MCP connection. They did not affect answers in our tests.
- **`slices bi ssh` prints its own command line to standard output** before the result. Filter it out when
  a script uses the output, as `deploy/install-k3s.sh` does.

## Working agreements

- Run commands in the Terminal panel, where the user can watch them, not in a hidden shell.
- Use the `gh` CLI for GitHub. Deployment work is on the `deployment` branch. Commit or push only when asked.
- This repository is public. Never write tokens, passwords, the live address or private IP addresses into it.
- The user enters tokens and logs in themselves. Do not read `ngrok.yml` or print cluster secrets.
- SLICES machines are shared and time-limited. Ask before creating, extending or destroying them;
  `slices bi destroy` deletes at once, without a confirmation. The `slices-bi` skill explains the commands.
- Podman is at `/opt/podman/bin/podman` on the user's Mac, which builds ARM images. The cluster needs x86.
