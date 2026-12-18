import hashlib
import json
import os
import signal
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from dataclasses import asdict, dataclass
from pathlib import Path

import pandas as pd

from diagnoscope.dataset import Question

HARNESS = Path(__file__).with_name("harness.py")
CACHE_DIR = Path(__file__).resolve().parents[1] / "cache"
COLUMNS = ["program_id", "call", "behavior"]

# Fixed hash seed so set and dict ordering of strings is the same on every run;
# without it a set-based bug in question 4 would change behavior run to run.
CHILD_ENV = {"PYTHONHASHSEED": "0", "PYTHONUTF8": "1"}


@dataclass(frozen=True)
class Limits:
    call_timeout: float = 2.0
    cpu_seconds: int = 5
    memory_mb: int = 512


def _spawn(prelude, source, calls, limits):
    job = json.dumps({"prelude": prelude, "source": source, "calls": calls, **asdict(limits)})
    # Backstop for anything the in-process timer can't interrupt.
    wall = limits.call_timeout * len(calls) + limits.cpu_seconds + 5
    with tempfile.TemporaryDirectory() as cwd:
        try:
            proc = subprocess.run(
                [sys.executable, "-s", "-P", str(HARNESS)],
                input=job,
                capture_output=True,
                text=True,
                cwd=cwd,
                env=CHILD_ENV,
                timeout=wall,
            )
            out, code = proc.stdout, proc.returncode
        except subprocess.TimeoutExpired as exc:
            # exc.stdout is bytes even with text=True
            out, code = (exc.stdout or b"").decode(), -signal.SIGKILL
    return [json.loads(line) for line in out.splitlines()], code


def run_program(prelude: str, source: str, calls: list[str], limits=Limits()) -> list[str]:
    """Behavior of one program on each call, in order.

    If the child dies partway (CPU limit, segfault, os._exit), the call it was
    on is charged with TIMEOUT or CRASH and the remaining calls get a fresh
    process, so one bad call never hides the others.
    """
    behaviors = []
    while len(behaviors) < len(calls):
        pending = calls[len(behaviors) :]
        out, code = _spawn(prelude, source, pending, limits)
        behaviors += out
        if len(out) < len(pending):
            killed = code in (-signal.SIGXCPU, -signal.SIGKILL)
            behaviors.append("TIMEOUT" if killed else "CRASH")
    return behaviors


def _cache_path(question: Question, limits: Limits) -> Path:
    # Any change to the harness or the limits gets a fresh cache file.
    key = hashlib.sha1(HARNESS.read_bytes() + repr(limits).encode()).hexdigest()[:10]
    return CACHE_DIR / f"runs_q{question.number}_{key}.parquet"


def run_question(
    question: Question, programs: pd.DataFrame, calls: list[str], limits=Limits(), workers=None
) -> pd.DataFrame:
    """Behavior of every program on every call: columns program_id, call, behavior.

    Runs are cached per (program, call), so adding one test only runs that test.
    """
    path = _cache_path(question, limits)
    cached = pd.read_parquet(path) if path.exists() else pd.DataFrame(columns=COLUMNS)
    seen = set(zip(cached.program_id, cached.call, strict=True))

    jobs = []
    for pid, source in zip(programs.program_id, programs.source, strict=True):
        missing = [c for c in calls if (pid, c) not in seen]
        if missing:
            jobs.append((pid, source, missing))

    if jobs:
        with ThreadPoolExecutor(workers or min(16, os.cpu_count() or 1)) as pool:
            outs = pool.map(lambda j: run_program(question.prelude, j[1], j[2], limits), jobs)
            rows = [
                (pid, call, behavior)
                for (pid, _, missing), behaviors in zip(jobs, outs, strict=True)
                for call, behavior in zip(missing, behaviors, strict=True)
            ]
        cached = pd.concat([cached, pd.DataFrame(rows, columns=COLUMNS)], ignore_index=True)
        path.parent.mkdir(exist_ok=True)
        cached.to_parquet(path, index=False)

    keep = cached.program_id.isin(programs.program_id) & cached.call.isin(calls)
    return cached[keep].reset_index(drop=True)
