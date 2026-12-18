"""Run the diagnostic engine and save its results under results/q<N>/<name>/.

    python scripts/run_engine.py 3 5
    python scripts/run_engine.py 3 --sources random --random-per-group 20 --name random-only

Student code runs in the sandbox container unless --local is given. Gemini
needs GEMINI_API_KEY, except for replies already in cache/llm/.
"""

import argparse
import json
import os
from dataclasses import asdict
from pathlib import Path

from diagnoscope import engine, llm
from diagnoscope.dataset import load_programs, load_question

RESULTS = Path(__file__).resolve().parents[1] / "results"

parser = argparse.ArgumentParser(
    description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
)
parser.add_argument("questions", type=int, nargs="+", choices=[1, 3, 4, 5])
parser.add_argument("--sources", default=",".join(engine.SOURCES))
parser.add_argument("--name", default="full", help="subfolder for this configuration")
parser.add_argument(
    "--random-per-group",
    type=int,
    default=engine.Settings.random_per_group,
    help="random inputs per newly seen group; raise it to match the LLM's share when it is off",
)
parser.add_argument("--local", action="store_true", help="run student code outside the container")
args = parser.parse_args()

if not args.local:
    os.environ["DIAGNOSCOPE_SANDBOX"] = "docker"
settings = engine.Settings(
    sources=tuple(args.sources.split(",")), random_per_group=args.random_per_group
)

for number in args.questions:
    question = load_question(number)
    programs = load_programs([number])
    buggy = programs[programs.kind == "wrong"]
    correct = programs[programs.kind == "correct"]
    result = engine.run(question, buggy, correct, settings)

    out = RESULTS / f"q{number}" / args.name
    out.mkdir(parents=True, exist_ok=True)
    result.tests.to_csv(out / "tests.csv", index=False)
    result.candidates.to_parquet(out / "candidates.parquet", index=False)
    result.groups.to_parquet(out / "groups.parquet", index=False)
    result.hypotheses.to_json(out / "hypotheses.json", orient="records", indent=1)
    meta = {
        "question": number,
        "model": llm.MODEL,
        "settings": asdict(settings),
        "stop_reason": result.stop_reason,
        "log": result.log,
    }
    (out / "run.json").write_text(json.dumps(meta, indent=1) + "\n")

    print(f"q{number}: {len(result.tests)} tests added, stopped: {result.stop_reason}")
    for line in result.log:
        print("  " + line)
