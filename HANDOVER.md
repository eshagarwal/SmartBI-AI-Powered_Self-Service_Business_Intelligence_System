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
| `smartbi-app` | VM `medium` (4 CPUs, 8 GB) | SmartBI, PostgreSQL 17 |
| `smartbi-gpu` | Bare metal `pcgen08-gpu4500` (RTX PRO 4500, 32 GB) | Ollama with `qwen3.8:27b-mtp-q4_K_M` |

- Namespace `smartbi`: the app, PostgreSQL and ngrok. Namespace `llm`: Ollama, reachable only inside the cluster.
- The sales data is read-only inside the app image. New chats are stored in PostgreSQL.
- The secrets `postgres` and `ngrok` exist only in the cluster.

## What was done

1. **App:** the model and the chat history database became settings; chat history can use PostgreSQL;
   a new, empty database no longer causes an error on the first visit.
2. **Image:** local chat history and `.env` are kept out of it (`.dockerignore`).
3. **Infrastructure:** machines, GPU driver, K3s and two Helm charts, all scripted in `deploy/`.
4. **Access:** an ngrok tunnel with a username and password.

## What was tested

| Check | Result |
|---|---|
| Chat history on SQLite and on an empty PostgreSQL | Passed |
| Container image with PostgreSQL in Podman (ARM, on the Mac) | Passed |
| All three machines reach each other over private addresses | Passed |
| Two questions in one chat, answered by Qwen on the GPU | Both correct (99,441 orders, 625 canceled), 5 s and 7 s |
| Public address without the login | Refused (401) |

**Not tested:** a chat through the public address by Claude, several users at once, long-running use,
recovery after a machine restarts, and `deploy.sh` a second time.

## Not in scope, or not done

- **Backup:** none. Chat history is lost with the machines.
- **Separate users:** everyone with the login sees the same chat history.
- **Failover:** one copy of each part. If a machine stops, that part stops.
- **Sales data in PostgreSQL:** it stays in SQLite, by choice.
- **Image builds on GitHub and a registry:** the image is built on `smartbi-app` instead.
- **Traefik, own domain, own certificate:** ngrok replaces them.
- **Monitoring, alerts and automated tests:** none.
- **MCP connection errors in the log:** harmless in the tests; nobody has checked whether they add up over time.
- **Old chats in Git:** `data/session_data.db` is in this public repository and its history.
- **Git:** check `git status`; the deployment work was not yet committed when this was written.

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

Ask two test questions:

```bash
slices bi ssh smartbi-server -- 'sudo k3s kubectl -n smartbi exec -i deploy/smartbi -- uv run python -' < deploy/smoke_test.py 2>&1 | grep '^##'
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

1. Commit the work on the `deployment` branch.
2. Decide before 4 January: extend the machines, or save the chats and release them.
3. Give each visitor their own chat history.
4. Remove `data/session_data.db` from the repository if the chats in it are private.
