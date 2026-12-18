import pandas as pd

from diagnoscope.signatures import (
    ast_features,
    behavior_groups,
    farthest_point_sample,
    feature_matrix,
)


def make_runs(table):
    return pd.DataFrame(
        [(pid, call, b) for pid, row in table.items() for call, b in row.items()],
        columns=["program_id", "call", "behavior"],
    )


def test_groups_are_numbered_by_size():
    runs = make_runs(
        {
            "a": {"f(1)": "V:1", "f(2)": "V:2"},
            "b": {"f(1)": "V:1", "f(2)": "E:TypeError"},
            "c": {"f(1)": "V:1", "f(2)": "E:TypeError"},
        }
    )
    groups = behavior_groups(runs, ["f(1)", "f(2)"]).set_index("program_id")
    assert groups.loc["b", "group"] == groups.loc["c", "group"] == 0
    assert groups.loc["a", "group"] == 1
    assert groups.loc["b", "signature"] == ("V:1", "E:TypeError")
    assert groups.loc["a", "size"] == 1


def test_signature_follows_the_given_call_order():
    runs = make_runs({"a": {"f(1)": "V:1", "f(2)": "V:2"}})
    groups = behavior_groups(runs, ["f(2)", "f(1)"])
    assert groups.signature[0] == ("V:2", "V:1")


def test_ast_features_name_the_calls():
    feats = ast_features("def f(x):\n    return list(set(x))\n")
    assert feats["call:set"] == 1 and feats["call:list"] == 1
    assert ast_features("def f(x)\n") == {"parse_error": 1}


def test_farthest_point_sample_prefers_variety():
    sources = pd.Series(
        {
            "set1": "def f(x):\n    return list(set(x))\n",
            "set2": "def f(x):\n    return list(set(x))\n",
            "set3": "def f(x):\n    return list(set(x))\n",
            "loop": "def f(x):\n    out = []\n    for i in x:\n        out.append(i)\n",
        }
    )
    picked = farthest_point_sample(feature_matrix(sources), k=2, seed=0)
    assert "loop" in picked and len(picked) == 2


def test_farthest_point_sample_skips_exact_copies():
    sources = pd.Series({"a": "x = 1\n", "b": "x = 1\n", "c": "x = 1\n"})
    assert len(farthest_point_sample(feature_matrix(sources), k=2)) == 1
