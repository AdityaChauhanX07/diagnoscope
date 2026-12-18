"""Measure what an assignment costs to diagnose: Gemini calls, tokens, dollars
and wall time.

    python scripts/measure_costs.py 3 4 5 --cold 4 5

Each question runs scripts/run_engine.py and scripts/run_patterns.py under a
timer, into a throwaway run folder that is deleted afterwards. A warm run
replays the committed cache, so it times code execution alone and counts the
calls a fresh run makes. A cold run starts from an empty cache, pays for every
call and records the tokens Gemini reports. Warm questions without a cold run
get token estimates from the cold runs' tokens per character. Writes
results/costs.json.
"""

import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RUN = "cost-check"

# Paid-tier list prices in US dollars per million tokens, as of Dec 2026.
# Output includes thinking tokens, which Gemini bills as output. The price page
# doesn't list gemini-3.5-flash; it draws on Gemini 3.6 Flash's quota, so it is
# priced as 3.6 Flash, whose rates double on Jan 1, 2027.
PRICES = {
    "gemini-3.5-flash": {"input": 0.75, "output": 3.75},
    "gemini-3.5-flash-lite": {"input": 0.30, "output": 2.50},
}
PRICE_SOURCE = "https://ai.google.dev/gemini-api/docs/pricing"

parser = argparse.ArgumentParser(
    description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
)
parser.add_argument("questions", type=int, nargs="+", choices=[1, 3, 4, 5])
parser.add_argument("--cold", type=int, nargs="*", default=[], help="also run these cold")
args = parser.parse_args()


def timed(script, script_args, env):
    start = time.perf_counter()
    out = subprocess.run(
        [sys.executable, str(ROOT / "scripts" / script), *script_args],
        env=env,
        cwd=ROOT,
        capture_output=True,
        text=True,
        check=True,
    ).stdout
    return round(time.perf_counter() - start, 1), out


def measure(question, cold):
    with tempfile.TemporaryDirectory() as tmp:
        log = Path(tmp) / "calls.jsonl"
        env = os.environ | {"DIAGNOSCOPE_CALL_LOG": str(log), "PYTHONPATH": str(ROOT)}
        if cold:
            env["DIAGNOSCOPE_CACHE"] = str(Path(tmp) / "cache")
        try:
            engine_s, engine_out = timed("run_engine.py", [str(question), "--name", RUN], env)
            patterns_s, patterns_out = timed("run_patterns.py", [str(question), "--run", RUN], env)
        finally:
            shutil.rmtree(ROOT / "results" / f"q{question}" / RUN, ignore_errors=True)
        calls = [json.loads(line) for line in log.read_text().splitlines()] if log.exists() else []

    # A call that fails (a spent quota, say) is skipped by the engine, not
    # fatal, so a cold run only counts if nothing was skipped.
    failed = "no hypotheses for groups" in engine_out or "\n  group " in patterns_out
    models = {}
    for call in calls:
        m = models.setdefault(
            call["model"],
            {"calls": 0, "live": 0, "prompt_chars": 0, "reply_chars": 0, "seconds": 0.0},
        )
        m["calls"] += 1
        m["prompt_chars"] += call["prompt_chars"]
        m["reply_chars"] += call["reply_chars"]
        if not call["cached"]:
            # One usage entry per attempt; a rejected reply costs tokens too.
            m["live"] += 1
            m["seconds"] += call["seconds"]
            m["input_tokens"] = m.get("input_tokens", 0) + sum(
                u.get("prompt_tokens", 0) for u in call["usage"]
            )
            m["output_tokens"] = m.get("output_tokens", 0) + sum(
                u.get("total_tokens", 0) - u.get("prompt_tokens", 0) for u in call["usage"]
            )
    return {
        "question": question,
        "cold": cold,
        "complete": not failed,
        "seconds": {"engine": engine_s, "patterns": patterns_s},
        "models": models,
    }


def dollars(models):
    return sum(
        m["input_tokens"] / 1e6 * PRICES[name]["input"]
        + m["output_tokens"] / 1e6 * PRICES[name]["output"]
        for name, m in models.items()
    )


runs = [measure(q, cold=False) for q in args.questions]
runs += [measure(q, cold=True) for q in args.cold]

# Tokens per character, from cold runs that finished.
rates = {}
for run in runs:
    if not (run["cold"] and run["complete"]):
        continue
    for name, m in run["models"].items():
        r = rates.setdefault(name, {"prompt_chars": 0, "reply_chars": 0, "input": 0, "output": 0})
        r["prompt_chars"] += m["prompt_chars"]
        r["reply_chars"] += m["reply_chars"]
        r["input"] += m["input_tokens"]
        r["output"] += m["output_tokens"]
rates = {
    name: {
        "input_per_prompt_char": r["input"] / r["prompt_chars"],
        "output_per_reply_char": r["output"] / r["reply_chars"],
    }
    for name, r in rates.items()
}

for run in runs:
    if run["cold"]:
        run["usd"] = round(dollars(run["models"]), 4) if run["complete"] else None
        continue
    estimated = {}
    for name, m in run["models"].items():
        if name not in rates:
            break
        estimated[name] = m | {
            "input_tokens": round(m["prompt_chars"] * rates[name]["input_per_prompt_char"]),
            "output_tokens": round(m["reply_chars"] * rates[name]["output_per_reply_char"]),
        }
    else:
        run["estimated"] = estimated
        run["usd_estimated"] = round(dollars(estimated), 4)

report = {
    "measured": date.today().isoformat(),
    "prices_per_million_tokens": PRICES,
    "price_source": PRICE_SOURCE,
    "tokens_per_char": rates,
    "runs": runs,
}
(ROOT / "results" / "costs.json").write_text(json.dumps(report, indent=1) + "\n")

for run in runs:
    calls = sum(m["calls"] for m in run["models"].values())
    usd = run.get("usd", run.get("usd_estimated"))
    print(
        f"q{run['question']} {'cold' if run['cold'] else 'warm'}"
        f"{'' if run['complete'] else ' (incomplete)'}: {calls} calls, "
        f"engine {run['seconds']['engine']}s, patterns {run['seconds']['patterns']}s, "
        f"${usd if usd is not None else '?'}{'' if run['cold'] else ' estimated'}"
    )
