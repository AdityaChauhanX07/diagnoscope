import ast
import random
from collections import Counter

import numpy as np
import pandas as pd


def signatures(runs: pd.DataFrame, calls: list[str]) -> pd.Series:
    """program_id -> tuple of behaviors, one per call, in the order given."""
    table = runs.pivot(index="program_id", columns="call", values="behavior")
    return table[calls].apply(tuple, axis=1)


def number_groups(keys: pd.Series) -> pd.DataFrame:
    """program_id, signature, group, size for programs keyed by signature.

    Groups are numbered by size, largest first, with ties broken by signature
    so the numbering is stable between runs.
    """
    sigs = keys.rename("signature").rename_axis("program_id").reset_index()
    sizes = sigs.groupby("signature").size().rename("size").reset_index()
    sizes["order"] = sizes.signature.map(repr)
    sizes = sizes.sort_values(["size", "order"], ascending=[False, True]).reset_index(drop=True)
    sizes["group"] = sizes.index
    return sigs.merge(sizes[["signature", "group", "size"]], on="signature")


def behavior_groups(runs: pd.DataFrame, calls: list[str]) -> pd.DataFrame:
    return number_groups(signatures(runs, calls))


def ast_features(source: str) -> Counter:
    """Counts of AST node types and of called names, e.g. call:set, call:append.

    Programs that don't parse get a single parse_error feature.
    """
    try:
        tree = ast.parse(source)
    except SyntaxError:
        return Counter({"parse_error": 1})
    feats = Counter(type(node).__name__ for node in ast.walk(tree))
    for node in ast.walk(tree):
        if isinstance(node, ast.Call):
            func = node.func
            name = func.id if isinstance(func, ast.Name) else getattr(func, "attr", None)
            if name:
                feats[f"call:{name}"] += 1
    return feats


def feature_matrix(sources: pd.Series) -> pd.DataFrame:
    rows = [ast_features(s) for s in sources]
    return np.log1p(pd.DataFrame(rows, index=sources.index).fillna(0))


def farthest_point_sample(features: pd.DataFrame, k: int, seed: int = 0) -> list:
    """Pick k rows that are spread out: each pick is the row farthest from
    everything picked so far. Used to show the LLM varied programs instead of
    six near-copies."""
    if len(features) <= k:
        return list(features.index)
    x = features.to_numpy()
    first = random.Random(seed).randrange(len(x))
    picked = [first]
    dist = np.linalg.norm(x - x[first], axis=1)
    while len(picked) < k:
        nxt = int(dist.argmax())
        if dist[nxt] == 0:  # everything left is a copy of something picked
            break
        picked.append(nxt)
        dist = np.minimum(dist, np.linalg.norm(x - x[nxt], axis=1))
    return [features.index[i] for i in picked]
