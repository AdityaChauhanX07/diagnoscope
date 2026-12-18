"""Scores a grouping of buggy programs against hand labels.

A grouping is a Series of group ids indexed by program_id; labels are a Series
of codes indexed the same way, holding only the labeled programs. All scores
are computed over labeled programs.
"""

import numpy as np
import pandas as pd
from sklearn.cluster import AgglomerativeClustering
from sklearn.metrics import adjusted_rand_score
from sklearn.preprocessing import StandardScaler


def classes(labels: pd.Series) -> pd.Series:
    # "other" means no code fits; two such programs are not the same mistake.
    out = labels.astype(str)
    other = out == "other"
    return out.where(~other, "other:" + out.index.to_series().astype(str))


def _pairs(counts) -> int:
    counts = np.asarray(counts)
    return int((counts * (counts - 1) // 2).sum())


def pair_scores(groups: pd.Series, labels: pd.Series) -> dict:
    """Pairwise precision, recall and F1, plus the adjusted Rand index.

    A pair of labeled programs counts as found when the two share a group and
    a label. Over-splitting lowers recall; lumping lowers precision.
    """
    truth = classes(labels)
    found = groups.loc[truth.index]
    table = pd.crosstab(found, truth)
    both = _pairs(table.to_numpy())
    grouped = _pairs(table.sum(axis=1))
    same_label = _pairs(table.sum(axis=0))
    precision = both / grouped if grouped else float("nan")
    recall = both / same_label if same_label else float("nan")
    f1 = 2 * both / (grouped + same_label) if grouped + same_label else float("nan")
    return {
        "precision": precision,
        "recall": recall,
        "f1": f1,
        "ari": adjusted_rand_score(truth, found),
        "labeled": len(truth),
    }


def mixed_resolved(base: pd.Series, final: pd.Series, labels: pd.Series, min_size=8) -> dict:
    """How many large baseline groups mixing 2+ labels end up label-pure.

    A mixed group is resolved when no final group holds two of its labeled
    members with different labels.
    """
    truth = classes(labels)
    sizes = base.value_counts()
    resolved = []
    mixed = []
    for g in sizes.index[sizes >= min_size]:
        members = truth.index[base.loc[truth.index] == g]
        if truth[members].nunique() < 2:
            continue
        mixed.append(int(g))
        per_group = truth[members].groupby(final.loc[members]).nunique()
        if (per_group == 1).all():
            resolved.append(int(g))
    return {"mixed": mixed, "resolved": resolved}


def static_clusters(keys: pd.Series, features: pd.DataFrame, k: int) -> pd.Series:
    """The M2 baseline: behavior signatures plus AST features, clustered.

    Signatures are one-hot encoded with a weight far above any AST distance,
    so programs that behave differently are never merged while k is at least
    the number of signatures; extra clusters split groups by code shape.
    """
    one_hot = pd.get_dummies(keys.map(repr)).astype(float).to_numpy() * 1000
    shape = StandardScaler().fit_transform(features.loc[keys.index])
    found = AgglomerativeClustering(n_clusters=k, linkage="ward").fit_predict(
        np.hstack([one_hot, shape])
    )
    return pd.Series(found, index=keys.index)
