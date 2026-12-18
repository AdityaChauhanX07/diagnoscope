"""Turn a saved engine run into error patterns with likely causes and hint drafts.

    python scripts/run_patterns.py 3 --limit 12
    python scripts/run_patterns.py 3 --run random-only --model gemini-3.5-flash

Reads results/q<N>/<run>/ and writes patterns.json there. Each group of three
or more programs costs one LLM call, largest first, up to --limit; replies are
cached, so raising the limit later only pays for the new groups.
"""

import argparse
import os
from pathlib import Path

import pandas as pd

from diagnoscope import patterns
from diagnoscope.dataset import load_programs, load_question, load_repairs
from diagnoscope.runner import run_program, run_question
from diagnoscope.signatures import signatures

RESULTS = Path(__file__).resolve().parents[1] / "results"

parser = argparse.ArgumentParser(
    description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
)
parser.add_argument("questions", type=int, nargs="+", choices=[1, 3, 4, 5])
parser.add_argument("--run", default="full", help="engine run to read")
parser.add_argument("--limit", type=int, default=12, help="most groups to send to the LLM")
parser.add_argument("--model", default=patterns.MODEL)
parser.add_argument("--local", action="store_true", help="run student code outside the container")
args = parser.parse_args()

if not args.local:
    os.environ["DIAGNOSCOPE_SANDBOX"] = "docker"

for number in args.questions:
    folder = RESULTS / f"q{number}" / args.run
    question = load_question(number)
    programs = load_programs([number])
    snaps = pd.read_parquet(folder / "groups.parquet")
    final = snaps[snaps["round"] == snaps["round"].max()].set_index("program_id").group
    buggy = programs[programs.program_id.isin(final.index)]

    added = pd.read_csv(folder / "tests.csv")
    calls = [t.call for t in question.distinct_tests] + list(added.call)
    expected = dict(
        zip(calls, run_program(question.prelude, question.reference, calls), strict=True)
    )
    keys = signatures(run_question(question, buggy, calls), calls)

    table = patterns.summarize(
        question,
        final,
        keys,
        calls,
        expected,
        buggy.set_index("program_id").source,
        load_repairs(number),
        limit=args.limit,
        model=args.model,
    )
    table["members"] = table.group.map(final.index.groupby(final)).map(list)
    table["model"] = args.model
    table.to_json(folder / "patterns.json", orient="records", indent=1)

    sent = int((table.likely_cause.notna() & (table.likely_cause != patterns.NOT_LOADING)).sum())
    print(f"q{number}: {len(table)} groups, {int(table.rare.sum())} rare, {sent} summarized")
    if "error" in table:
        for _, row in table[table.error.notna()].iterrows():
            print(f"  group {row.group}: {row.error[:200]}")
