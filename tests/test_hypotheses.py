import ast

from conftest import needs_data

from diagnoscope.dataset import load_programs, load_question
from diagnoscope.hypotheses import build_prompt, strip_comments


def test_strip_comments_keeps_code_and_strings():
    src = "def f(x):\n    # your code here\n    return '#' + x  # trailing\n"
    assert strip_comments(src) == "def f(x):\n    return '#' + x"


def test_strip_comments_survives_broken_code():
    src = "def f(x:\n    # note\n    return [x\n"
    assert "# note" not in strip_comments(src)


@needs_data
def test_stripping_never_changes_the_program():
    for src in load_programs().source:
        try:
            before = ast.dump(ast.parse(src))
        except SyntaxError:
            continue
        assert ast.dump(ast.parse(strip_comments(src))) == before


@needs_data
def test_prompt_shows_tests_and_neutral_names():
    q = load_question(3)
    signature = [(t.call, "V:[1, 2, 3]") for t in q.distinct_tests]
    prompt = build_prompt(q, signature, size=40, sources=["def remove_extras(lst):\n  pass"])
    assert "a sample of 40" in prompt
    assert "remove_extras([1, 1, 1, 2, 3]): expected [1, 2, 3], returns [1, 2, 3]" in prompt
    assert "P1:" in prompt and "wrong_" not in prompt
