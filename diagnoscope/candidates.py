"""Candidate inputs from the two non-LLM sources: random and mutation.

Random inputs are the baseline the LLM has to beat, so each generator aims for
inputs a careful person might pick at random: short lists, small numbers, and
plenty of repeated values where repeats matter to the task. The dataset's
assignments have generators written for them; any other assignment gets inputs
shaped like its own tests.
"""

import random
from dataclasses import dataclass

from diagnoscope.dataset import Question
from diagnoscope.parse import format_call, parse_call

HAND_WRITTEN = (1, 3, 4, 5)


@dataclass(frozen=True)
class Candidate:
    call: str
    source: str  # "llm", "random" or "mutation"
    note: str = ""  # hypothesis ids for LLM inputs, the mutation applied otherwise


def _int_list(rng, max_len):
    n = rng.randint(0, max_len)
    # A narrow range half the time so duplicates are common.
    hi = rng.choice([4, 9, 50])
    return [rng.randint(-hi // 3, hi) for _ in range(n)]


def _random_args(number, rng):
    if number == 1:
        seq = sorted(rng.sample(range(-15, 16), rng.randint(0, 8)))
        x = rng.choice(seq + [rng.randint(-20, 20)]) if seq else rng.randint(-20, 20)
        return [x, tuple(seq) if rng.random() < 0.5 else seq]
    if number == 3:
        return [_int_list(rng, 10)]
    if number == 4:
        ages = rng.sample(range(1, 91), rng.randint(0, 7))
        return [[(rng.choice("MF"), age) for age in ages]]
    if number == 5:
        lst = _int_list(rng, 10)
        return [lst, rng.randint(min(1, len(lst)), len(lst))]
    raise ValueError(f"no generator for question {number}")


class Shapes:
    """Random arguments shaped like an assignment's tests: the same types and
    nesting, with lengths and values in the range the tests use."""

    def __init__(self, question: Question):
        self.examples = [parse_call(t.call, question.functions)[1] for t in question.distinct_tests]
        self.leaves: dict[type, list] = {}
        self.lists: list[list] = []
        for args in self.examples:
            for value in args:
                self._collect(value)
        self.items = [x for lst in self.lists for x in lst]
        self.max_len = min(max((len(lst) for lst in self.lists), default=3) + 2, 10)

    def _collect(self, value):
        if isinstance(value, dict):
            for k, v in value.items():
                self._collect(k)
                self._collect(v)
        elif isinstance(value, (list, tuple, set, frozenset)):
            if isinstance(value, list):
                self.lists.append(value)
            for v in value:
                self._collect(v)
        else:
            self.leaves.setdefault(type(value), []).append(value)

    def args(self, rng) -> list:
        return [self.like(a, rng) for a in rng.choice(self.examples)]

    def like(self, value, rng):
        if isinstance(value, bool):
            return rng.random() < 0.5
        if isinstance(value, int):
            seen = self.leaves[int]
            lo, hi = min(seen), max(seen)
            # A narrow range half the time so duplicates are common.
            if rng.random() < 0.5:
                hi = min(hi, lo + 5)
            return rng.randint(lo - 1, hi + 1)
        if isinstance(value, float):
            seen = self.leaves[float]
            return round(rng.uniform(min(seen) - 1, max(seen) + 1), 2)
        if isinstance(value, str):
            seen = self.leaves[str]
            # Strings in tests are often categories, like "M" and "F".
            if rng.random() < 0.5:
                return rng.choice(seen)
            chars = "".join(seen) or "ab"
            return "".join(rng.choice(chars) for _ in range(rng.randint(0, self.max_len)))
        if isinstance(value, tuple):
            return tuple(self.like(v, rng) for v in value)
        if isinstance(value, (list, set, frozenset)):
            pool = list(value) or self.items
            if not pool:
                return value
            made = [self.like(rng.choice(pool), rng) for _ in range(rng.randint(0, self.max_len))]
            return made if isinstance(value, list) else type(value)(made)
        if isinstance(value, dict) and value:
            keys, values = list(value), list(value.values())
            return {
                self.like(rng.choice(keys), rng): self.like(rng.choice(values), rng)
                for _ in range(rng.randint(0, len(value) + 2))
            }
        return value


def random_candidates(question: Question, n: int, seed: int) -> list[Candidate]:
    rng = random.Random(seed)
    name = question.functions[0]
    if question.number in HAND_WRITTEN:

        def make():
            return _random_args(question.number, rng)

    else:
        shapes = Shapes(question)

        def make():
            return shapes.args(rng)

    seen, out = set(), []
    # Bounded so a tiny input space can't loop forever on duplicates.
    for _ in range(n * 20):
        if len(out) == n:
            break
        call = format_call(name, make())
        if call not in seen:
            seen.add(call)
            out.append(Candidate(call, "random"))
    return out


def _list_mutations(lst):
    yield "reversed", lst[::-1]
    yield "drop last", lst[:-1]
    yield "first half", lst[: len(lst) // 2]
    if lst:
        yield "repeat first at end", lst + [lst[0]]
        yield "repeat first at start", [lst[0]] + lst
    yield "each twice", [x for x in lst for _ in range(2)]


def _value_mutations(value):
    if isinstance(value, bool):
        yield "flipped", not value
    elif isinstance(value, int):
        yield "zero", 0
        yield "plus one", value + 1
        yield "minus one", value - 1
        yield "negated", -value
    elif isinstance(value, str):
        yield "empty", ""
        yield "reversed", value[::-1]
        yield "doubled", value + value
    elif isinstance(value, list):
        yield from _list_mutations(value)
        yield "empty", []
    elif isinstance(value, tuple):
        yield "reversed", value[::-1]


def _shape_mutations(args):
    # One argument changed at a time, so a split points at that argument.
    for i, value in enumerate(args):
        where = f" (argument {i + 1})" if len(args) > 1 else ""
        for label, changed in _value_mutations(value):
            yield label + where, [*args[:i], changed, *args[i + 1 :]]


def _mutations(number, args):
    if number not in HAND_WRITTEN:
        yield from _shape_mutations(args)
    elif number == 1:
        x, seq = args
        flip = list if isinstance(seq, tuple) else tuple
        yield "list/tuple swapped", [x, flip(seq)]
        if seq:
            yield "x = first", [seq[0], seq]
            yield "x = last", [seq[-1], seq]
            yield "x below all", [seq[0] - 1, seq]
            yield "x above all", [seq[-1] + 1, seq]
        yield "negated", [-x, type(seq)(-v for v in reversed(seq))]
    elif number == 3:
        (lst,) = args
        for name, m in _list_mutations(lst):
            yield name, [m]
        yield "negated", [[-x for x in lst]]
    elif number == 4:
        (people,) = args
        yield "reversed", [people[::-1]]
        yield "drop last", [people[:-1]]
        yield "genders swapped", [[("F" if g == "M" else "M", a) for g, a in people]]
    elif number == 5:
        lst, k = args
        for name, m in _list_mutations(lst):
            yield name, [m, min(k, len(m))]
        yield "negated", [[-x for x in lst], k]
        for k2 in sorted({0, 1, len(lst)}):
            yield f"k = {k2}", [lst, k2]


def mutation_candidates(question: Question) -> list[Candidate]:
    name = question.functions[0]
    seen = {format_call(*parse_call(t.call, question.functions)) for t in question.tests}
    out = []
    for test in question.distinct_tests:
        _, args = parse_call(test.call, question.functions)
        for label, mutated in _mutations(question.number, args):
            if not question.accepts(mutated):
                continue
            call = format_call(name, mutated)
            if call not in seen:
                seen.add(call)
                out.append(Candidate(call, "mutation", label))
    return out
