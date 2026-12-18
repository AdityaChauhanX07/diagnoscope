# Runtime for student programs: just Python and the two libraries the runner
# needs. Code and data are mounted read-only by scripts/sandbox.sh, which also
# sets the isolation flags (no network, read-only root, memory and pid caps).
FROM python:3.13-slim

RUN pip install --no-cache-dir "pandas>=2.2" "pyarrow>=16"

WORKDIR /app
ENV PYTHONPATH=/app PYTHONDONTWRITEBYTECODE=1
