"""A teacher's own assignment, read from a folder instead of the dataset.

    my-class/
      task.md          the title on the first line, then the task as students saw it
      reference.py     a working solution
      tests.txt        one call per line, e.g. top_k([3, 1, 2], 2); # starts a comment
      submissions/     one .py file per student, named by whatever id you use
      rules.py         optional: valid(*args) returns whether an input is fair to
                       test with, and the module docstring says the same in words

A submission counts as correct when it gives the reference's answer on every
test, so the tests decide what the engine treats as passing.
"""

import ast
import hashlib
import importlib.util
from pathlib import Path

import pandas as pd

from diagnoscope.dataset import Question, Test
from diagnoscope.parse import CallError, format_call, parse_call
from diagnoscope.runner import run_program, run_question
from diagnoscope.signatures import signatures

REQUIRED = ("task.md", "reference.py", "tests.txt", "submissions")


class ClassError(ValueError):
    pass


def _read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def _defined(reference: str) -> set[str]:
    try:
        tree = ast.parse(reference)
    except SyntaxError as exc:
        raise ClassError(f"reference.py does not parse: {exc}") from None
    return {node.name for node in tree.body if isinstance(node, ast.FunctionDef)}


def read_tests(text: str, defined: set[str]) -> tuple[str, list[str]]:
    """The one function the tests call, and each call in canonical form."""
    names, calls = set(), []
    for n, line in enumerate(text.splitlines(), 1):
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        try:
            name, args = parse_call(line, defined)
        except CallError as exc:
            raise ClassError(f"tests.txt line {n}: {exc}") from None
        names.add(name)
        calls.append(format_call(name, args))
    if not calls:
        raise ClassError("tests.txt has no calls")
    if len(names) > 1:
        raise ClassError(f"tests.txt calls {', '.join(sorted(names))}; it should call one function")
    return names.pop(), calls


def _rules(path: Path):
    if not path.exists():
        return None, ""
    spec = importlib.util.spec_from_file_location("class_rules", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    valid = getattr(module, "valid", None)
    if valid is not None and not callable(valid):
        raise ClassError("rules.py: valid should be a function")
    return valid, (module.__doc__ or "").strip()


def _key(reference: str, calls: list[str], submissions: dict[str, str]) -> str:
    # Runs are cached by program id and call, so any edit to the class has to
    # land in a fresh cache rather than reuse answers from old code.
    digest = hashlib.sha1(reference.encode())
    for text in [*calls, *(f"{pid}\0{src}" for pid, src in submissions.items())]:
        digest.update(b"\0" + text.encode())
    return f"class-{digest.hexdigest()[:10]}"


def load_class(folder: Path) -> tuple[Question, pd.DataFrame]:
    """The assignment in folder, and its submissions with kind correct or
    wrong (columns question, program_id, kind, source, as load_programs)."""
    folder = Path(folder)
    missing = [name for name in REQUIRED if not (folder / name).exists()]
    if missing:
        raise ClassError(f"{folder} has no {', '.join(missing)}")

    title, _, description = _read(folder / "task.md").strip().partition("\n")
    title = title.lstrip("#").strip()
    reference = _read(folder / "reference.py")
    function, calls = read_tests(_read(folder / "tests.txt"), _defined(reference))
    valid, rules = _rules(folder / "rules.py")
    submissions = {path.stem: _read(path) for path in sorted((folder / "submissions").glob("*.py"))}
    if not submissions:
        raise ClassError("submissions/ has no .py files")

    expected = run_program("", reference, calls)
    for call, behavior in zip(calls, expected, strict=True):
        if not behavior.startswith("V:"):
            raise ClassError(f"the reference gives {behavior} on {call}")

    question = Question(
        number=0,
        title=title,
        description=description.strip() or title,
        functions=(function,),
        reference=reference,
        prelude="",
        tests=tuple(Test(c, b.removeprefix("V:")) for c, b in zip(calls, expected, strict=True)),
        spec=valid,
        rules=rules,
        key=_key(reference, calls, submissions),
    )
    programs = pd.DataFrame(
        {
            "question": 0,
            "program_id": list(submissions),
            "kind": "wrong",
            "source": list(submissions.values()),
        }
    )
    distinct = [t.call for t in question.distinct_tests]
    answers = dict(zip(calls, expected, strict=True))
    keys = signatures(run_question(question, programs, distinct), distinct)
    target = tuple(answers[c] for c in distinct)
    passing = [pid for pid, key in keys.items() if key == target]
    programs.loc[programs.program_id.isin(passing), "kind"] = "correct"
    return question, programs
