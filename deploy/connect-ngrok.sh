#!/bin/bash
# Put SmartBI on your ngrok domain, behind a login. Run it yourself: it reads your ngrok token
# from this machine, stores it as a secret in the cluster, and prints the address and login.
# Running it again makes a new password.
# Usage: SLICES_EXPERIMENT=<experiment> deploy/connect-ngrok.sh [path to ngrok.yml]
set -euo pipefail
: "${SLICES_EXPERIMENT:?set it to the experiment name}"
config=${1:-"$HOME/Library/Application Support/ngrok/ngrok.yml"}
token=$(awk '$1 == "authtoken:" {print $2; exit}' "$config" | tr -d "\"'")
[ -n "$token" ] || { echo "No authtoken found in $config"; exit 1; }

# The token goes over SSH's input, so it is never printed or visible in a process list
printf '%s\n' "$token" | slices bi ssh smartbi-server -- 'set -e
read -r token
k() { sudo k3s kubectl -n smartbi "$@"; }
umask 077; dir=$(mktemp -d); trap "rm -rf $dir" EXIT
password=$(openssl rand -hex 8)
printf "%s" "$token" > "$dir/authtoken"
cat > "$dir/policy.yml" <<EOF
on_http_request:
  - actions:
      - type: basic-auth
        config:
          realm: SmartBI
          credentials:
            - smartbi:$password
EOF
k delete secret ngrok --ignore-not-found >/dev/null
k create secret generic ngrok --from-file="$dir/authtoken" --from-file="$dir/policy.yml" >/dev/null
sudo KUBECONFIG=/etc/rancher/k3s/k3s.yaml helm upgrade smartbi charts/smartbi -n smartbi --reuse-values --set ngrok.enabled=true >/dev/null
k rollout restart deployment/ngrok >/dev/null
k rollout status deployment/ngrok --timeout=120s
url=
for i in $(seq 30); do
  url=$(k logs deployment/ngrok 2>/dev/null | grep -o "url=https://[^ ]*" | tail -1 | cut -d= -f2) || true
  [ -n "$url" ] && break; sleep 2
done
[ -n "$url" ] || { echo "ngrok did not connect:"; k logs deployment/ngrok --tail=15; exit 1; }
echo; echo "Address:  $url"; echo "Username: smartbi"; echo "Password: $password"'
