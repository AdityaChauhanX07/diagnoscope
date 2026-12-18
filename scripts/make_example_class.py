"""Write one of the dataset's assignments out as a class folder, to try
scripts/run_class.py on real submissions.

    python scripts/make_example_class.py 5 examples/top-k
    python scripts/run_class.py examples/top-k

Every attempt goes into submissions/, whichever folder the dataset filed it
in: run_class.py decides what passes from the tests alone, as it would for a
teacher's class.
"""

import argparse
from pathlib import Path

from diagnoscope.dataset import load_programs, load_question
from diagnoscope.validators import RULES

RULES_FILE = '''"""{rule}"""

from diagnoscope.validators import VALIDATORS

valid = VALIDATORS[{number}]
'''

parser = argparse.ArgumentParser(
    description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
)
parser.add_argument("question", type=int, choices=[1, 3, 4, 5])
parser.add_argument("folder", type=Path)
args = parser.parse_args()

question = load_question(args.question)
programs = load_programs([args.question])

folder = args.folder
(folder / "submissions").mkdir(parents=True, exist_ok=True)
(folder / "task.md").write_text(f"# {question.title}\n\n{question.description}\n")
(folder / "reference.py").write_text(question.reference)
(folder / "tests.txt").write_text("".join(t.call + "\n" for t in question.distinct_tests))
(folder / "rules.py").write_text(RULES_FILE.format(rule=RULES[args.question], number=args.question))
students = programs[programs.kind != "reference"]
for row in students.itertuples():
    (folder / "submissions" / f"{row.program_id}.py").write_text(row.source)
print(f"Wrote {len(students)} submissions to {folder}")
