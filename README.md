# 🧠 SmartBI

SmartBI is an AI-powered self-service business intelligence app for exploring a local e-commerce SQLite database. Users ask questions in plain English, the agent checks the schema, writes a safe SQL `SELECT` query, runs it through an MCP server, and returns the answer in a polished Streamlit chat interface.

---

## 📌 What This Project Is

This project is a **natural-language-to-SQL analytics assistant** for business users who want answers from data without writing SQL manually.

It is designed to:

- 💬 Accept business questions in natural language
- 🧠 Use an AI agent to inspect schema before writing SQL
- 🗄️ Run read-only SQL queries against a local SQLite database
- 📊 Return answers in a chat-style BI interface
- 🧾 Store local chat sessions and restore prior history

### Example questions

- "What are the top-selling products?"
- "Show revenue trends over time"
- "Which cities have the most orders?"
- "Average review score by seller"

---

## ✨ How It Works

The application is split into four main layers:

### 1. 🎨 Streamlit UI

The frontend in [app/smartbi.py](./app/smartbi.py) renders:

- chat messages
- sidebar history
- session switching
- query submission and response display

### 2. ⚙️ ADK Service Layer

The service in [app/adk_service.py](./app/adk_service.py):

- initializes the Google ADK runner
- manages session persistence
- bridges async execution into the Streamlit app
- separates internal thought text from final user-facing output

### 3. 🧠 Business Analyst Agent

The agent in [business_analyst_agent/agent.py](./business_analyst_agent/agent.py) is instructed to:

- inspect schema first
- never guess table or column names
- use tools through MCP
- execute read-only SQL workflows
- respond like a business intelligence analyst

### 4. 🔌 MCP SQLite Server

The MCP server in [server/sqlite_mcp_server.py](./server/sqlite_mcp_server.py) exposes:

- `schema://tables` → list tables
- `schema://{table_name}` → inspect a table
- `run_sqlite_query(query)` → execute `SELECT` queries only

---

## 🏗️ Architecture

The repository includes an architecture diagram here:

[diagram/architecture_diagram.png](./diagram/architecture_diagram.png)

![SmartBI Architecture](./diagram/architecture_diagram.png)

```text
User
  -> Streamlit UI
  -> ADK Runner + Session Service
  -> Business Analyst Agent
  -> MCP SQLite Server
  -> Local SQLite Database
```

---

## 📁 Project Structure

```text
.
├── app/
│   ├── adk_service.py        # ADK runner/session setup and response handling
│   ├── components.py         # Streamlit UI rendering helpers
│   ├── database.py           # Chat history in SQLite or PostgreSQL
│   ├── smartbi.py            # Main Streamlit app
│   └── styles.py             # Custom UI styling
├── business_analyst_agent/
│   └── agent.py              # Agent definition and instructions
├── deploy/                   # K3s deployment: machine scripts and Helm charts
├── diagram/
│   ├── architecture.mermaid  # Source diagram
│   ├── architecture_diagram.png # Rendered architecture diagram
│   └── deployment_diagram.png   # Deployment trial diagram
├── server/
│   └── sqlite_mcp_server.py  # MCP server for schema access and SQL execution
├── data/
│   ├── olist.sqlite          # Main e-commerce SQLite database
│   └── session_data.db       # Local session/history database
├── CLAUDE.md                 # Project context for Claude
├── HANDOVER.md               # State of the deployment and open work
├── main.py                   # Legacy entrypoint file in repo
└── pyproject.toml            # Project dependencies
```

---

## 🛠️ Tech Stack

- 🐍 Python 3.11+
- 🎈 Streamlit
- 🤖 Google ADK
- 🔗 MCP / FastMCP
- 🗄️ SQLite
- ⚡ `uv` for dependency management and execution

---

## 🎯 Current Agent Behavior

The current agent behavior is defined in [business_analyst_agent/agent.py](./business_analyst_agent/agent.py).

It is configured to:

- ✅ inspect schema before querying
- ✅ avoid inventing tables or columns
- ✅ execute `SELECT` queries only
- ✅ retry after checking schema if a query fails
- ✅ present results in a business-friendly format

---

## 🚀 Setup

### 1. Install dependencies

```bash
uv sync
```

### 2. Add environment variables if needed

```bash
cp .env.example .env
```

### 3. Run the app

```bash
uv run main.py
```

This project is intended to be run with `uv run`.

---

## 🗄️ Data

The app is currently wired to the local SQLite database:

`data/olist.sqlite`

This is an e-commerce dataset suited around:

- orders
- sellers
- payments
- reviews
- product performance
- geographic trends

---

## 🧾 Session Storage

By default, chat sessions are stored locally in:

`data/session_data.db`

Set `DATABASE_URL` to store them in PostgreSQL instead.

The sidebar in the UI reads from this database to display previous chats and restore conversation history.

---

## ☸️ Deployment Trial

In January 2027 we ran SmartBI on a small Kubernetes (K3s) cluster on the
[SLICES](https://www.slices-ri.eu/) research infrastructure, with the language model on our own GPU machine
instead of a hosted service.

![SmartBI deployment on K3s](./diagram/deployment_diagram.png)

*The backup shown in the diagram is planned, not built.*

### The setup

| Machine | Runs |
|---|---|
| Small VM (2 CPUs, 4 GB) | K3s server |
| Medium VM (4 CPUs, 8 GB) | SmartBI, and PostgreSQL for the chat history |
| Bare metal machine with an NVIDIA RTX PRO 4500 (32 GB) | Ollama with `qwen3.8:27b-mtp-q4_K_M` |

- **Private machines:** none has a public address. An ngrok pod opens the connection from inside, and ngrok asks visitors for a login.
- **Private model:** only pods inside the cluster can reach Ollama. Questions and sales data are not sent to a hosted model.
- **Two Helm charts:** `deploy/charts/smartbi` and `deploy/charts/ollama`, each in its own namespace.
- **Sales data:** still the read-only SQLite file, inside the app image.

### What we found

We asked two questions in one chat and compared the answers with the database:

| Question | Answer | Correct | Time |
|---|---|---|---|
| How many orders are in the database in total? | 99,441 | ✅ | 5 s |
| And how many of those were canceled? | 625 | ✅ | 7 s |

This shows that the setup works. It is not a measure of answer quality in general.

### Run it yourself

You need a SLICES account with a project and a registered SSH key, the `slices` command line tool with the `bi`
extension, and an ngrok account. The sales database comes from Git LFS, so run `git lfs pull` first.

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
- Everyone with the login shares one chat history
- One copy of each part, so no failover
- ngrok's free plan allows 1 GB of traffic and 20,000 requests a month, and shows visitors a warning page first
- Not tested with several users at once or over a longer time

Daily commands, test results and open work are in [HANDOVER.md](./HANDOVER.md).

---

## ⚠️ Current Limitations

- The app is built around a local database, not a cloud warehouse
- Responses are primarily text-based right now
- Built-in charting and richer tables are not implemented yet

---

## 🔮 Future Improvements

- 📄 Show generated SQL in the UI
- 📋 Render richer tabular output
- 📈 Add charts and visual trend analysis
- 🗃️ Support databases beyond SQLite
- ✅ Add stronger automated test coverage
- 🔐 Improve authentication and multi-user support

---

## License

[MIT](./LICENSE)
