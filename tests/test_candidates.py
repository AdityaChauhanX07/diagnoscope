import pytest
from conftest import needs_data

from diagnoscope.candidates import mutation_candidates, random_candidates
from diagnoscope.dataset import load_question
from diagnoscope.parse import format_call, parse_call
from diagnoscope.validators import in_spec

pytestmark = needs_data
QUESTIONS = [1, 3, 4, 5]


@pytest.mark.parametrize("number", QUESTIONS)
def test_random_inputs_are_valid_and_distinct(number):
    q = load_question(number)
    cands = random_candidates(q, 200, seed=7)
    assert len({c.call for c in cands}) == len(cands) > 50
    for c in cands:
        _, args = parse_call(c.call, q.functions)
        assert in_spec(number, args), c.call


@pytest.mark.parametrize("number", QUESTIONS)
def test_random_inputs_are_reproducible(number):
    q = load_question(number)
    assert random_candidates(q, 20, seed=3) == random_candidates(q, 20, seed=3)
    assert random_candidates(q, 20, seed=3) != random_candidates(q, 20, seed=4)


@pytest.mark.parametrize("number", QUESTIONS)
def test_mutations_are_valid_and_new(number):
    q = load_question(number)
    originals = {format_call(*parse_call(t.call, q.functions)) for t in q.tests}
    cands = mutation_candidates(q)
    assert cands
    for c in cands:
        assert c.call not in originals
        _, args = parse_call(c.call, q.functions)
        assert in_spec(number, args), c.call
