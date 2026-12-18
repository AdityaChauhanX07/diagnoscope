"""Input specifications per assignment, written by hand.

A generated input outside the task's spec makes correct and buggy programs
disagree for the wrong reason, which is the easiest way to get a false
diagnosis. So these are deliberately strict, and the LLM never writes them.
Bounds keep inputs small enough to read on a test card.
"""

from itertools import pairwise

MAX_LEN = 30


def ints(xs) -> bool:
    return all(type(x) is int and -1000 <= x <= 1000 for x in xs)


def valid_q1(x, seq) -> bool:
    # search: position where x belongs in a sorted sequence. Strictly ascending
    # so the expected position is never ambiguous.
    return (
        type(x) is int
        and -1000 <= x <= 1000
        and isinstance(seq, (list, tuple))
        and len(seq) <= MAX_LEN
        and ints(seq)
        and all(a < b for a, b in pairwise(seq))
    )


def valid_q3(lst) -> bool:
    # remove_extras
    return isinstance(lst, list) and len(lst) <= MAX_LEN and ints(lst)


def valid_q4(people) -> bool:
    # sort_age: ("M" | "F", age) tuples; the task promises ages are unique
    if not (isinstance(people, list) and len(people) <= 20):
        return False
    shaped = all(
        isinstance(p, tuple)
        and len(p) == 2
        and p[0] in ("M", "F")
        and type(p[1]) is int
        and 0 <= p[1] <= 120
        for p in people
    )
    return shaped and len({p[1] for p in people}) == len(people)


def valid_q5(lst, k) -> bool:
    # top_k: 0 <= k <= len(lst), as in the original tests
    return (
        isinstance(lst, list)
        and len(lst) <= MAX_LEN
        and ints(lst)
        and type(k) is int
        and 0 <= k <= len(lst)
    )


VALIDATORS = {1: valid_q1, 3: valid_q3, 4: valid_q4, 5: valid_q5}

# The same rules in words, for the LLM prompt. Keep in step with the code above.
RULES = {
    1: "x is an integer and seq is a list or tuple of at most 30 integers in strictly "
    "ascending order, all between -1000 and 1000",
    3: "lst is a list of at most 30 integers between -1000 and 1000",
    4: 'the argument is a list of at most 20 (gender, age) tuples, gender is "M" or "F", '
    "age is an integer from 0 to 120, and no two people have the same age",
    5: "lst is a list of at most 30 integers between -1000 and 1000, and k is an integer "
    "with 0 <= k <= len(lst)",
}


def in_spec(question: int, args) -> bool:
    try:
        return VALIDATORS[question](*args)
    except TypeError:  # wrong number of arguments
        return False
