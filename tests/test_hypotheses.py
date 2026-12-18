import ast

from conftest import needs_data

from diagnoscope.dataset import Question, load_programs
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


def test_prompt_shows_tests_and_neutral_names():
    q = Question(
        3, "Dup", "Remove repeats.", ("remove_extras",), "def remove_extras(lst): ...", "", ()
    )
    results = [
        ("remove_extras([1, 1])", "V:[1]", "V:[1]"),
        ("remove_extras([])", "V:[]", "E:IndexError"),
    ]
    prompt = build_prompt(q, results, size=40, sources=["def remove_extras(lst):\n  pass"])
    assert "a sample of 40" in prompt
    assert "- remove_extras([1, 1]): returns [1] (correct)" in prompt
    assert "- remove_extras([]): expected returns [], but raises IndexError" in prompt
    assert "P1:" in prompt and "wrong_" not in prompt
