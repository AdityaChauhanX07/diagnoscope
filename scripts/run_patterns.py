"""Turn a saved engine run into error patterns with likely causes and hint drafts.

    python scripts/run_patterns.py 3 --limit 12
    python scripts/run_patterns.py 3 --run random-only --model gemini-3.5-flash
    python scripts/run_patterns.py 3 4 5 --names-only

Reads results/q<N>/<run>/ and writes patterns.json there. Each group of three
or more programs costs one LLM call, largest first, up to --limit; replies are
cached, so raising the limit later only pays for the new groups. One more call
per question gives the drafted causes their short titles; --names-only redoes
just that on a saved patterns.json.
"""

import argparse
import os
from pathlib import Path

import pandas as pd

from diagnoscope import patterns
from diagnoscope.dataset import load_programs, load_question, load_repairs

RESULTS = Path(__file__).resolve().parents[1] / "results"

parser = argparse.ArgumentParser(
    description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
)
parser.add_argument("questions", type=int, nargs="+", choices=[1, 3, 4, 5])
parser.add_argument("--run", default="full", help="engine run to read")
parser.add_argument("--limit", type=int, default=12, help="most groups to send to the LLM")
parser.add_argument("--model", default=patterns.MODEL)
parser.add_argument("--local", action="store_true", help="run student code outside the container")
parser.add_argument("--names-only", action="store_true", help="retitle a saved patterns.json")
args = parser.parse_args()

if not args.local:
    os.environ["DIAGNOSCOPE_SANDBOX"] = "docker"

for number in args.questions:
    folder = RESULTS / f"q{number}" / args.run
    question = load_question(number)
    if args.names_only:
        saved = pd.read_json(folder / "patterns.json")
        # Read back, these columns are floats with NaN for groups never asked.
        for flag in ("evidence_checked", "try_checked"):
            saved[flag] = saved[flag].astype("boolean")
        table = patterns.name(saved, question.description)
        table.to_json(folder / "patterns.json", orient="records", indent=1)
        print(f"q{number}: {int(table.get('title', pd.Series()).notna().sum())} titles")
        continue
    programs = load_programs([number])
    table = patterns.summarize_run(
        question, programs, folder, load_repairs(number), args.limit, args.model
    )
    table.to_json(folder / "patterns.json", orient="records", indent=1)

    sent = int((table.likely_cause.notna() & (table.likely_cause != patterns.NOT_LOADING)).sum())
    print(f"q{number}: {len(table)} groups, {int(table.rare.sum())} rare, {sent} summarized")
    if "error" in table:
        for _, row in table[table.error.notna()].iterrows():
            print(f"  group {row.group}: {row.error[:200]}")
