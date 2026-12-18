from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

import pandas as pd

from diagnoscope.validators import RULES, VALIDATORS

DATA_DIR = Path(__file__).resolve().parents[1] / "data"

# Function(s) each assignment asks for. Question 2 has three functions sharing
# global data and is out of scope for the engine, but it still loads.
FUNCTIONS = {
    1: ("search",),
    2: ("unique_day", "unique_month", "contains_unique_day"),
    3: ("remove_extras",),
    4: ("sort_age",),
    5: ("top_k",),
}

PROGRAM_KINDS = ("reference", "correct", "wrong")

# The input rule for an assignment nobody wrote one for: the LLM is asked for
# inputs like the tests, and validation runs them on the reference and on the
# attempts that pass.
SHAPE_RULE = "every argument has the same type and shape as in the instructor's tests"

# description.txt for question 1 holds only the title. This wording follows
# the reference solution and the tests.
MISSING_DESCRIPTIONS = {
    1: "Write a function search(x, seq) that takes a value x and a sorted sequence seq "
    "(a list or a tuple) and returns the position at which x should be inserted so that "
    "the sequence stays sorted. If x is equal to an element, return that element's position.",
}


@dataclass(frozen=True)
class Test:
    call: str  # one call with literal arguments, e.g. "remove_extras([1, 1, 2])"
    expected: str  # Python literal as written in output_NNN.txt


@dataclass(frozen=True)
class Question:
    number: int
    title: str
    description: str
    functions: tuple[str, ...]
    reference: str
    prelude: str  # code/global.py, prepended to every program before it runs
    tests: tuple[Test, ...]
    # Which generated inputs are allowed, as a predicate over the arguments and
    # in words for the LLM. Unset, the hand-written rules for the dataset's
    # assignments apply, and any input for other assignments.
    spec: Callable[..., bool] | None = None
    rules: str = ""
    key: str = ""  # names the cached runs; unset, q<number>

    @property
    def cache_key(self) -> str:
        return self.key or f"q{self.number}"

    @property
    def input_rule(self) -> str:
        return self.rules or RULES.get(self.number, SHAPE_RULE)

    def accepts(self, args) -> bool:
        spec = self.spec or VALIDATORS.get(self.number)
        if spec is None:
            return True
        try:
            return bool(spec(*args))
        except TypeError:  # wrong number of arguments
            return False

    @property
    def distinct_tests(self) -> tuple[Test, ...]:
        # Question 3 repeats one input three times; signatures should count it once.
        return tuple(dict.fromkeys(self.tests))


def _read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def load_question(number: int, root: Path = DATA_DIR) -> Question:
    qdir = root / f"question_{number}"
    text = _read(qdir / "description.txt").strip()
    first, _, body = text.partition("\n")
    title = first.removeprefix("Task:").strip()

    tests = []
    for inp in sorted((qdir / "ans").glob("input_*.txt")):
        out = inp.with_name(inp.name.replace("input_", "output_"))
        tests.append(Test(_read(inp).strip(), _read(out).strip()))

    prelude_path = qdir / "code" / "global.py"
    return Question(
        number=number,
        title=title,
        description=body.strip() or MISSING_DESCRIPTIONS.get(number, title),
        functions=FUNCTIONS[number],
        reference=_read(qdir / "code" / "reference" / "reference.py"),
        prelude=_read(prelude_path) if prelude_path.exists() else "",
        tests=tuple(tests),
    )


def load_programs(questions=tuple(FUNCTIONS), root: Path = DATA_DIR) -> pd.DataFrame:
    """One row per program: question, program_id, kind, source.

    code/fail/ is skipped on purpose: it holds copies of wrong/ programs that
    Refactory could not repair, so reading it would double-count them.
    """
    rows = []
    for q in questions:
        code = root / f"question_{q}" / "code"
        for kind in PROGRAM_KINDS:
            for path in sorted((code / kind).glob("*.py")):
                pid = f"reference_{q}" if kind == "reference" else path.stem
                rows.append((q, pid, kind, _read(path)))
    return pd.DataFrame(rows, columns=["question", "program_id", "kind", "source"])


def load_repairs(number: int, root: Path = DATA_DIR) -> pd.DataFrame:
    """Refactory's repair attempt per buggy program, indexed by program_id.

    buggy and repair are Refactory's token-normalised versions of the code, so
    diffing the two shows only what the repair changed.
    """
    csv = pd.read_csv(root / f"question_{number}" / "refactory_online.csv")
    out = pd.DataFrame(
        {
            "program_id": csv["File Name"].str.removesuffix(".py"),
            "status": csv["Status"],
            "buggy": csv["Buggy Code"],
            "repair": csv["Repair"],
        }
    )
    return out.set_index("program_id")
