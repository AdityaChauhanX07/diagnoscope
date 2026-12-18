"""Pick the tests that separate the most programs that still look alike.

Choosing the fewest tests that tell every pair of programs apart is the
Minimum Test Collection problem, which is NP-hard (Garey and Johnson), so
tests are added greedily by marginal gain. For a candidate t, every current
group G splits into subgroups G_1..G_k by behavior on t, and

    gain(t) = sum over G of [C(|G|, 2) - sum_i C(|G_i|, 2)]  -  mu * tiny(t)

where tiny(t) counts programs that t splits off into subgroups smaller than
TINY. The penalty keeps the selector from buying gain by chipping single
programs off big groups. The source of a candidate plays no part in its score.
"""

from math import comb

import pandas as pd

TINY = 3
MU = 1.0
BUDGET = 5
MIN_GAIN_SHARE = 0.01
PICK_COLUMNS = ["call", "gain", "separated", "tiny", "unresolved"]


def unresolved_pairs(keys: pd.Series) -> int:
    """Pairs of programs that no test tells apart yet."""
    return sum(comb(n, 2) for n in keys.value_counts())


def score(keys: pd.Series, behavior: pd.Series, tiny=TINY, mu=MU) -> tuple[float, int, int]:
    """(gain, pairs separated, programs split off into tiny subgroups).

    keys: program -> its current group (any hashable, e.g. a signature).
    behavior: program -> behavior on the candidate.
    """
    frame = pd.DataFrame({"key": keys, "behavior": behavior})
    separated = tiny_count = 0
    for _, group in frame.groupby("key", sort=False):
        parts = group.behavior.value_counts()
        if len(parts) > 1:
            separated += comb(len(group), 2) - sum(comb(n, 2) for n in parts)
            tiny_count += int(parts[parts < tiny].sum())
    return separated - mu * tiny_count, separated, tiny_count


def extend(keys: pd.Series, behavior: pd.Series) -> pd.Series:
    return pd.Series(
        [k + (b,) for k, b in zip(keys, behavior.loc[keys.index], strict=True)], index=keys.index
    )


def rank(keys: pd.Series, pool: pd.DataFrame, tiny=TINY, mu=MU) -> pd.DataFrame:
    """Score every candidate column of pool (programs x calls) against keys.

    Ties go to fewer tiny splits, then to the shorter call, which is the easier
    one to read on a test card.
    """
    rows = [(call, *score(keys, pool[call], tiny, mu)) for call in pool.columns]
    table = pd.DataFrame(rows, columns=["call", "gain", "separated", "tiny"])
    table["length"] = table.call.str.len()
    order = ["gain", "tiny", "length", "call"]
    return table.sort_values(order, ascending=[False, True, True, True]).reset_index(drop=True)


def best_pick(keys: pd.Series, pool: pd.DataFrame, min_gain_share=MIN_GAIN_SHARE, tiny=TINY, mu=MU):
    """The candidate to add next, or None if nothing clears the stop rule."""
    left = unresolved_pairs(keys)
    if pool.empty or left == 0:
        return None
    best = rank(keys, pool, tiny, mu).iloc[0]
    if best.separated == 0 or best.gain < min_gain_share * left:
        return None
    return pd.Series({**best.drop("length").to_dict(), "unresolved": left})


def greedy(
    keys: pd.Series,
    pool: pd.DataFrame,
    budget=BUDGET,
    min_gain_share=MIN_GAIN_SHARE,
    tiny=TINY,
    mu=MU,
) -> tuple[pd.DataFrame, pd.Series]:
    """Add tests from a fixed pool until the budget runs out or the best one
    separates less than min_gain_share of the pairs still unresolved.

    Returns the picks in order (call, gain, separated, tiny, unresolved before
    the pick) and the program keys after the last pick.
    """
    picks = []
    pool = pool.copy()
    for _ in range(budget):
        best = best_pick(keys, pool, min_gain_share, tiny, mu)
        if best is None:
            break
        picks.append(best.to_dict())
        keys = extend(keys, pool.pop(best.call))
    return pd.DataFrame(picks, columns=PICK_COLUMNS), keys
