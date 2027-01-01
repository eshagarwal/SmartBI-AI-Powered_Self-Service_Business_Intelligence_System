#!/bin/bash
# Install K3s on the three SmartBI machines. Run after create-machines.sh.
# Usage: SLICES_EXPERIMENT=<experiment> deploy/install-k3s.sh
set -euo pipefail
: "${SLICES_EXPERIMENT:?set it to the experiment name}"
on() { local host=$1; shift; slices bi ssh "$host" -- "$@"; }

on smartbi-gpu 'test -e /var/lib/gpu-setup.done' || { echo "GPU setup is not finished: see /var/log/gpu-setup.log on smartbi-gpu"; exit 1; }

# Traefik and the load balancer are off: visitors come in through ngrok
on smartbi-server 'curl -sfL https://get.k3s.io | sudo INSTALL_K3S_CHANNEL=stable sh -s - server --disable traefik,servicelb --node-label smartbi/role=server'
server_ip=$(on smartbi-server "hostname -I" | tail -1 | awk '{print $1}')
echo "K3s server address: $server_ip"

join() {  # the join token goes over SSH's input, so it is never printed
  # grep drops the command line that `slices bi ssh` prints first
  on smartbi-server 'sudo cat /var/lib/rancher/k3s/server/node-token' | tr -d '\r' | grep '^K10' |
    on "$1" "read -r t; curl -sfL https://get.k3s.io | sudo INSTALL_K3S_CHANNEL=stable K3S_URL=https://$server_ip:6443 K3S_TOKEN=\$t sh -s - agent --node-label smartbi/role=$2"
}
join smartbi-app app
join smartbi-gpu gpu

on smartbi-server 'curl -fsSL https://raw.githubusercontent.com/helm/helm/main/scripts/get-helm-3 | bash'
sleep 15
on smartbi-server 'sudo k3s kubectl get nodes -o wide; sudo k3s kubectl get runtimeclass nvidia'
