"""Score every grouping method against the hand labels and the cause codes.

    python scripts/run_eval.py 3 5

  M1  original tests only, grouped by behavior (the autograder's view)
  M2  M1 signatures plus AST features, clustered into as many groups as M4
      ends with (A1 until M4 exists)
  M3  original tests plus the first 5 random inputs that pass validation, no
      selection; averaged over 5 seeds
  M4  the engine with every source          results/q<N>/full
  A1  the engine with random inputs only    results/q<N>/random-only
  A2  the engine with LLM inputs only       results/q<N>/llm-only

Engine methods are read from saved runs and skipped when a run is missing.
Writes results/eval/q<N>.json.
"""

import argparse
import json
import os
from pathlib import Path
from statistics import mean

import pandas as pd

from diagnoscope.candidates import random_candidates
from diagnoscope.dataset import load_programs, load_question
from diagnoscope.evaluate import mixed_resolved, pair_scores, static_clusters
from diagnoscope.runner import run_program, run_question
from diagnoscope.signatures import feature_matrix, number_groups, signatures
from diagnoscope.validate import ACCEPTED, validate

ROOT = Path(__file__).resolve().parents[1]
RESULTS = ROOT / "results"
ENGINE_RUNS = {"M4": "full", "A1": "random-only", "A2": "llm-only"}
M3_TESTS = 5
M3_SEEDS = range(5)

parser = argparse.ArgumentParser(
    description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
)
parser.add_argument("questions", type=int, nargs="+", choices=[3, 5])
parser.add_argument("--local", action="store_true", help="run student code outside the container")
args = parser.parse_args()

if not args.local:
    os.environ["DIAGNOSCOPE_SANDBOX"] = "docker"


def read_codes(name, column, number):
    path = ROOT / "eval" / name
    if not path.exists():
        return pd.Series(dtype=str)
    codes = pd.read_csv(path)
    codes = codes[(codes.question == number) & (codes[column] != "unsure")]
    return codes.set_index("program_id")[column]


def grouping(keys):
    return number_groups(keys).set_index("program_id").group


def score_all(groups, base, label_sets):
    return {
        name: {**pair_scores(groups, labels), **mixed_resolved(base, groups, labels)}
        for name, labels in label_sets.items()
    }


def m3_scores(groupings, base, label_sets):
    per_seed = [score_all(g, base, label_sets) for g in groupings]
    out = {}
    for name in label_sets:
        runs = [s[name] for s in per_seed]
        out[name] = {
            key: mean(r[key] for r in runs) for key in ("precision", "recall", "f1", "ari")
        }
        out[name]["f1_range"] = [min(r["f1"] for r in runs), max(r["f1"] for r in runs)]
        out[name]["mixed"] = runs[0]["mixed"]
        out[name]["resolved"] = mean(len(r["resolved"]) for r in runs)
    return out


def engine_run(number, folder, label_sets):
    path = RESULTS / f"q{number}" / folder
    if not (path / "groups.parquet").exists():
        return None
    snaps = pd.read_parquet(path / "groups.parquet")
    tests = pd.read_csv(path / "tests.csv")
    cands = pd.read_parquet(path / "candidates.parquet")
    meta = json.loads((path / "run.json").read_text())
    by_round = {r: s.set_index("program_id").group for r, s in snaps.groupby("round")}
    return {
        "groups": by_round[max(by_round)],
        "tests_added": len(tests),
        "f1_by_tests_added": {
            name: [pair_scores(by_round[r], labels)["f1"] for r in sorted(by_round)]
            for name, labels in label_sets.items()
        },
        "selected_from": tests.source.value_counts().to_dict(),
        "candidates": cands.groupby(["source", "status"])
        .size()
        .unstack(fill_value=0)
        .to_dict(orient="index"),
        "stop_reason": meta["stop_reason"],
    }


for number in args.questions:
    question = load_question(number)
    programs = load_programs([number])
    buggy = programs[programs.kind == "wrong"]
    correct = programs[programs.kind == "correct"]
    calls = [t.call for t in question.distinct_tests]
    expected = tuple(run_program(question.prelude, question.reference, calls))
    keys = signatures(run_question(question, buggy, calls), calls)
    keys = keys[keys.map(expected.__ne__)]  # attempts that pass every test are left out
    buggy = buggy[buggy.program_id.isin(keys.index)]

    label_sets = {
        name: codes[codes.index.isin(keys.index)]
        for name, codes in [
            ("labels", read_codes("labels.csv", "label", number)),
            ("causes", read_codes("causes.csv", "cause", number)),
        ]
        if not codes.empty
    }
    base = grouping(keys)

    m3 = []
    for seed in M3_SEEDS:
        checked = validate(question, random_candidates(question, 100, seed), correct, calls)
        chosen = list(checked.call[checked.status.isin(ACCEPTED)].head(M3_TESTS))
        runs = run_question(question, buggy, calls + chosen)
        m3.append(grouping(signatures(runs, calls + chosen)))

    methods = {
        "M1": {"tests_added": 0, "groups": base},
        "M3": {"tests_added": M3_TESTS, "groups": None},
    }
    for method, folder in ENGINE_RUNS.items():
        run = engine_run(number, folder, label_sets)
        if run:
            methods[method] = run

    k_from = next((m for m in ("M4", "A1") if m in methods), None)
    if k_from:
        k = methods[k_from]["groups"].nunique()
        features = feature_matrix(buggy.set_index("program_id").source)
        methods["M2"] = {
            "tests_added": 0,
            "groups": static_clusters(keys, features, k),
            "k_matched_to": k_from,
        }

    report = {"question": number, "labeled": {n: len(s) for n, s in label_sets.items()}}
    for method in ["M1", "M2", "M3", "M4", "A1", "A2"]:
        if method not in methods:
            continue
        entry = methods[method]
        if method == "M3":
            entry["groups"] = mean(g.nunique() for g in m3)
            entry["scores"] = m3_scores(m3, base, label_sets)
        else:
            found = entry.pop("groups")
            entry["groups"] = int(found.nunique())
            entry["scores"] = score_all(found, base, label_sets)
        report[method] = entry

    out = RESULTS / "eval"
    out.mkdir(parents=True, exist_ok=True)
    (out / f"q{number}.json").write_text(
        json.dumps(report, indent=1, default=lambda o: o.item()) + "\n"
    )

    print(f"\nQuestion {number}: {question.title}")
    for name, labels in label_sets.items():
        print(f"\n  scored on {name} ({len(labels)} programs)")
        print("  method  tests  groups  precision  recall     F1    ARI  mixed resolved")
        for method in ["M1", "M2", "M3", "M4", "A1", "A2"]:
            if method not in report:
                continue
            entry = report[method]
            s = entry["scores"][name]
            resolved = s["resolved"] if method == "M3" else len(s["resolved"])
            print(
                f"  {method:<6} {entry['tests_added']:>6} {entry['groups']:>7.0f}"
                f" {s['precision']:>10.3f} {s['recall']:>7.3f} {s['f1']:>6.3f} {s['ari']:>6.3f}"
                f"  {resolved:>5g} of {len(s['mixed'])}"
            )
