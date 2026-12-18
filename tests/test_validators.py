import pytest
from conftest import needs_data

from diagnoscope.dataset import load_question
from diagnoscope.parse import parse_call
from diagnoscope.validators import VALIDATORS, in_spec


@needs_data
@pytest.mark.parametrize("question", sorted(VALIDATORS))
def test_original_inputs_are_in_spec(question):
    q = load_question(question)
    for test in q.tests:
        _, args = parse_call(test.call, q.functions)
        assert in_spec(question, args), test.call


@pytest.mark.parametrize(
    "question, args",
    [
        (1, [3, [1, 2, 2, 5]]),  # not strictly ascending
        (1, [3, [5, 1]]),
        (1, [3.0, [1, 5]]),
        (1, [3, "15"]),
        (1, [5000, [1, 5]]),
        (3, [(1, 2, 2)]),  # tuple, not list
        (3, [[1, True]]),  # bools are ints in Python, but not in the spec
        (3, [[1.5, 2]]),
        (3, [list(range(31))]),
        (3, [[1], [2]]),  # wrong arity
        (4, [[("M", 30), ("F", 30)]]),  # ages must be unique
        (4, [[("X", 30)]]),
        (4, [[("M", -1)]]),
        (4, [[["M", 30]]]),
        (5, [[3, 1, 2], 4]),  # k > len(lst)
        (5, [[3, 1, 2], -1]),
        (5, [[3, 1, 2]]),
    ],
)
def test_rejects_out_of_spec(question, args):
    assert not in_spec(question, args)


@pytest.mark.parametrize(
    "question, args",
    [
        (1, [0, ()]),
        (1, [-7, (-5, 1, 3)]),
        (3, [[10, 3]]),
        (4, [[]]),
        (4, [[("F", 0), ("M", 120)]]),
        (5, [[], 0]),
        (5, [[-2, -2, -1], 3]),
    ],
)
def test_accepts_edge_cases(question, args):
    assert in_spec(question, args)
