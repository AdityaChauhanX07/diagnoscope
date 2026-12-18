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

from diagnoscope.banned import BANNED, banned_lines
from diagnoscope.dataset import load_programs, load_question, load_repairs
from diagnoscope.patterns import repair_lines
from diagnoscope.runner import run_program, run_question
from diagnoscope.signatures import signatures

ROOT = Path(__file__).resolve().parents[1]
RESULTS = ROOT / "results"
OUT = ROOT / "web" / "public" / "data"
FLAG_EXAMPLES = 3

parser = argparse.ArgumentParser(
    description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
)
parser.add_argument("questions", type=int, nargs="+", choices=[1, 3, 4, 5])
parser.add_argument("--run", default="full", help="engine run to export")
parser.add_argument("--local", action="store_true", help="run student code outside the container")
args = parser.parse_args()

if not args.local:
    os.environ["DIAGNOSCOPE_SANDBOX"] = "docker"


def split_tree(snaps, keys, n_original):
    """Every group after each added test, linked to the group it came from.

    Adding a test can only split groups, so each group has exactly one parent
    in the round before.
    """
    nodes, parent_of = [], None
    for r, snap in snaps.groupby("round"):
        snap = snap.set_index("program_id").group
        for g, members in snap.index.groupby(snap).items():
            parent = None
            if parent_of is not None:
                (p,) = set(parent_of[members])
                parent = f"{r - 1}:{p}"
            nodes.append(
                {
                    "id": f"{r}:{g}",
                    "round": int(r),
                    "group": int(g),
                    "size": len(members),
                    "parent": parent,
                    "signature": list(keys[members[0]][: n_original + r]),
                }
            )
        parent_of = snap
    return nodes


def patterns_for(folder, sources, repairs):
    path = folder / "patterns.json"
    if not path.exists():
        return []
    table = pd.read_json(path)
    out = []
    for row in table.to_dict(orient="records"):
        sample = row.get("sample")
        row["sample"] = [
            {
                "id": pid,
                "source": sources[pid],
                "repair": repair_lines(*repairs.loc[pid, ["buggy", "repair"]]),
            }
            for pid in (sample if isinstance(sample, list) else [])
        ]
        row["signature"] = list(row["signature"])
        for flag in ("evidence_checked", "try_checked"):
            if isinstance(row.get(flag), float) and not pd.isna(row[flag]):
                row[flag] = bool(row[flag])
        out.append({k: v for k, v in row.items() if not (isinstance(v, float) and pd.isna(v))})
    return out


def flags_for(question, cands, correct):
    """Correct attempts that disagree with the reference on validated inputs:
    possible hidden bugs the original tests never reached."""
    flagged = cands[cands.status == "flagged"]
    if flagged.empty:
        return []
    runs = run_question(question, correct, list(flagged.call))
    observed = runs.set_index(["program_id", "call"]).behavior
    by_program = {}
    for row in flagged.itertuples():
        for pid in row.disagree:
            by_program.setdefault(pid, []).append(
                {"call": row.call, "expected": row.expected, "observed": observed[pid, row.call]}
            )
    sources = correct.set_index("program_id").source
    return [
        {
            "id": pid,
            "source": sources[pid],
            "inputs": len(examples),
            "examples": examples[:FLAG_EXAMPLES],
        }
        for pid, examples in sorted(by_program.items(), key=lambda kv: -len(kv[1]))
    ]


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
    snaps = pd.read_parquet(folder / "groups.parquet")
    tests = pd.read_csv(folder / "tests.csv")
    cands = pd.read_parquet(folder / "candidates.parquet")
    meta = json.loads((folder / "run.json").read_text())

    originals = [t.call for t in question.distinct_tests]
    calls = originals + list(tests.call)
    expected = run_program(question.prelude, question.reference, calls)
    buggy = programs[programs.program_id.isin(snaps.program_id)]
    keys = signatures(run_question(question, buggy, calls), calls)
    correct = programs[programs.kind == "correct"]
    first = snaps["round"].min()
    last = snaps["round"].max()

    by_call = cands.drop_duplicates("call").set_index("call")
    added = []
    for row in tests.itertuples():
        cand = by_call.loc[row.call]
        added.append(
            {
                "round": int(row.round),
                "call": row.call,
                "source": row.source,
                "separated": int(row.separated),
                "gain": float(row.gain),
                "status": cand.status,
                "disagree": len(cand.disagree) if cand.disagree is not None else 0,
            }
        )

    eval_path = RESULTS / "eval" / f"q{number}.json"
    patterns = patterns_for(folder, buggy.set_index("program_id").source, load_repairs(number))
    flags = flags_for(question, cands, correct)
    data = {
        "question": number,
        "title": question.title,
        "description": question.description,
        "function": question.functions[0],
        "reference": question.reference.strip(),
        "run": args.run,
        "stopReason": meta["stop_reason"],
        "model": meta["model"] if "llm" in meta["settings"]["sources"] else None,
        "counts": {
            "attempts": int((programs.kind != "reference").sum()),
            "buggy": int((programs.kind == "wrong").sum()),
            "passing": int((programs.kind == "wrong").sum()) - len(buggy),
            "grouped": len(buggy),
            "correct": len(correct),
            "baselineGroups": int(snaps[snaps["round"] == first].group.nunique()),
            "finalGroups": int(snaps[snaps["round"] == last].group.nunique()),
            "originalTests": len(originals),
            "testsAdded": len(tests),
            "mistakes": sum(1 for p in patterns if not p["rare"] and p.get("likely_cause")),
            "flagged": len(flags),
        },
        "tests": [
            {"call": c, "expected": e, "original": i < len(originals)}
            for i, (c, e) in enumerate(zip(calls, expected, strict=True))
        ],
        "added": added,
        "candidates": cands.groupby(["source", "status"])
        .size()
        .unstack(fill_value=0)
        .to_dict(orient="index"),
        "nodes": split_tree(snaps, keys, len(originals)),
        "patterns": patterns,
        "flags": flags,
        "banned": banned_for(number, programs),
        "sources": dict(zip(buggy.program_id, buggy.source, strict=True)),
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
