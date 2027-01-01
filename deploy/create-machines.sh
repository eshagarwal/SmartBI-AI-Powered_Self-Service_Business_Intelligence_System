#!/bin/bash
# Reserve the SmartBI machines on SLICES: one GPU machine and two VMs, private addresses only.
# Usage: SLICES_EXPERIMENT=<experiment> deploy/create-machines.sh [duration]
set -euo pipefail
: "${SLICES_EXPERIMENT:?set it to the experiment name}"
duration=${1:-3d}
image="Ubuntu 24.04.3"
here=$(cd "$(dirname "$0")" && pwd)

# The GPU machine goes first because few are available; without it the VMs are not needed
slices bi --infra-id be-gent1-bi-baremetal1 create smartbi-gpu --flavor pcgen08-gpu4500 \
  --image "$image" --duration "$duration" --private-ipv4 --user-data "$here/gpu-node-cloud-init.yaml"
slices bi --infra-id be-gent1-bi-vm1 create smartbi-server --flavor small \
  --image "$image" --duration "$duration" --private-ipv4
slices bi --infra-id be-gent1-bi-vm1 create smartbi-app --flavor medium \
  --image "$image" --duration "$duration" --private-ipv4
slices bi list
