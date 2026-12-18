import pandas as pd
import pytest

from diagnoscope.evaluate import mixed_resolved, pair_scores, static_clusters

IDS = ["a", "b", "c", "d", "e", "f"]
LABELS = pd.Series(["x", "x", "x", "y", "y", "other"], index=IDS)


def grouping(*groups):
    return pd.Series({pid: n for n, members in enumerate(groups) for pid in members})


def test_perfect_grouping():
    scores = pair_scores(grouping("abc", "de", "f"), LABELS)
    assert scores["precision"] == scores["recall"] == scores["f1"] == 1
    assert scores["ari"] == pytest.approx(1)


def test_lumping_costs_precision_and_splitting_costs_recall():
    lumped = pair_scores(grouping("abcdef"), LABELS)
    assert lumped["recall"] == 1
    assert lumped["precision"] == pytest.approx(4 / 15)

    split = pair_scores(grouping("a", "b", "c", "d", "e", "f"), LABELS)
    assert split["recall"] == 0 and split["f1"] == 0


def test_two_others_are_not_the_same_mistake():
    labels = pd.Series(["other", "other"], index=["a", "b"])
    scores = pair_scores(grouping("ab"), labels)
    assert scores["precision"] == 0


def test_only_labeled_programs_count():
    groups = grouping("abcz", "de", "f")
    assert pair_scores(groups, LABELS)["f1"] == 1


def test_mixed_group_resolved_only_when_every_part_is_pure():
    base = grouping("abcdef")
    assert mixed_resolved(base, grouping("abc", "de", "f"), LABELS, min_size=4) == {
        "mixed": [0],
        "resolved": [0],
    }
    assert mixed_resolved(base, grouping("abcd", "ef"), LABELS, min_size=4)["resolved"] == []


def test_small_groups_are_not_counted():
    base = grouping("abcdef")
    assert mixed_resolved(base, base, LABELS, min_size=7) == {"mixed": [], "resolved": []}


def test_static_clusters_never_merge_different_behavior():
    keys = pd.Series([("V:1",)] * 4 + [("E:TypeError",)] * 2, index=IDS)
    features = pd.DataFrame({"For": [1, 1, 5, 5, 0, 1], "If": [0, 0, 2, 2, 1, 1]}, index=IDS)
    found = static_clusters(keys, features, k=3)
    assert found.nunique() == 3
    assert not set(found[:4]) & set(found[4:])
    assert found["a"] == found["b"] and found["c"] == found["d"]
