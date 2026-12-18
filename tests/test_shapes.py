from diagnoscope import dataset
from diagnoscope.candidates import mutation_candidates, random_candidates
from diagnoscope.dataset import SHAPE_RULE, Question
from diagnoscope.parse import parse_call


def question(*calls, spec=None):
    return Question(
        number=0,
        title="",
        description="",
        functions=("f",),
        reference="def f(*args):\n    return args\n",
        prelude="",
        tests=tuple(dataset.Test(c, "") for c in calls),
        spec=spec,
    )


def test_random_inputs_keep_the_tests_shapes():
    q = question("f([('M', 30), ('F', 4)], 2)", "f([], 0)")
    cands = random_candidates(q, 100, seed=1)
    assert len({c.call for c in cands}) == len(cands) > 50
    for c in cands:
        people, k = parse_call(c.call, ["f"])[1]
        assert type(k) is int
        for person in people:
            assert type(person) is tuple and len(person) == 2
            assert type(person[0]) is str and type(person[1]) is int


def test_strings_reuse_the_tests_categories():
    q = question("f('M')", "f('F')")
    calls = {c.call for c in random_candidates(q, 30, seed=2)}
    assert {"f('M')", "f('F')"} <= calls


def test_an_empty_list_borrows_elements_from_other_tests():
    q = question("f([])", "f([1, 2])")
    lists = [parse_call(c.call, ["f"])[1][0] for c in random_candidates(q, 40, seed=3)]
    assert any(lists)
    assert all(type(x) is int for lst in lists for x in lst)


def test_mutations_change_one_argument_at_a_time():
    q = question("f([3, 1, 2], 2)")
    cands = mutation_candidates(q)
    assert "f([2, 1, 3], 2)" in {c.call for c in cands}
    assert "f([3, 1, 2], 0)" in {c.call for c in cands}
    for c in cands:
        lst, k = parse_call(c.call, ["f"])[1]
        assert lst == [3, 1, 2] or k == 2, c.call


def test_mutations_respect_a_spec():
    q = question("f([3, 1, 2], 2)", spec=lambda lst, k: 0 <= k <= len(lst))
    for c in mutation_candidates(q):
        lst, k = parse_call(c.call, ["f"])[1]
        assert 0 <= k <= len(lst), c.call


def test_without_a_spec_every_input_is_accepted():
    q = question("f(1)")
    assert q.accepts([[1, 2], "x"])
    assert q.input_rule == SHAPE_RULE
    assert q.cache_key == "q0"


def test_a_spec_with_the_wrong_arity_rejects():
    q = question("f(1)", spec=lambda x: x > 0)
    assert q.accepts([1])
    assert not q.accepts([1, 2])
