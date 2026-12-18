import sys
from dataclasses import replace

import pandas as pd
import pytest
from conftest import needs_data

from diagnoscope import runner
from diagnoscope.candidates import Candidate
from diagnoscope.dataset import load_programs, load_question
from diagnoscope.validate import validate

pytestmark = [
    needs_data,
    pytest.mark.skipif(sys.platform == "win32", reason="harness needs Unix"),
]


@pytest.fixture(autouse=True)
def private_cache(monkeypatch, tmp_path):
    monkeypatch.setattr(runner, "CACHE_DIR", tmp_path)


def correct_programs(number, n=60):
    progs = load_programs([number])
    return progs[progs.kind == "correct"].head(n)


def statuses(table):
    return dict(zip(table.raw, table.status, strict=True))


def test_each_rejection_reason():
    q = load_question(3)
    cands = [
        Candidate("remove_extras([10, 3])", "llm"),
        Candidate("remove_extras([10,3])", "random"),  # same call, other spacing
        Candidate("remove_extras(['a', 'b'])", "llm"),
        Candidate("remove_extras(list(range(3)))", "llm"),
        Candidate("remove_extras([1, 1, 1, 2, 3])", "mutation"),  # an original test
    ]
    table = validate(q, cands, correct_programs(3), [t.call for t in q.tests])
    assert statuses(table) == {
        "remove_extras([10, 3])": "ok",
        "remove_extras([10,3])": "duplicate",
        "remove_extras(['a', 'b'])": "spec",
        "remove_extras(list(range(3)))": "parse",
        "remove_extras([1, 1, 1, 2, 3])": "duplicate",
    }
    ok = table[table.status == "ok"].iloc[0]
    assert ok.expected == "V:[10, 3]" and ok.disagree == []


def test_reference_failure_is_rejected():
    q = replace(load_question(3), reference="def remove_extras(lst):\n    return lst[0]\n")
    table = validate(q, [Candidate("remove_extras([])", "random")], correct_programs(3))
    assert table.status[0] == "reference"
    assert table.detail[0] == "E:IndexError"


def test_hidden_bug_in_a_correct_attempt_is_flagged():
    # correct_1_101 returns False for an empty sequence, where the reference returns 0.
    q = load_question(1)
    progs = load_programs([1])
    correct = progs[(progs.kind == "correct") & (progs.index < 60)]
    correct = pd.concat([correct, progs[progs.program_id == "correct_1_101"]])
    table = validate(q, [Candidate("search(5, [])", "random")], correct)
    assert table.status[0] == "flagged"
    assert table.disagree[0] == ["correct_1_101"]


def test_widespread_disagreement_is_ambiguous():
    q = replace(
        load_question(3), reference="def remove_extras(lst):\n    return sorted(set(lst))\n"
    )
    table = validate(q, [Candidate("remove_extras([3, 1])", "llm")], correct_programs(3))
    assert table.status[0] == "ambiguous"
