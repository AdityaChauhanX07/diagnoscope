"""Run Diagnoscope on your own class and write a results file for the app.

    python scripts/run_class.py my-class
    python scripts/run_class.py my-class --no-llm --min-group 4

The folder holds one assignment:

    my-class/
      task.md          the title on the first line, then the task as students saw it
      reference.py     a working solution
      tests.txt        one call per line, e.g. top_k([3, 1, 2], 2); # starts a comment
      submissions/     one .py file per student, named by whatever id you use
      rules.py         optional: valid(*args) returns whether an input is fair to
                       test with, and the module docstring says the same in words

Results go to my-class/diagnoscope.json. Open the app, choose "Open results"
under Your class, and pick that file; it stays in your browser.

Student code runs in the sandbox container (see scripts/sandbox.sh) unless
--local is given. Gemini needs GEMINI_API_KEY and sees the task, the reference,
the tests and a few submissions from each large group. With --no-llm nothing
is sent anywhere: submissions are still grouped by behavior, using random and
mutated inputs, but no group gets a drafted cause or message.
"""

import argparse
import json
import os
import sys
from pathlib import Path

from diagnoscope import engine, export, patterns
from diagnoscope.course import ClassError, load_class

parser = argparse.ArgumentParser(
    description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
)
parser.add_argument("folder", type=Path)
parser.add_argument("--out", type=Path, help="results file (default: <folder>/diagnoscope.json)")
parser.add_argument("--no-llm", action="store_true", help="group without asking Gemini")
parser.add_argument("--limit", type=int, default=12, help="most groups to draft a message for")
parser.add_argument(
    "--min-group",
    type=int,
    default=engine.Settings.min_group,
    help="smallest group the engine looks for a splitting test for; lower it for small classes",
)
parser.add_argument("--local", action="store_true", help="run student code outside the container")
args = parser.parse_args()

if not args.no_llm and not os.environ.get("GEMINI_API_KEY"):
    sys.exit("Set GEMINI_API_KEY, or pass --no-llm to group submissions without drafts.")
if not args.local:
    os.environ["DIAGNOSCOPE_SANDBOX"] = "docker"

try:
    question, programs = load_class(args.folder)
except ClassError as exc:
    sys.exit(f"{args.folder}: {exc}")

wrong = programs[programs.kind == "wrong"]
correct = programs[programs.kind == "correct"]
print(f"{question.title}: {len(programs)} submissions, {len(wrong)} fail a test")
if wrong.empty:
    sys.exit("Every submission passes the tests, so there is nothing to diagnose.")

sources = ("random", "mutation") if args.no_llm else engine.SOURCES
settings = engine.Settings(sources=sources, min_group=args.min_group)
result = engine.run(question, wrong, correct, settings)
for line in result.log:
    print("  " + line)

run = args.folder / ".diagnoscope"
engine.save(result, run, question, settings)
table = patterns.summarize_run(question, programs, run, None, 0 if args.no_llm else args.limit)
table.to_json(run / "patterns.json", orient="records", indent=1)
if "error" in table:
    for row in table[table.error.notna()].itertuples():
        print(f"  no draft for group {row.group}: {row.error[:200]}")

data = export.question_data(question, programs, run, None) | {
    "id": question.cache_key,
    "banned": None,
    "evaluation": None,
    "hintRatings": None,
    "cost": None,
}
out = args.out or args.folder / "diagnoscope.json"
out.write_text(json.dumps(data, indent=1) + "\n", encoding="utf-8")
counts = data["counts"]
print(
    f"{counts['finalGroups']} groups ({counts['mistakes']} with a drafted message), "
    f"{len(data['added'])} tests added, {counts['flagged']} passing submissions flagged"
)
print(f"Wrote {out}. Open it in the app with Open results.")
