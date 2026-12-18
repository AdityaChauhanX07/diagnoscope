import sys
from ast import literal_eval

import pandas as pd
import pytest

from diagnoscope import dataset, engine, hypotheses, runner
from diagnoscope.candidates import Candidate
from diagnoscope.parse import parse_call

pytestmark = pytest.mark.skipif(sys.platform == "win32", reason="harness needs Unix")

REFERENCE = """def remove_extras(lst):
    out = []
    for x in lst:
        if x not in out:
            out.append(x)
    return out
"""

QUESTION = dataset.Question(
    number=3,
    title="Duplicate elimination",
    description="Return lst without repeated elements, keeping first occurrences in order.",
    functions=("remove_extras",),
    reference=REFERENCE,
    prelude="",
    tests=(
        dataset.Test("remove_extras([1, 1, 1, 2, 3])", "[1, 2, 3]"),
        dataset.Test("remove_extras([1, 5, 1, 1, 3, 2])", "[1, 5, 3, 2]"),
        dataset.Test("remove_extras([])", "[]"),
    ),
)

# Two different mistakes that behave identically on the three tests above.
SET_ORDER = "def remove_extras(lst):\n    return list(set(lst)){}\n"
SORTED = "def remove_extras(lst):\n    return sorted(set(lst)){}\n"


def programs(templates):
    rows = []
    for template in templates:
        for i in range(5):
            rows.append((f"wrong_{len(rows)}", template.format(" " * i)))
    return pd.DataFrame(rows, columns=["program_id", "source"])


BUGGY = programs([SET_ORDER, SORTED])
CORRECT = pd.DataFrame(
    [(f"correct_{i}", REFERENCE + "\n" * i) for i in range(3)], columns=["program_id", "source"]
)
SETTINGS = engine.Settings(min_group=4, random_per_group=5, llm_workers=1)


def fake_propose(question, results, size, sample):
    kinds = {"sorted" in src for src in sample.values()}
    hyps = [
        hypotheses.Hypothesis(
            id=f"H{i}", description=f"cause {i}", program_ids=list(sample), evidence=""
        )
        for i in range(1, len(kinds) + 1)
    ]
    reply = hypotheses.HypothesisReply(hypotheses=hyps, candidates=[])
    cands = [
        Candidate("remove_extras([8, 0])", "llm", "H1,H2"),
        Candidate("remove_extras(['a', 'b'])", "llm", "H1,H2"),
    ]
    return reply, cands


@pytest.fixture(autouse=True)
def isolated(monkeypatch, tmp_path):
    monkeypatch.setattr(runner, "CACHE_DIR", tmp_path)
    monkeypatch.setattr(hypotheses, "propose", fake_propose)


def test_one_round_separates_the_two_mistakes():
    result = engine.run(QUESTION, BUGGY, CORRECT, SETTINGS)
    assert len(result.tests) == 1
    final = result.groups[result.groups["round"] == 1].set_index("program_id")
    set_groups = set(final.loc[BUGGY.program_id[:5], "group"])
    sorted_groups = set(final.loc[BUGGY.program_id[5:], "group"])
    assert len(set_groups) == len(sorted_groups) == 1
    assert set_groups != sorted_groups
    # Both halves are now single-cause groups, so the loop stops itself.
    assert result.stop_reason == "no large group is mixed"


def test_every_candidate_is_logged_with_its_fate():
    cands = engine.run(QUESTION, BUGGY, CORRECT, SETTINGS).candidates
    assert set(cands.source) == {"llm", "random", "mutation"}
    llm = cands[cands.source == "llm"].set_index("raw")
    assert llm.loc["remove_extras(['a', 'b'])", "status"] == "spec"
    assert cands.selected.sum() == 1
    assert {"ok", "redundant"} <= set(cands.status)


def test_expected_output_comes_from_the_reference():
    tests = engine.run(QUESTION, BUGGY, CORRECT, SETTINGS).tests
    _, args = parse_call(tests.call[0], QUESTION.functions)
    out = []
    for x in args[0]:
        if x not in out:
            out.append(x)
    assert literal_eval(tests.expected[0][2:]) == out


def test_runs_without_the_llm(monkeypatch):
    def no_llm(*args):
        raise AssertionError("LLM called")

    monkeypatch.setattr(hypotheses, "propose", no_llm)
    settings = engine.Settings(min_group=4, random_per_group=5, sources=("random", "mutation"))
    result = engine.run(QUESTION, BUGGY, CORRECT, settings)
    assert set(result.candidates.source) <= {"random", "mutation"}
    assert result.hypotheses.empty


def test_attempts_that_pass_every_test_are_left_out():
    extra = pd.DataFrame([("wrong_ok", REFERENCE)], columns=["program_id", "source"])
    result = engine.run(QUESTION, pd.concat([BUGGY, extra]), CORRECT, SETTINGS)
    assert result.passing == ["wrong_ok"]
    assert "wrong_ok" not in set(result.groups.program_id)


def test_a_group_the_new_test_leaves_whole_is_not_asked_again(monkeypatch):
    empty = "def remove_extras(lst):\n    return []{}\n"
    asked = []

    def counting(question, results, size, sample):
        asked.append(len(results))
        return fake_propose(question, results, size, sample)

    monkeypatch.setattr(hypotheses, "propose", counting)
    engine.run(QUESTION, programs([SET_ORDER, SORTED, empty]), CORRECT, SETTINGS)
    # Round one asks about both groups; round two only about the two halves
    # of the split one, not the always-empty group.
    assert sorted(asked) == [3, 3, 4, 4]


def test_each_grouping_is_saved_once():
    groups = engine.run(QUESTION, BUGGY, CORRECT, SETTINGS).groups
    assert not groups.duplicated(["round", "program_id"]).any()
    assert sorted(groups["round"].unique()) == [0, 1]
