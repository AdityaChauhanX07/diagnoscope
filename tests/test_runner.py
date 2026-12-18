import subprocess
import sys
from ast import literal_eval

import pytest
from conftest import needs_data

from diagnoscope.dataset import load_question
from diagnoscope.runner import Limits, run_batch_in_sandbox, run_program

# The harness relies on Unix-only resource limits and timers. On Windows, run
# programs through scripts/sandbox.sh instead.
pytestmark = pytest.mark.skipif(sys.platform == "win32", reason="harness needs Unix")

FAST = Limits(call_timeout=0.5, cpu_seconds=3, memory_mb=256)


def behaviors(source, calls, prelude=""):
    return run_program(prelude, source, calls, FAST)


def test_values_and_exceptions():
    src = "def f(x):\n    return 10 // x\n"
    assert behaviors(src, ["f(2)", "f(0)"]) == ["V:5", "E:ZeroDivisionError"]


def test_repr_tells_list_from_tuple():
    src = "def f(x):\n    return tuple(x)\n"
    assert behaviors(src, ["f([1, 2])"]) == ["V:(1, 2)"]


def test_infinite_loop_times_out_and_later_calls_still_run():
    src = "def f(x):\n    while x:\n        pass\n    return 'done'\n"
    assert behaviors(src, ["f(1)", "f(0)"]) == ["TIMEOUT", "V:'done'"]


def test_swallowed_timeout_still_hits_the_cpu_limit():
    # The alarm fires inside the try and gets swallowed; only RLIMIT_CPU stops this.
    src = """
def f(x):
    while True:
        try:
            while True:
                pass
        except BaseException:
            pass
"""
    assert behaviors(src, ["f(1)"]) == ["TIMEOUT"]


def test_broken_file_is_loaderr():
    assert behaviors("def f(x)\n    return x\n", ["f(1)", "f(2)"]) == ["LOADERR"] * 2


def test_module_level_crash_is_loaderr():
    assert behaviors("raise SystemExit\ndef f(x): return x\n", ["f(1)"]) == ["LOADERR"]


def test_missing_function_is_name_error():
    assert behaviors("def g(x):\n    return x\n", ["f(1)"]) == ["E:NameError"]


def test_prints_and_input_do_not_leak():
    src = "print('noise')\ndef f(x):\n    print('more noise')\n    return input()\n"
    assert behaviors(src, ["f(1)"]) == ["E:EOFError"]


def test_exit_inside_a_call_is_an_exception():
    src = "import sys\ndef f(x):\n    sys.exit(3)\n"
    assert behaviors(src, ["f(1)"]) == ["E:SystemExit"]


def test_hard_exit_is_a_crash_and_the_rest_continue():
    src = "import os\ndef f(x):\n    if x:\n        os._exit(0)\n    return x\n"
    assert behaviors(src, ["f(1)", "f(0)"]) == ["CRASH", "V:0"]


def test_memory_hog_hits_the_limit():
    src = "def f(x):\n    return len([0] * (10 ** 9))\n"
    assert behaviors(src, ["f(1)"]) == ["E:MemoryError"]


def test_each_call_gets_fresh_arguments():
    # Mutating the argument in one call must not affect the next call.
    src = "def f(lst):\n    lst.append(0)\n    return len(lst)\n"
    assert behaviors(src, ["f([1])", "f([1])"]) == ["V:2", "V:2"]


def test_huge_results_are_shortened_but_distinct():
    src = "def f(x):\n    return list(range(x))\n"
    a, b = behaviors(src, ["f(5000)", "f(5001)"])
    assert len(a) < 1200
    assert a != b


@needs_data
@pytest.mark.parametrize("number", [1, 3, 4, 5])
def test_reference_passes_its_own_tests(number):
    q = load_question(number)
    calls = [t.call for t in q.tests]
    got = run_program(q.prelude, q.reference, calls)
    assert got == ["V:" + repr(literal_eval(t.expected)) for t in q.tests]


def docker_ready():
    try:
        return subprocess.run(["docker", "info"], capture_output=True, timeout=10).returncode == 0
    except (OSError, subprocess.TimeoutExpired):
        return False


@pytest.mark.skipif(not docker_ready(), reason="docker daemon not available")
def test_sandbox_batches_match_local_runs():
    jobs = [
        ("def f(x):\n    return x * 2\n", ["f(2)", "f('a')"]),
        ("def f(x):\n    while True:\n        pass\n", ["f(1)"]),
        (
            "import urllib.request\ndef f(x):\n"
            "    return urllib.request.urlopen('https://example.com', timeout=3).status\n",
            ["f(1)"],
        ),
    ]
    fast = Limits(call_timeout=0.5, cpu_seconds=3, memory_mb=256)
    inside = run_batch_in_sandbox("", jobs, fast)
    assert inside[:2] == [["V:4", "V:'aa'"], ["TIMEOUT"]]
    assert inside[2][0].startswith("E:")  # no network in the sandbox
