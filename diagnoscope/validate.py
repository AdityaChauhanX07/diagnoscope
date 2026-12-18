"""Check candidate inputs by running them, whatever their source.

In order, a candidate is rejected as
    parse      not a plain literal-only call to the assignment's function
    spec       outside the hand-written input specification
    duplicate  the same call as an original test or an earlier candidate
    reference  the reference solution doesn't return a value on it
    ambiguous  more than AMBIGUOUS_SHARE of correct attempts disagree with the
               reference, which usually means the input hits a corner the
               task statement never pinned down
and otherwise accepted as
    ok         every correct attempt agrees with the reference
    flagged    a few correct attempts disagree: possible hidden bugs in
               "correct" code, shown to the instructor

The expected output is always the reference's return value.
"""

import pandas as pd

from diagnoscope.candidates import Candidate
from diagnoscope.dataset import Question
from diagnoscope.parse import CallError, format_call, parse_call
from diagnoscope.runner import run_program, run_question
from diagnoscope.validators import in_spec

AMBIGUOUS_SHARE = 0.05
ACCEPTED = ("ok", "flagged")


def validate(
    question: Question,
    candidates: list[Candidate],
    correct: pd.DataFrame,
    known_calls=(),
) -> pd.DataFrame:
    """One row per candidate: raw, call, source, note, status, detail,
    expected, disagree (ids of correct attempts that differ from the reference).

    correct: the assignment's correct attempts (program_id, source).
    known_calls: calls already in the test set, in any formatting.
    """
    seen = {format_call(*parse_call(c, question.functions)) for c in known_calls}
    rows, pending = [], []
    for cand in candidates:
        row = {"raw": cand.call, "call": None, "source": cand.source, "note": cand.note}
        rows.append(row)
        try:
            name, args = parse_call(cand.call, question.functions)
        except CallError as exc:
            row.update(status="parse", detail=str(exc))
            continue
        row["call"] = format_call(name, args)
        if not in_spec(question.number, args):
            row.update(status="spec")
        elif row["call"] in seen:
            row.update(status="duplicate")
        else:
            seen.add(row["call"])
            pending.append(row)

    calls = [row["call"] for row in pending]
    expected = run_program(question.prelude, question.reference, calls)
    runnable = []
    for row, behavior in zip(pending, expected, strict=True):
        row["expected"] = behavior
        if behavior.startswith("V:"):
            runnable.append(row)
        else:
            row.update(status="reference", detail=behavior)

    if runnable:
        runs = run_question(question, correct, [row["call"] for row in runnable])
        table = runs.pivot(index="program_id", columns="call", values="behavior")
        for row in runnable:
            differs = table[row["call"]] != row["expected"]
            row["disagree"] = sorted(table.index[differs])
            share = differs.mean()
            if share == 0:
                row["status"] = "ok"
            elif share <= AMBIGUOUS_SHARE:
                row["status"] = "flagged"
            else:
                row.update(status="ambiguous", detail=f"{share:.0%} of correct attempts differ")

    columns = ["raw", "call", "source", "note", "status", "detail", "expected", "disagree"]
    return pd.DataFrame(rows).reindex(columns=columns)
