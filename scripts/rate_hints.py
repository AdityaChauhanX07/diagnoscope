"""Rate the drafted cause and hint for 30 error patterns.

The 30 are every drafted pattern for questions 3 and 5, which have hand labels
to check against, plus the 7 largest for question 4. Each pattern shows its
draft, the labels and notes of any labeled members, and the code of up to two
members. Ratings are saved after every answer, so you can quit with q and pick
up where you left off.

    python scripts/rate_hints.py
"""

import argparse
import json
import os
import sys
from pathlib import Path

import pandas as pd

from diagnoscope.dataset import load_programs, load_question

ROOT = Path(__file__).resolve().parents[1]
FIELDS = ["question", "group", "size", "rating", "note"]
RATINGS = {"c": "correct", "p": "partly", "w": "wrong"}

parser = argparse.ArgumentParser(
    description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
)
parser.add_argument("--out", type=Path, default=ROOT / "eval" / "hint_ratings.csv")
args = parser.parse_args()

if sys.platform == "win32":
    os.system("")  # makes the Windows console honour ANSI color codes
color = sys.stdout.isatty()


def paint(text, code):
    return f"\033[{code}m{text}\033[0m" if color else text


def drafted(question):
    patterns = json.loads((ROOT / f"results/q{question}/full/patterns.json").read_text())
    return [p for p in patterns if p.get("likely_cause")]


queue = [(3, p) for p in drafted(3)] + [(5, p) for p in drafted(5)]
queue += [(4, p) for p in sorted(drafted(4), key=lambda p: -p["size"])[:7]]

labels = pd.read_csv(ROOT / "eval/labels.csv", keep_default_na=False).set_index("program_id")
causes = pd.read_csv(ROOT / "eval/causes.csv").set_index("program_id").cause

if args.out.exists():
    ratings = pd.read_csv(args.out, keep_default_na=False)
else:
    ratings = pd.DataFrame(columns=FIELDS)
done = set(zip(ratings.question, ratings.group, strict=True))

HOW_TO = """
Rate whether you would send this draft, as written, to every student in the
group. Judge the likely cause and the hint together.

  c  correct   the cause is right for the group, and the hint helps without
               handing over the fix
  p  partly    right for only some members, too vague to act on, or it gives
               the fix away
  w  wrong     it misdiagnoses the group
"""
print(f"{len(done)} rated, {len(queue) - len(done)} to go -> {args.out}")
print(HOW_TO)

sources = {}
for n, (q, pattern) in enumerate(queue, 1):
    if (q, pattern["group"]) in done:
        continue
    if q not in sources:
        sources[q] = load_programs([q]).set_index("program_id").source
    members = pattern["members"]
    labeled = [m for m in members if m in labels.index]

    print(paint(f"\n=== [{n}/{len(queue)}] Question {q}: {load_question(q).title}", "1"))
    print(f"Group {pattern['group']}, {pattern['size']} attempts")
    print(paint("\nDrafted cause", "1") + f" ({pattern['confidence']} confidence)")
    print(f"  {pattern['likely_cause']}")
    print(paint("Hint", "1"))
    print(f"  {pattern['hint']}")
    print(paint("Try this", "1") + f"  {pattern['try_this']}")

    if labeled:
        print(paint("\nYour labels for members of this group", "1"))
        for m in labeled:
            cause = causes.get(m, labels.label[m])
            print(f"  {m}  {cause:<18} {labels.note[m]}")
    else:
        print(paint("\nNo member of this group was labeled. Judge from the code.", "2"))

    for m in (labeled + [s for s in pattern["sample"] if s not in labeled])[:2]:
        print(paint(f"\n--- {m}", "1;36"))
        for i, line in enumerate(sources[q][m].rstrip().splitlines(), 1):
            print(f"{i:3} {line}")

    while True:
        answer = input("\nrating (c, p, w; s = skip, q = quit)> ").strip().lower()
        if answer == "q":
            sys.exit(0)
        if answer in RATINGS or answer == "s":
            break
        print("  type c, p or w, or s or q")
    if answer == "s":
        continue

    note = input("note, optional (Enter to skip)> ").strip()
    row = pd.DataFrame(
        [[q, pattern["group"], pattern["size"], RATINGS[answer], note]], columns=FIELDS
    )
    ratings = pd.concat([ratings, row], ignore_index=True)
    ratings.sort_values(["question", "group"]).to_csv(args.out, index=False)

print(f"\n{len(ratings)} of {len(queue)} rated in {args.out}")
