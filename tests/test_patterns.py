import pandas as pd
import pytest
from pydantic import ValidationError

from diagnoscope import dataset, patterns

QUESTION = dataset.Question(
    number=3,
    title="Duplicate elimination",
    description="Return lst without repeated elements, keeping first occurrences in order.",
    functions=("remove_extras",),
    reference="def remove_extras(lst):\n    return lst\n",
    prelude="",
    tests=(),
)
CALLS = ["remove_extras([1, 1])", "remove_extras([])"]
EXPECTED = {CALLS[0]: "V:[1]", CALLS[1]: "V:[]"}

# Group sizes 5, 4, 3, 2 and a 3-program group that never loads.
SIZES = {"a": 5, "b": 4, "c": 3, "d": 2, "broken": 3}
KEYS_BY_GROUP = {
    "a": ("V:[1, 1]", "V:[]"),
    "b": ("E:TypeError", "V:[]"),
    "c": ("V:None", "V:None"),
    "d": ("V:[]", "V:[]"),
    "broken": ("LOADERR", "LOADERR"),
}
IDS = [f"{g}{i}" for g, n in SIZES.items() for i in range(n)]
GROUPS = pd.Series([pid.rstrip("0123456789") for pid in IDS], index=IDS)
KEYS = GROUPS.map(KEYS_BY_GROUP)
# Each program a different shape, so samples are not collapsed as duplicates.
SOURCES = pd.Series(
    ["def remove_extras(lst):\n" + "    x = 0\n" * i + "    return lst\n" for i in range(len(IDS))],
    index=IDS,
)
REPAIRS = pd.DataFrame(
    {
        "buggy": SOURCES,
        "repair": SOURCES.str.replace("return lst", "return list(dict.fromkeys(lst))"),
    }
)
REPLY = patterns.PatternReply(
    likely_cause="Returns the input unchanged.",
    evidence_test=CALLS[0],
    confidence="high",
    hint="Try remove_extras([1, 1]). The task expects [1].",
    try_this=CALLS[0],
    question="Where does your function drop repeats?",
)


@pytest.fixture
def asked(monkeypatch):
    prompts = []

    def fake_ask(prompt, schema, model):
        prompts.append(prompt)
        return REPLY

    monkeypatch.setattr(patterns, "ask", fake_ask)
    return prompts


def run(limit):
    return patterns.summarize(
        QUESTION, GROUPS, KEYS, CALLS, EXPECTED, SOURCES, REPAIRS, limit=limit
    ).set_index("group")


def test_only_the_largest_groups_are_sent(asked):
    table = run(limit=2)
    assert len(asked) == 2
    assert table.loc["a", "likely_cause"] == REPLY.likely_cause
    assert table.loc["b", "likely_cause"] == REPLY.likely_cause
    assert pd.isna(table.loc["c", "likely_cause"])


def test_rare_and_unloadable_groups_cost_no_call(asked):
    table = run(limit=10)
    assert len(asked) == 3
    assert table.loc["d", "rare"] and pd.isna(table.loc["d", "likely_cause"])
    assert table.loc["broken", "likely_cause"] == patterns.NOT_LOADING


def test_prompt_shows_three_samples_with_their_repairs(asked):
    run(limit=1)
    prompt = asked[0]
    assert "P3:" in prompt and "P4:" not in prompt
    assert "+    return list(dict.fromkeys(lst))" in prompt
    assert f"- {CALLS[0]}: expected returns [1], but returns [1, 1]" in prompt


def test_calls_outside_the_tests_are_marked(monkeypatch):
    wrong = REPLY.model_copy(update={"evidence_test": "remove_extras([9])"})
    monkeypatch.setattr(patterns, "ask", lambda *a: wrong)
    row = run(limit=1).loc["a"]
    assert not row.evidence_checked
    assert row.try_checked


def test_hints_with_code_are_refused():
    with pytest.raises(ValidationError):
        patterns.PatternReply(**REPLY.model_dump() | {"hint": "Write def remove_extras(lst): ..."})


def test_missing_repair():
    assert patterns.repair_lines("x = 1", float("nan")) == "(the repair tool found no fix)"


def named(monkeypatch, titles, causes):
    prompts = []

    def fake_ask(prompt, schema, model):
        prompts.append(prompt)
        return patterns.Names(titles=titles)

    monkeypatch.setattr(patterns, "ask", fake_ask)
    table = pd.DataFrame({"group": range(len(causes)), "likely_cause": causes})
    return patterns.name(table, QUESTION.description), prompts


def test_causes_are_named_in_one_call(monkeypatch):
    causes = ["Returns the input unchanged.", patterns.NOT_LOADING, None, "Sorts the list."]
    table, prompts = named(monkeypatch, ["Input returned unchanged.", "List gets sorted"], causes)
    assert len(prompts) == 1
    assert "1. Returns the input unchanged.\n2. Sorts the list." in prompts[0]
    assert list(table.title.fillna("-")) == [
        "Input returned unchanged",
        patterns.LOAD_TITLE,
        "-",
        "List gets sorted",
    ]


def test_a_short_list_of_names_is_dropped(monkeypatch):
    table, _ = named(monkeypatch, ["Only one"], ["Returns the input.", "Sorts the list."])
    assert table.title.isna().all()


def test_nothing_to_name_costs_no_call(monkeypatch):
    table, prompts = named(monkeypatch, [], [patterns.NOT_LOADING, None])
    assert not prompts
    assert list(table.title.fillna("-")) == [patterns.LOAD_TITLE, "-"]
