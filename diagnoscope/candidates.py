"""Candidate inputs from the two non-LLM sources: random and mutation.

Random inputs are the baseline the LLM has to beat, so each generator aims for
inputs a careful person might pick at random: short lists, small numbers, and
plenty of repeated values where repeats matter to the task.
"""

import random
from dataclasses import dataclass

from diagnoscope.dataset import Question
from diagnoscope.parse import format_call, parse_call
from diagnoscope.validators import in_spec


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


def random_candidates(question: Question, n: int, seed: int) -> list[Candidate]:
    rng = random.Random(seed)
    name = question.functions[0]
    seen, out = set(), []
    # Bounded so a tiny input space can't loop forever on duplicates.
    for _ in range(n * 20):
        if len(out) == n:
            break
        call = format_call(name, _random_args(question.number, rng))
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


def _mutations(number, args):
    if number == 1:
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
            if not in_spec(question.number, mutated):
                continue
            call = format_call(name, mutated)
            if call not in seen:
                seen.add(call)
                out.append(Candidate(call, "mutation", label))
    return out
