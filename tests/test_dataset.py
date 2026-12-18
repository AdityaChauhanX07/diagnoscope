from conftest import needs_data

from diagnoscope.dataset import load_programs, load_question, load_repairs

pytestmark = needs_data


def test_counts_match_the_paper():
    kinds = load_programs().groupby("kind").size()
    assert kinds["wrong"] == 1783
    assert kinds["correct"] == 2442
    assert kinds["reference"] == 5


def test_duplicate_tests_collapse():
    q = load_question(3)
    assert len(q.tests) == 6
    assert len(q.distinct_tests) == 4


def test_every_wrong_program_has_a_repair_row():
    progs = load_programs([5])
    wrong = set(progs.loc[progs.kind == "wrong", "program_id"])
    assert wrong == set(load_repairs(5).index)
