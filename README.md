# 🧠 SmartBI

SmartBI answers plain-English questions about an e-commerce database. An AI agent writes the SQL, runs it on a
read-only PostgreSQL database, and shows the result as a chart or a sortable table with a short explanation.

[![SmartBI answering questions with a line chart, a table and a donut chart](./demo/preview.gif)](https://cdn.jsdelivr.net/gh/eshagarwal/SmartBI-AI-Powered_Self-Service_Business_Intelligence_System@b2a0422/demo/smartbi-demo-1080p.mp4)

▶️ [Watch the full demo](https://cdn.jsdelivr.net/gh/eshagarwal/SmartBI-AI-Powered_Self-Service_Business_Intelligence_System@b2a0422/demo/smartbi-demo-1080p.mp4) (2:29, no sound). Long waits are shown at 4× speed.

---

## ✨ What it does

- 💬 Answers questions in a chat, with the answer appearing as it is written
- 📈 Draws line, area, bar, donut, scatter and heatmap charts, with key figures and a trend line for values over time
- 📋 Shows sortable tables
- ⬇️ Saves charts as PNG and tables as CSV
- 🔎 Shows the SQL behind each answer
- 🔐 Keeps each browser's chats separate

Example questions: "How did monthly revenue develop?", "Which product categories earn the most?",
"Compare sales, delivery time and review score for the top 10 states".
[SampleQueries.md](./SampleQueries.md) has more, with the figures to expect.

---

## 🏗️ How it works

```text
Browser (React, TypeScript, Tailwind CSS, ApexCharts)
  -> Gateway (app/gateway.py): a cookie per browser, five public API calls
  -> ADK API server (app/main.py) -> chat history in PostgreSQL
  -> Agent (business_analyst_agent/) -> language model
  -> MCP service (server/olist_mcp_server.py) -> sales data in PostgreSQL, read-only
```

- **Numbers come from the database, not from the model.** The agent describes a chart as
  [Vega-Lite](https://vega.github.io/vega-lite/) JSON that names a query result. The backend inserts the real rows,
  and the page translates the supported part of Vega-Lite to ApexCharts. The model does write the text below a
  chart itself, so check important figures in the chart or table.
- **The sales data cannot be changed.** The MCP service accepts a single `SELECT`, and its database role may only read.
- **Chats belong to a browser.** There are no accounts: clearing the cookies loses access to earlier chats.

| Folder | Contents |
|---|---|
| `frontend/` | The React page |
| `app/` | Web server and gateway |
| `business_analyst_agent/` | Agent instructions and display tools |
| `server/` | MCP service for the sales data |
| `db/` | PostgreSQL image with the sales data, on Docker Hub as `eshagarwal/smartbi-olist-db` |
| `Dockerfile` | App and MCP service, on Docker Hub as `eshagarwal/smartbi-app` |
| `deploy/` | Helm charts and scripts for the K3s cluster |

---

## 🚀 Run it on one machine

You need Podman or Docker, [uv](https://docs.astral.sh/uv/), Node.js 24 and a model with an OpenAI-style API.

```bash
cp .env.example .env     # fill in the model, its address and key, and one reader password in both places
set -a; . ./.env; set +a
podman run -d --name olist-db -p 127.0.0.1:5433:5432 -e POSTGRES_PASSWORD="$(openssl rand -hex 24)" \
  -e SMARTBI_READER_PASSWORD="$SMARTBI_READER_PASSWORD" docker.io/eshagarwal/smartbi-olist-db:1.0
(cd frontend && npm ci && npm run build)
uv sync
uv run server/olist_mcp_server.py    # keep this running, and use a second terminal for the next line
uv run main.py                       # http://localhost:7860
```

Tests for the page's logic: `cd frontend && npm test`.

---

## ☸️ Deployment Trial

SmartBI runs on a small Kubernetes (K3s) cluster on the [SLICES](https://www.slices-ri.eu/) research
infrastructure, with the language model on a dedicated GPU machine instead of a hosted service.

![SmartBI on K3s: ngrok, the React app with its agent, the MCP service, two PostgreSQL databases and Ollama on a GPU machine](./diagram/deployment_diagram.png)

### The setup

| Machine | Runs |
|---|---|
| Small VM (2 CPUs, 4 GB) | K3s server |
| Medium VM (4 CPUs, 8 GB) | SmartBI, the MCP service, PostgreSQL for the chat history and PostgreSQL for the sales data |
| Bare metal machine with an NVIDIA RTX PRO 4500 (32 GB) | Ollama with `qwen3.8:27b-mtp-q4_K_M` |

- **Private machines:** none has a public address. An ngrok pod opens the connection from inside, and ngrok asks visitors for a login.
- **Private model:** only pods inside the cluster can reach Ollama. Questions and sales data are not sent to a hosted model.
- **Two Helm charts:** `deploy/charts/smartbi` and `deploy/charts/ollama`, each in its own namespace.
- **Sales data:** a PostgreSQL image from Docker Hub, which loads the data at its first start.

### Test results

`deploy/smoke_test.py` asks real questions through the web API and checks the access rules:

| Check | Result |
|---|---|
| "How many orders are in the database in total?" | ✅ 99,441 |
| "And how many of those were canceled?" | ✅ 625 |
| "How did monthly revenue develop?" | ✅ line chart |
| "Which product categories earn the most?" | ✅ bar chart |
| One browser cannot open, list or delete another's chats | ✅ |

With these questions running at the same time, an answer took 11 to 34 seconds.
This shows that the setup works. It is not a measure of answer quality in general.

### Run it yourself

You need a SLICES account with a project and a registered SSH key, the `slices` command line tool with the `bi`
extension, and an ngrok account.

```bash
slices auth login
slices experiments create my-smartbi --duration 1d
export SLICES_EXPERIMENT=my-smartbi

bash deploy/create-machines.sh 1d   # reserve the three machines
slices bi list                      # wait until all three are "up"
bash deploy/install-k3s.sh          # K3s on all machines, and Helm
bash deploy/deploy.sh               # build the image, install both charts
bash deploy/connect-ngrok.sh        # prints the address, username and password
```

`connect-ngrok.sh` reads your token from the ngrok settings file on macOS. On another system, pass the path to
`ngrok.yml` as an argument.

The machines are shared with other researchers and are deleted when the reservation ends. Release them when you are done.

### Limits of the trial

- No backup: the chat history is deleted with the machines
- One copy of each part, so no failover
- ngrok's free plan allows 1 GB of traffic and 20,000 requests a month, and shows visitors a warning page first
- Not tested with several users at once or over a longer time

Daily commands, test results and open work are in [HANDOVER.md](./HANDOVER.md).

---

## ⚠️ Limits

- No accounts: chats belong to one browser
- Charts cover the types listed above; anything else is shown as a table
- Each result is limited to 1,000 rows and 15 seconds

---

## License

[MIT](./LICENSE)

This covers the code in this repository. Two parts have their own terms:

- **Olist data:** CC BY-NC-SA 4.0, so non-commercial use with credit to Olist. See [db/README.md](./db/README.md).
- **ApexCharts:** free for personal, educational and non-profit use and for small organisations, below a limit on
  yearly revenue, budget or funding. See its [license](https://apexcharts.com/license/).
