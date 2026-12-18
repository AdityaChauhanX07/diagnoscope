"""Export saved results as the JSON the web app reads.

    python scripts/export_site.py 3 4
    python scripts/export_site.py 3 --run random-only

Writes web/public/data/q<N>.json for each question and web/public/data/index.json
listing them. Needs the dataset (for sample programs and repairs) and runs
student code only through the runner's cache, inside the sandbox unless
--local is given.
"""

import argparse
import json
import os
import re
from pathlib import Path

import pandas as pd

from diagnoscope import export
from diagnoscope.banned import BANNED, banned_lines
from diagnoscope.dataset import load_programs, load_question, load_repairs

ROOT = Path(__file__).resolve().parents[1]
RESULTS = ROOT / "results"
OUT = ROOT / "web" / "public" / "data"

parser = argparse.ArgumentParser(
    description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
)
parser.add_argument("questions", type=int, nargs="+", choices=[1, 3, 4, 5])
parser.add_argument("--run", default="full", help="engine run to export")
parser.add_argument("--local", action="store_true", help="run student code outside the container")
args = parser.parse_args()

if not args.local:
    os.environ["DIAGNOSCOPE_SANDBOX"] = "docker"


def banned_for(question, programs):
    """Attempts that reach a forbidden built-in, and how many more only mention
    its name (their own variable, or a comment), which a text search would flag."""
    names = BANNED.get(question)
    if not names:
        return None
    word = re.compile(rf"\b({'|'.join(names)})\b")
    attempts, lookalikes = [], 0
    for row in programs[programs.kind != "reference"].itertuples():
        if lines := banned_lines(row.source, names):
            attempts.append(
                {
                    "id": row.program_id,
                    "correct": row.kind == "correct",
                    "lines": lines,
                    "source": row.source,
                }
            )
        elif word.search(row.source):
            lookalikes += 1
    return {"names": list(names), "attempts": attempts, "lookalikes": lookalikes}


def hint_ratings_for(question):
    path = ROOT / "eval" / "hint_ratings.csv"
    if not path.exists():
        return None
    rated = pd.read_csv(path, keep_default_na=False)
    return rated[rated.question == question].drop(columns="question").to_dict("records") or None


def cost_for(question):
    """Cost and wall time from scripts/measure_costs.py: the uncached run when
    there is one, otherwise the estimate from a cached run's reply sizes."""
    path = RESULTS / "costs.json"
    if not path.exists():
        return None
    costs = json.loads(path.read_text())
    runs = {r["cold"]: r for r in costs["runs"] if r["question"] == question and r["complete"]}
    if not runs:
        return None
    cold, warm = runs.get(True), runs.get(False)
    run = cold or warm
    return {
        "usd": run["usd"] if cold else run["usd_estimated"],
        "estimated": cold is None,
        "calls": {model: m["calls"] for model, m in run["models"].items()},
        "seconds": cold["seconds"] if cold else None,
        "cachedSeconds": warm["seconds"] if warm else None,
        "prices": costs["prices_per_million_tokens"],
        "measured": costs["measured"],
    }


exported = []
for number in args.questions:
    folder = RESULTS / f"q{number}" / args.run
    if not (folder / "groups.parquet").exists():
        print(f"q{number}: no {args.run} run in {folder}, skipped")
        continue
    question = load_question(number)
    programs = load_programs([number])
    eval_path = RESULTS / "eval" / f"q{number}.json"
    data = export.question_data(question, programs, folder, load_repairs(number)) | {
        "banned": banned_for(number, programs),
        "evaluation": json.loads(eval_path.read_text()) if eval_path.exists() else None,
        "hintRatings": hint_ratings_for(number),
        "cost": cost_for(number),
    }
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / f"q{number}.json").write_text(json.dumps(data, default=lambda o: o.item()))
    exported.append(
        {"question": number, "title": question.title, "function": question.functions[0]}
        | data["counts"]
    )
    print(
        f"q{number}: {len(data['nodes'])} nodes, {len(data['patterns'])} patterns, "
        f"{len(data['flags'])} flagged correct attempts"
    )

index_path = OUT / "index.json"
index = json.loads(index_path.read_text()) if index_path.exists() else []
index = [q for q in index if q["question"] not in {e["question"] for e in exported}] + exported
index_path.write_text(json.dumps(sorted(index, key=lambda q: q["question"]), indent=1) + "\n")
