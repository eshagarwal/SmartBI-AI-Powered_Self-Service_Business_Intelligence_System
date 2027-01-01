# Handover: SmartBI deployment trial

State on 1 January 2027. SmartBI runs on a K3s cluster on SLICES, with its own language model on a GPU,
and is reachable through ngrok behind a login.

> **The machines and all data on them are deleted on 4 January 2027 at 17:38 CET**, unless they are extended.

![Deployment diagram](diagram/deployment_diagram.png)

The backup in the diagram is planned; it does not exist yet.
The editable version is the Eraser file "Deployment Plan for SmartBI". Its link is not given here because
anyone who has it can edit the file.

## What is running

SLICES experiment `smartbi-20270101`, site Ghent, Ubuntu 24.04.3, private addresses only.

| Machine | Type | Runs |
|---|---|---|
| `smartbi-server` | VM `small` (2 CPUs, 4 GB) | K3s server v1.37.4, Helm |
| `smartbi-app` | VM `medium` (4 CPUs, 8 GB) | SmartBI, the MCP service, PostgreSQL 17 for chats, PostgreSQL 17 for sales data |
| `smartbi-gpu` | Bare metal `pcgen08-gpu4500` (RTX PRO 4500, 32 GB) | Ollama with `qwen3.8:27b-mtp-q4_K_M` |

- Namespace `smartbi`: `smartbi` (page and API), `olist-mcp`, `olist-db` (sales data), `postgres` (chats) and `ngrok`.
- Namespace `llm`: Ollama, reachable only inside the cluster.
- `olist-db` runs the public image `docker.io/eshagarwal/smartbi-olist-db:1.0`. The agent uses a role that can only read.
- The secrets `postgres`, `olist` and `ngrok` exist only in the cluster.

## What was done

1. **App:** the model and the chat history database became settings; chat history can use PostgreSQL;
   a new, empty database no longer causes an error on the first visit.
2. **Image:** local chat history and `.env` are kept out of it (`.dockerignore`).
3. **Infrastructure:** machines, GPU driver, K3s and two Helm charts, all scripted in `deploy/`.
4. **Access:** an ngrok tunnel with a username and password.
5. **New version:** a React page with charts and tables replaced Streamlit, ADK was upgraded to version 2, the MCP
   server became a service of its own, and the sales data moved from SQLite to PostgreSQL.

## What was tested

| Check | Result |
|---|---|
| Sales data in PostgreSQL compared with SQLite, every value | Equal |
| Role `smartbi_reader` tries to change data | Refused |
| `deploy/smoke_test.py`: four questions, three chats at once | All passed, 11 to 34 s |
| One browser opens, lists or deletes another browser's chat | Refused |
| Line, bar, donut and table answers in the browser, on desktop and phone width | Passed |
| The questions in [SampleQueries.md](SampleQueries.md), with area, scatter and heatmap charts | All answered |
| Saved chats after a reload, stopping an answer, deleting a chat | Passed |
| Chart saved as PNG: bar chart, and line chart with trend line | Passed |
| Public address without the login | Refused (401) |

**Not tested:** a chat through the public address by Claude, many users at once, long-running use,
and recovery after a machine restarts.

## Not in scope, or not done

- **Backup:** none. Chat history is lost with the machines.
- **Accounts:** chats belong to a browser cookie. The chats from the first version are still in the database,
  under the old shared user, and no longer appear on the page.
- **Failover:** one copy of each part. If a machine stops, that part stops.
- **Cluster from Docker Hub:** `eshagarwal/smartbi-app:latest` holds the new version since 1 January 2027, but
  `deploy.sh` still builds its own image on the machine `smartbi-app`. Code changes do not reach Docker Hub by themselves.
- **Traefik, own domain, own certificate:** ngrok replaces them.
- **Longer model context:** `deploy/charts/ollama/values.yaml` says 65,536 tokens. The cluster still runs with 32,768;
  the next `deploy.sh` applies the new value. It needs more GPU memory and has not been tested.
- **Numbers in the text:** the model writes them. The backend now gives it correct totals and shares to copy. Before, 22 of
  103 numbers in 16 test answers did not come from a result, and some were wrong; now it is 10 of 123, mostly rounded
  limits. No total or share was wrong in the last test, but one answer miscounted rows (eight sellers instead of nine).
- **Monitoring and alerts:** none.
- **Old chats in Git:** `data/session_data.db` is in this public repository and its history.
- **Merge:** the work is on the `deployment` branch, not on `master`.

## Everyday commands

Run these from the repository root, after `slices auth login`.

```bash
export SLICES_EXPERIMENT=smartbi-20270101
slices bi list                                                           # machines and end times
slices bi ssh smartbi-server -- 'sudo k3s kubectl get pods -A'           # is everything running?
slices bi ssh smartbi-server -- 'sudo k3s kubectl -n smartbi logs deploy/smartbi --tail=50'
slices bi ssh smartbi-server -- 'sudo k3s kubectl -n smartbi logs deploy/ngrok | grep url='   # public address
bash deploy/deploy.sh                                                    # put code changes online
bash deploy/connect-ngrok.sh                                             # new password; the old one stops working
```

Ask the test questions and check the access rules:

```bash
slices bi ssh smartbi-server -- 'sudo k3s kubectl -n smartbi exec -i deploy/smartbi -- python -' < deploy/smoke_test.py 2>&1 | grep '^##'
```

Save the chat history to this computer. The file contains people's questions, so keep it out of Git:

```bash
slices bi ssh smartbi-server -- 'sudo k3s kubectl -n smartbi exec postgres-0 -- pg_dump -U postgres smartbi' | sed -n '/^-- PostgreSQL database dump/,$p' > ~/smartbi-chats.sql
```

`sed` removes the command line that `slices bi ssh` prints before the output.

## Extend or end the trial

Extending counts from now, not from the old end time:

```bash
slices bi --infra-id be-gent1-bi-vm1 extend smartbi-server smartbi-app --duration 3d
slices bi --infra-id be-gent1-bi-baremetal1 extend smartbi-gpu --duration 3d
```

**This deletes the machines and their data at once, without asking.** Save the chat history first:

```bash
slices bi --infra-id be-gent1-bi-vm1 destroy smartbi-server smartbi-app --experiment smartbi-20270101
slices bi --infra-id be-gent1-bi-baremetal1 destroy smartbi-gpu --experiment smartbi-20270101
```

## Suggested next steps

1. Review the `deployment` branch and merge it into `master`.
2. Decide before 4 January: extend the machines, or save the chats and release them.
3. Remove `data/session_data.db` from the repository if the chats in it are private.
