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
# .env and local chat history are left out on purpose
COPYFILE_DISABLE=1 tar --no-xattrs -czf - --exclude __pycache__ --exclude .DS_Store --exclude node_modules --exclude dist \
  Dockerfile .dockerignore pyproject.toml uv.lock .python-version server business_analyst_agent app frontend |
  on smartbi-app 'rm -rf build; mkdir build; tar xz -C build'
on smartbi-app "set -e; cd build; sudo podman build -q -t localhost/smartbi:$tag .; sudo podman save localhost/smartbi:$tag | sudo k3s ctr images import -"

echo "== Install SmartBI and PostgreSQL"
on smartbi-server "set -e
k() { sudo k3s kubectl \"\$@\"; }
k get ns smartbi >/dev/null 2>&1 || k create ns smartbi
# The database passwords are made on the cluster and never leave it
k -n smartbi get secret postgres >/dev/null 2>&1 || openssl rand -hex 24 | tr -d '\n' | k -n smartbi create secret generic postgres --from-file=password=/dev/stdin
k -n smartbi get secret olist >/dev/null 2>&1 || (
  umask 077; dir=\$(mktemp -d); trap 'rm -rf \$dir' EXIT
  for key in admin-password reader-password; do openssl rand -hex 24 | tr -d '\n' > \$dir/\$key; done
  k -n smartbi create secret generic olist --from-file=\$dir )
ngrok=false; k -n smartbi get secret ngrok >/dev/null 2>&1 && ngrok=true
sudo KUBECONFIG=/etc/rancher/k3s/k3s.yaml helm upgrade --install smartbi charts/smartbi -n smartbi --set image=localhost/smartbi:$tag --set ngrok.enabled=\$ngrok
k -n smartbi rollout status statefulset/postgres --timeout=180s
k -n smartbi rollout status statefulset/olist-db --timeout=300s
k -n smartbi rollout status deployment/olist-mcp --timeout=180s
k -n smartbi rollout status deployment/smartbi --timeout=180s
k get pods -A -o wide"
