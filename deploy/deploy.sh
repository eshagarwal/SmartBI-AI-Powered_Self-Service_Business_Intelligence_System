#!/bin/bash
# Build SmartBI on the app VM and install both Helm charts. Safe to run again after changes.
# Usage: SLICES_EXPERIMENT=<experiment> deploy/deploy.sh
set -euo pipefail
: "${SLICES_EXPERIMENT:?set it to the experiment name}"
cd "$(dirname "$0")/.."
tag=$(date +%Y%m%d-%H%M%S)
on() { local host=$1; shift; slices bi ssh "$host" -- "$@"; }

echo "== Install the charts for Ollama (the model download continues in the background)"
COPYFILE_DISABLE=1 tar --no-xattrs -czf - -C deploy charts | on smartbi-server 'rm -rf charts; tar xz'
on smartbi-server 'sudo KUBECONFIG=/etc/rancher/k3s/k3s.yaml helm upgrade --install ollama charts/ollama -n llm --create-namespace'

echo "== Build the image on the app VM"
on smartbi-app 'command -v podman >/dev/null || { sudo apt-get update -q; sudo DEBIAN_FRONTEND=noninteractive apt-get install -yq podman; }' | tail -2
# Chat history and .env are left out on purpose
COPYFILE_DISABLE=1 tar --no-xattrs -czf - --exclude session_data.db --exclude __pycache__ --exclude .DS_Store \
  Dockerfile .dockerignore pyproject.toml uv.lock .python-version data server business_analyst_agent app |
  on smartbi-app 'rm -rf build; mkdir build; tar xz -C build'
on smartbi-app "set -e; cd build; sudo podman build -q -t localhost/smartbi:$tag .; sudo podman save localhost/smartbi:$tag | sudo k3s ctr images import -"

echo "== Install SmartBI and PostgreSQL"
on smartbi-server "set -e
k() { sudo k3s kubectl \"\$@\"; }
k get ns smartbi >/dev/null 2>&1 || k create ns smartbi
# The database password is made on the cluster and never leaves it
k -n smartbi get secret postgres >/dev/null 2>&1 || openssl rand -hex 24 | tr -d '\n' | k -n smartbi create secret generic postgres --from-file=password=/dev/stdin
ngrok=false; k -n smartbi get secret ngrok >/dev/null 2>&1 && ngrok=true
sudo KUBECONFIG=/etc/rancher/k3s/k3s.yaml helm upgrade --install smartbi charts/smartbi -n smartbi --set image=localhost/smartbi:$tag --set ngrok.enabled=\$ngrok
k -n smartbi rollout status statefulset/postgres --timeout=180s
k -n smartbi rollout status deployment/smartbi --timeout=180s
k get pods -A -o wide"
