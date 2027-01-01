# SmartBI: context for Claude

SmartBI answers plain-English questions about an e-commerce database. A React page sends the question to a
Google ADK agent, which queries PostgreSQL through an MCP service and answers with charts and tables.

For the state of the cluster deployment and open work, read [HANDOVER.md](HANDOVER.md) first.

## Code map

- `frontend/src/`: React, TypeScript, Tailwind. `turns.ts` folds ADK events into answers, `vega.ts` translates
  Vega-Lite to ApexCharts, `download.ts` saves charts as PNG and tables as CSV.
- `app/gateway.py`: the public API. Sets the user from a cookie and hides the rest of ADK's server.
- `app/main.py`: ADK's built-in API server plus the built page. `app/database.py`: chat history address.
- `business_analyst_agent/agent.py`: model and instructions. `tools.py`: `show_chart`, `show_table` and callbacks.
- `server/olist_mcp_server.py`: read-only SQL over HTTP, a service of its own.
- `db/`: PostgreSQL image with the sales data, pushed to `docker.io/eshagarwal/smartbi-olist-db`.
  Its source is `data/olist.sqlite` (107 MB, Git LFS). `data/session_data.db`: local chat history.
- `Dockerfile`: the app and the MCP service, pushed by hand to `docker.io/eshagarwal/smartbi-app:latest`. The cluster
  does not use that copy; `deploy.sh` builds its own.
- `deploy/`: scripts and Helm charts for K3s on SLICES.
- `diagram/deployment_diagram.png`: exported from the Eraser file "Deployment Plan for SmartBI", and shown in README.md
  and HANDOVER.md. After changing the diagram's code, press "Reset Layout" in Eraser before exporting, or icons overlap.
  `architecture.mermaid` is the short version; `architecture_diagram.png` still shows the first version.

## Run and test

The user wants changes shown on the SLICES cluster, not by running the app on their laptop:
`SLICES_EXPERIMENT=<name> bash deploy/deploy.sh` takes about two minutes. README.md has the steps for one machine.

- `cd frontend && npm test && npm run build`: logic tests, type check and build. The image build runs them too.
- `uv run python -m business_analyst_agent.test_tools`: the totals and shares given to the model.
- `deploy/smoke_test.py`: real questions and access checks inside the cluster.
- `python3 db/test_image.py`: compares the database image with the SQLite file.

| Setting | Meaning | Default |
|---|---|---|
| `SMARTBI_MODEL` | Model name, with the `openai/` prefix for OpenAI-style APIs | `openai/glm-5:cloud` |
| `OPENAI_API_BASE`, `OPENAI_API_KEY` | Where the model runs | none |
| `DATABASE_URL` | Chat history, for example `postgresql://USER:PASSWORD@HOST:5432/DB` | `data/session_data.db` |
| `OLIST_MCP_URL` | Address of the MCP service | `http://127.0.0.1:8000/mcp` |
| `OLIST_DATABASE_URL` | Sales data, for the MCP service only. Use the role `smartbi_reader` | none |

## Things that are easy to break

- **The gateway is the only access control between browsers.** ADK's server trusts any user ID it is sent, so never
  expose it directly, and never take a user ID from the page.
- **Result rows travel in the tool responses.** The page needs all of them; `shorten_results()` gives the model a
  preview. It must copy the contents, because they can belong to the saved chat.
- **The model must not calculate.** `summarise()` in `tools.py` gives it totals and shares with each result. A query with
  `LIMIT` gets no shares of its own sum, because the model took those for shares of everything.
- **Chart numbers come from the query result**, by `query_id`. Do not let the model write them.
- **A new chart type** needs `build_spec()` in `tools.py`, `toApex()` in `vega.ts` and the tool's description.
- **Chart font:** name it in full in `vega.ts`. With `inherit`, saved PNGs fall back to a serif font.
- **The five chart colours** were checked for colour-blind readers in this order. "Other" is grey.
- **`mcp` must be version 2** for the installed LiteLLM. With version 1 every model call fails.
- **`google-adk[extensions]`** adds about 150 packages that SmartBI does not need. Leave it out.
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
