"""Hand-label the sampled buggy attempts, one program at a time.

Shows each program's code and Refactory's repair diff, never any run results.
Every answer is appended to the output CSV immediately, so you can quit with
q and pick up where you left off.

    python scripts/label.py                    # the full 90-program sample
    python scripts/label.py --question 5
    python scripts/label.py --limit 20 --out eval/labels_r2.csv   # second rater
    python scripts/label.py --redo-unsure      # revisit programs marked unsure
"""

import argparse
import difflib
import os
import re
import sys
from pathlib import Path

import pandas as pd

from diagnoscope.dataset import load_programs, load_question, load_repairs

EVAL = Path(__file__).resolve().parents[1] / "eval"
FIELDS = ["question", "program_id", "label", "note"]

parser = argparse.ArgumentParser(
    description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
)
parser.add_argument("--question", type=int, choices=[3, 5])
parser.add_argument("--out", type=Path, default=EVAL / "labels.csv")
parser.add_argument("--limit", type=int, help="stop after this many programs per question")
parser.add_argument("--redo-unsure", action="store_true", help="relabel programs marked unsure")
args = parser.parse_args()

if sys.platform == "win32":
    os.system("")  # makes the Windows console honour ANSI color codes
color = sys.stdout.isatty()


def paint(text, code):
    return f"\033[{code}m{text}\033[0m" if color else text


def read_taxonomy(path):
    codes, question = {}, None
    for line in path.read_text(encoding="utf-8").splitlines():
        if m := re.match(r"## Question (\d+)", line):
            question = int(m[1])
            codes[question] = []
        elif question and (m := re.match(r"\| `([a-z-]+)` \| ([^|]+?) \|", line)):
            codes[question].append((m[1], m[2]))
    return codes


def repair_diff(row):
    if not isinstance(row.repair, str):
        return paint("  (Refactory found no repair)", "2")
    lines = difflib.unified_diff(row.buggy.splitlines(), row.repair.splitlines(), lineterm="", n=1)
    out = []
    for line in list(lines)[2:]:
        if line.startswith("-"):
            out.append(paint(line, "31"))
        elif line.startswith("+"):
            out.append(paint(line, "32"))
        else:
            out.append(paint(line, "2"))
    return "\n".join(out)


taxonomy = read_taxonomy(EVAL / "taxonomy.md")
sample = pd.read_csv(EVAL / "sample.csv").query("purpose == 'label'")
if args.question:
    sample = sample[sample.question == args.question]
if args.limit:
    sample = sample.groupby("question").head(args.limit)

HOW_TO = """
For each program: read the code (and the repair, if it helps), decide which
mistake it makes, and type the number of the matching pattern. Type u only if
you really can't tell. Notes are optional; press Enter to skip them.
"""

if args.out.exists():
    labels = pd.read_csv(args.out, dtype={"note": str}, keep_default_na=False)
else:
    labels = pd.DataFrame(columns=FIELDS)

redo = set(labels.program_id[labels.label == "unsure"]) if args.redo_unsure else set()
todo = sample[~sample.program_id.isin(set(labels.program_id) - redo)]
labeled = len(sample) - len(todo)
print(f"{labeled} labeled, {len(todo)} to go -> {args.out}")
print(HOW_TO)

for q, rows in todo.groupby("question"):
    question = load_question(q)
    sources = load_programs([q]).set_index("program_id").source
    repairs = load_repairs(q)
    codes = taxonomy[q]
    menu = "\n".join(f"  {i:>2}  {code:<24}{name}" for i, (code, name) in enumerate(codes, 1))

    print(paint(f"\n=== Question {q}: {question.title}", "1"))
    print(question.description)

    for pid in rows.program_id:
        print(paint(f"\n--- [{labeled + 1}/{len(sample)}] {pid}", "1;36"))
        for n, line in enumerate(sources[pid].rstrip().splitlines(), 1):
            print(f"{n:3} {line}")
        print(paint("\nRefactory repair:", "1"))
        print(repair_diff(repairs.loc[pid]))
        print(f"\nWhich mistake does this program make?\n{menu}")

        while True:
            answer = input("number (u = can't tell, s = skip, q = quit)> ").strip().lower()
            if answer == "q":
                sys.exit(0)
            if answer == "s":
                label = None
                break
            if answer == "u":
                label = "unsure"
                break
            if answer.isdigit() and 1 <= int(answer) <= len(codes):
                label = codes[int(answer) - 1][0]
                break
            if answer in {code for code, _ in codes}:
                label = answer
                break
            print(f"  type a number from 1 to {len(codes)}, or u, s or q")

        if label is None:
            continue
        print(f"  -> {label}")
        note = input("note, optional (Enter to skip)> ").strip()
        row = pd.DataFrame([[q, pid, label, note]], columns=FIELDS)
        labels = pd.concat([labels[labels.program_id != pid], row], ignore_index=True)
        labels.sort_values(["question", "program_id"]).to_csv(args.out, index=False)
        labeled += 1

print(f"\n{labeled} of {len(sample)} labeled in {args.out}")
