"""Baseline and ambiguity census (Gate 1).

Runs every attempt on the original tests, groups the buggy ones by behavior,
and, where hand labels exist, shows which labeled mistakes share each group.
Gate 1 passes for a question if at least 3 groups hold 8+ attempts and at
least 2 of those mix labeled attempts from 2+ different patterns.

    python scripts/run_baseline.py 3 5
"""

import argparse
import json
import os
from pathlib import Path

import pandas as pd

from diagnoscope.dataset import load_programs, load_question
from diagnoscope.runner import run_program, run_question
from diagnoscope.signatures import number_groups, signatures

ROOT = Path(__file__).resolve().parents[1]
LARGE = 8

parser = argparse.ArgumentParser(
    description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
)
parser.add_argument("questions", type=int, nargs="+", choices=[1, 3, 4, 5])
parser.add_argument("--local", action="store_true", help="run student code outside the container")
args = parser.parse_args()

if not args.local:
    os.environ["DIAGNOSCOPE_SANDBOX"] = "docker"

labels_path = ROOT / "eval" / "labels.csv"
labels = pd.read_csv(labels_path) if labels_path.exists() else pd.DataFrame(columns=["program_id"])
labels = labels[labels.get("label", pd.Series(dtype=str)) != "unsure"]

for number in args.questions:
    question = load_question(number)
    programs = load_programs([number])
    calls = [t.call for t in question.distinct_tests]
    expected = run_program(question.prelude, question.reference, calls)
    runs = run_question(question, programs[programs.kind != "reference"], calls)

    correct_ids = set(programs.program_id[programs.kind == "correct"])
    correct = runs[runs.program_id.isin(correct_ids)]
    want = dict(zip(calls, expected, strict=True))
    off = sorted(set(correct.program_id[correct.behavior != correct.call.map(want)]))

    keys = signatures(runs[~runs.program_id.isin(correct_ids)], calls)
    passes = keys.map(tuple(expected).__eq__)
    passing = sorted(keys.index[passes])
    groups = number_groups(keys[~passes])
    groups = groups.merge(labels[["program_id", "label"]], on="program_id", how="left")

    summary = []
    for g, members in groups.groupby("group"):
        counts = members.label.value_counts()
        summary.append(
            {
                "group": int(g),
                "size": len(members),
                "labeled": int(counts.sum()),
                "patterns": counts.to_dict(),
                "mixed": len(counts) > 1,
                "signature": list(members.signature.iloc[0]),
            }
        )
    large = [s for s in summary if s["size"] >= LARGE]
    mixed = [s for s in large if s["mixed"]]
    gate = len(large) >= 3 and len(mixed) >= 2

    out = ROOT / "results" / f"q{number}" / "baseline"
    out.mkdir(parents=True, exist_ok=True)
    groups.drop(columns="label").to_parquet(out / "groups.parquet", index=False)
    census = {
        "question": number,
        "distinct_tests": len(calls),
        "buggy": len(groups),
        "groups": len(summary),
        "large_groups": len(large),
        "mixed_large_groups": len(mixed),
        "gate_1": gate,
        "correct_disagreeing": off,
        "wrong_but_passing": passing,
        "summary": summary,
    }
    (out / "census.json").write_text(json.dumps(census, indent=1) + "\n")

    print(f"\nQuestion {number}: {question.title}")
    print(f"  {len(groups)} buggy attempts, {len(calls)} distinct tests, {len(summary)} groups")
    print(f"  correct attempts that disagree with the reference: {off or 'none'}")
    print(f"  attempts filed as wrong that pass every test (left out): {len(passing)}")
    for s in large:
        mix = ", ".join(f"{k} {v}" for k, v in s["patterns"].items()) or "no labels"
        print(f"  group {s['group']:>3}  size {s['size']:>4}  {mix}")
    print(f"  Gate 1: {'pass' if gate else 'fail'} ({len(large)} large, {len(mixed)} mixed)")
