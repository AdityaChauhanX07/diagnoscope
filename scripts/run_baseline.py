"""Group the buggy attempts by the original tests alone, and check whether
those groups hide different mistakes.

Runs every attempt on the original tests, groups the buggy ones by behavior,
and, where hand labels exist, shows which labeled mistakes share each group.
The ambiguity check passes for a question if at least 3 groups hold 8+
attempts and at least 2 of those mix labeled attempts from 2+ different
patterns, so that added tests have something to separate. Where
eval/causes.csv recodes the labels by cause, the check is shown on both.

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


def read_codes(name, column):
    path = ROOT / "eval" / name
    if not path.exists():
        return pd.DataFrame(columns=["program_id", column])
    codes = pd.read_csv(path)
    return codes.loc[codes[column] != "unsure", ["program_id", column]]


# The check is judged on the original labels. Cause codes (eval/causes.csv)
# were written later and are reported alongside, never in place of them.
codes = read_codes("labels.csv", "label").merge(
    read_codes("causes.csv", "cause"), on="program_id", how="left"
)


def ambiguity(large, column):
    mixed = sum(1 for s in large if len(s[column]) > 1)
    return {"pass": len(large) >= 3 and mixed >= 2, "large": len(large), "mixed": mixed}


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
    groups = number_groups(keys[~passes]).merge(codes, on="program_id", how="left")
    has_causes = groups.cause.notna().any()

    summary = []
    for g, members in groups.groupby("group"):
        labels = members.label.value_counts()
        summary.append(
            {
                "group": int(g),
                "size": len(members),
                "labeled": int(labels.sum()),
                "patterns": labels.to_dict(),
                "causes": members.cause.value_counts().to_dict(),
                "signature": list(members.signature.iloc[0]),
            }
        )
    large = [s for s in summary if s["size"] >= LARGE]
    on_labels = ambiguity(large, "patterns")
    on_causes = ambiguity(large, "causes") if has_causes else None

    out = ROOT / "results" / f"q{number}" / "baseline"
    out.mkdir(parents=True, exist_ok=True)
    groups.drop(columns=["label", "cause"]).to_parquet(out / "groups.parquet", index=False)
    census = {
        "question": number,
        "distinct_tests": len(calls),
        "buggy": len(groups),
        "groups": len(summary),
        "large_groups": len(large),
        "ambiguous": on_labels,
        "ambiguous_causes": on_causes,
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
        if has_causes:
            mix += "  |  " + (", ".join(f"{k} {v}" for k, v in s["causes"].items()) or "-")
        print(f"  group {s['group']:>3}  size {s['size']:>4}  {mix}")
    for name, result in [("labels", on_labels), ("causes", on_causes)]:
        if result:
            verdict = "pass" if result["pass"] else "fail"
            counts = f"{result['large']} large, {result['mixed']} mixed"
            print(f"  ambiguity check on {name}: {verdict} ({counts})")
