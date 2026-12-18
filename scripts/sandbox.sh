#!/usr/bin/env bash
# Run a Python script inside the sandbox container, e.g.
#   scripts/sandbox.sh scripts/run_baseline.py
# Student code gets no network and can only write to cache/, results/ and a
# scratch tmpfs. After editing the Dockerfile: docker rmi diagnoscope-sandbox
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
image=diagnoscope-sandbox

if ! docker image inspect "$image" > /dev/null 2>&1; then
    docker build -t "$image" "$root"
fi
mkdir -p "$root/cache" "$root/results"

exec docker run --rm \
    --network none \
    --read-only \
    --tmpfs /tmp \
    --memory 1g \
    --pids-limit 128 \
    --user "$(id -u):$(id -g)" \
    -v "$root/diagnoscope:/app/diagnoscope:ro" \
    -v "$root/scripts:/app/scripts:ro" \
    -v "$root/data:/app/data:ro" \
    -v "$root/cache:/app/cache" \
    -v "$root/results:/app/results" \
    "$image" python "$@"
