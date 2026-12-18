import pytest

from diagnoscope import runner
from diagnoscope.course import ClassError, load_class

REFERENCE = "def evens(xs):\n    return [x for x in xs if x % 2 == 0]\n"
SUBMISSIONS = {
    "ana": "def evens(xs):\n    return list(filter(lambda x: x % 2 == 0, xs))\n",
    "ben": "def evens(xs):\n    return [x for x in xs if x % 2]\n",
    "cy": "def evens(xs)\n    return xs\n",
}


@pytest.fixture(autouse=True)
def isolated(monkeypatch, tmp_path):
    monkeypatch.setattr(runner, "CACHE_DIR", tmp_path / "cache")


def make_class(root, tests="evens([1, 2, 3, 4])\n# odd only\nevens([1,3])\n", **extra):
    root.mkdir()
    (root / "task.md").write_text("# Evens\n\nReturn the even numbers in xs, in order.\n")
    (root / "reference.py").write_text(REFERENCE)
    (root / "tests.txt").write_text(tests)
    (root / "submissions").mkdir()
    for pid, source in SUBMISSIONS.items():
        (root / "submissions" / f"{pid}.py").write_text(source)
    for name, text in extra.items():
        (root / name.replace("_", ".")).write_text(text)
    return root


def test_submissions_that_match_the_reference_count_as_correct(tmp_path):
    question, programs = load_class(make_class(tmp_path / "c"))
    assert question.title == "Evens"
    assert question.description == "Return the even numbers in xs, in order."
    assert question.functions == ("evens",)
    assert [t.call for t in question.tests] == ["evens([1, 2, 3, 4])", "evens([1, 3])"]
    assert question.tests[0].expected == "[2, 4]"
    assert programs.set_index("program_id").kind.to_dict() == {
        "ana": "correct",
        "ben": "wrong",
        "cy": "wrong",
    }


def test_rules_come_from_rules_py(tmp_path):
    rules = '"""xs is a list of ints"""\n\ndef valid(xs):\n    return isinstance(xs, list)\n'
    question, _ = load_class(make_class(tmp_path / "c", rules_py=rules))
    assert question.input_rule == "xs is a list of ints"
    assert question.accepts([[1]])
    assert not question.accepts([(1,)])


def test_without_rules_any_input_shaped_like_the_tests_is_asked_for(tmp_path):
    question, _ = load_class(make_class(tmp_path / "c"))
    assert "shape" in question.input_rule
    assert question.accepts([(1,)])


def test_editing_a_submission_changes_the_cache_key(tmp_path):
    root = make_class(tmp_path / "c")
    before = load_class(root)[0].cache_key
    (root / "submissions" / "ben.py").write_text(SUBMISSIONS["ana"])
    question, programs = load_class(root)
    assert question.cache_key != before
    assert programs.set_index("program_id").kind["ben"] == "correct"


@pytest.mark.parametrize(
    ("tests", "message"),
    [
        ("", "no calls"),
        ("evens([1])\nodds([1])\n", "line 2"),
        ("evens(xs)\n", "literals"),
        ("evens([1, 'a'])\n", "reference gives E:TypeError"),
    ],
)
def test_bad_tests_are_reported(tmp_path, tests, message):
    with pytest.raises(ClassError, match=message):
        load_class(make_class(tmp_path / "c", tests=tests))


def test_missing_files_are_named(tmp_path):
    root = make_class(tmp_path / "c")
    (root / "tests.txt").unlink()
    with pytest.raises(ClassError, match="tests.txt"):
        load_class(root)
