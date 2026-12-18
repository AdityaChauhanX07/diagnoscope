import pandas as pd

from diagnoscope.selection import extend, greedy, rank, score, unresolved_pairs


def keys_of(groups):
    """{"a": "G1", ...} -> program keys as 1-tuples, like signatures."""
    return pd.Series({p: (g,) for p, g in groups.items()})


def test_score_counts_separated_pairs():
    keys = keys_of({p: "G" for p in "abcd"})
    even = pd.Series({"a": "x", "b": "x", "c": "y", "d": "y"})
    # 6 pairs before, 1 + 1 after: 4 separated; two subgroups of 2 are tiny.
    assert score(keys, even, tiny=3, mu=1) == (4 - 4, 4, 4)
    assert score(keys, even, tiny=2, mu=1) == (4, 4, 0)


def test_no_split_scores_zero():
    keys = keys_of({"a": "G", "b": "G", "c": "H"})
    same = pd.Series({"a": "x", "b": "x", "c": "z"})
    assert score(keys, same) == (0, 0, 0)


def test_tiny_penalty_prefers_balanced_splits():
    keys = keys_of({p: "G" for p in "abcdefgh"})
    pool = pd.DataFrame(
        {
            "f([1])": dict(zip("abcdefgh", "xxxxxxxy", strict=True)),  # chips off one
            "f([1, 2])": dict(zip("abcdefgh", "xxxxyyyy", strict=True)),  # halves
        }
    )
    assert rank(keys, pool).call[0] == "f([1, 2])"


def test_ties_go_to_the_shorter_call():
    keys = keys_of({p: "G" for p in "abcdef"})
    split = dict(zip("abcdef", "xxxyyy", strict=True))
    pool = pd.DataFrame({"f([10, 3, 7])": split, "f([3])": split})
    assert rank(keys, pool).call[0] == "f([3])"


def test_greedy_stops_when_nothing_helps():
    keys = keys_of({p: "G" for p in "abcdef"})
    pool = pd.DataFrame(
        {
            "t1": dict(zip("abcdef", "xxxyyy", strict=True)),
            "t2": dict(zip("abcdef", "xxxyyy", strict=True)),  # adds nothing after t1
            "t3": dict(zip("abcdef", "pppppp", strict=True)),
        }
    )
    picks, final = greedy(keys, pool, budget=5)
    assert list(picks.call) == ["t1"]
    assert unresolved_pairs(final) == 6
    assert picks.unresolved[0] == 15


def test_greedy_respects_the_budget_and_updates_keys():
    keys = keys_of({p: "G" for p in "abcdefgh"})
    pool = pd.DataFrame(
        {
            "t1": dict(zip("abcdefgh", "xxxxyyyy", strict=True)),
            "t2": dict(zip("abcdefgh", "xxyyxxyy", strict=True)),
        }
    )
    picks, final = greedy(keys, pool, budget=1, mu=0)
    assert len(picks) == 1
    assert final["a"] == ("G", "x")


def test_extend_appends_behavior_in_key_order():
    keys = keys_of({"a": "G", "b": "G"})
    behavior = pd.Series({"b": "y", "a": "x"})
    assert extend(keys, behavior).to_dict() == {"a": ("G", "x"), "b": ("G", "y")}
