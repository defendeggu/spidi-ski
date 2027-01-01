#!/usr/bin/env bash
# Update-Knopf der Docker-Version: install, run oder uninstall. Der Ablauf ist in allen Spidi-Spielen gleich
# und kommt aus dem Spidi Kit (scripts/kit/update-docker.sh), hier stehen nur die Werte dieses Spiels.
set -euo pipefail

TITLE='Spidi Ski'
NAME=spidi-ski
PORT=8092
HOST_PORT='SPIDI_SKI_PORT 8092'
KEEP='PROFILES TRUST_PROXY'

. "$(dirname "${BASH_SOURCE[0]}")/kit/update-docker.sh"
