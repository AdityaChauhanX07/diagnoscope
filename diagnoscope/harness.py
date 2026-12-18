"""Run one student program on a list of calls, in its own process.

The runner starts this as `python -s -P harness.py` and writes a JSON job to
stdin. Each call's behavior is written as one JSON line as soon as it finishes,
so if the process gets killed partway the runner still knows how far it got.

Behaviors:
    V:<repr of the return value>
    E:<exception type>
    TIMEOUT       the call ran past its time limit
    LOADERR       the program itself fails to load

A call to a function the program never defines gives E:NameError, which keeps
question 2 (three functions per program) honest.

Only the standard library is used here, so this file runs unchanged inside
the sandbox image.
"""

import ast
import json
import os
import resource
import signal
import sys
import zlib


class CallTimeout(BaseException):
    # BaseException so a student's `except Exception:` can't swallow it
    pass


def on_alarm(signum, frame):
    raise CallTimeout


def set_limits(cpu_seconds, memory_mb):
    resource.setrlimit(resource.RLIMIT_CPU, (cpu_seconds, cpu_seconds + 1))
    memory = memory_mb * 1024 * 1024
    resource.setrlimit(resource.RLIMIT_AS, (memory, memory))
    resource.setrlimit(resource.RLIMIT_FSIZE, (1 << 20, 1 << 20))


def build_call(call):
    # Calls were checked by diagnoscope.parse before they got here. Parsing
    # again for every call gives each one fresh argument objects, which matters
    # because some programs (and question 5's reference) mutate their input.
    node = ast.parse(call, mode="eval").body
    return node.func.id, [ast.literal_eval(a) for a in node.args]


def describe(value):
    text = repr(value)
    # A runaway program can build a huge result; keep signatures readable but
    # still distinct.
    if len(text) > 2000:
        text = f"{text[:1000]}...<{len(text)} chars, crc {zlib.crc32(text.encode()):08x}>"
    return "V:" + text


job = json.load(sys.stdin)
set_limits(job["cpu_seconds"], job["memory_mb"])

# Results go out on a private copy of stdout. Real fds 0 and 1 point at
# /dev/null so student prints and input() calls can't interfere.
results = os.fdopen(os.dup(1), "w")
devnull = os.open(os.devnull, os.O_RDWR)
os.dup2(devnull, 0)
os.dup2(devnull, 1)


def emit(behavior):
    results.write(json.dumps(behavior) + "\n")
    results.flush()


signal.signal(signal.SIGALRM, on_alarm)
timeout = job["call_timeout"]
namespace = {"__name__": "student"}

try:
    signal.setitimer(signal.ITIMER_REAL, timeout)
    exec(compile(job["prelude"] + "\n" + job["source"], "student.py", "exec"), namespace)
    signal.setitimer(signal.ITIMER_REAL, 0)
except BaseException:
    signal.setitimer(signal.ITIMER_REAL, 0)
    for _ in job["calls"]:
        emit("LOADERR")
    sys.exit(0)

for call in job["calls"]:
    name, args = build_call(call)
    if name not in namespace:
        emit("E:NameError")
        continue
    try:
        signal.setitimer(signal.ITIMER_REAL, timeout)
        behavior = describe(namespace[name](*args))
        signal.setitimer(signal.ITIMER_REAL, 0)
    except CallTimeout:
        behavior = "TIMEOUT"
    except BaseException as exc:
        signal.setitimer(signal.ITIMER_REAL, 0)
        behavior = "E:" + type(exc).__name__
    emit(behavior)
