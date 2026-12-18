"""The diagnostic loop for one assignment.

Each round:
  1. every large group the LLM hasn't seen yet gets hypotheses and inputs,
     plus the same number of random inputs (round one also adds mutations of
     the original tests), all into one shared pool;
  2. new candidates are validated by execution, and ones that separate no
     programs are dropped as redundant;
  3. the candidate that separates the most look-alike programs becomes a
     test, and every buggy program is regrouped.

The loop stops at the test budget, when the best candidate separates less than
1% of the pairs still unresolved, or when the LLM finds no large group mixed.
"""

import json
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from dataclasses import asdict, dataclass, field
from pathlib import Path

import pandas as pd

from diagnoscope import hypotheses, llm
from diagnoscope.candidates import mutation_candidates, random_candidates
from diagnoscope.dataset import Question
from diagnoscope.llm import LLMError
from diagnoscope.runner import run_program, run_question
from diagnoscope.selection import MIN_GAIN_SHARE, PICK_COLUMNS, best_pick, extend, score
from diagnoscope.signatures import (
    farthest_point_sample,
    feature_matrix,
    number_groups,
    signatures,
)
from diagnoscope.validate import ACCEPTED, validate

SOURCES = ("llm", "random", "mutation")


@dataclass(frozen=True)
class Settings:
    budget: int = 5
    min_group: int = 8  # groups at least this large get hypotheses
    sample_size: int = 6  # programs shown to the LLM per group
    random_per_group: int = 10
    min_gain_share: float = MIN_GAIN_SHARE
    sources: tuple = SOURCES
    seed: int = 42
    llm_workers: int = 4


@dataclass
class Result:
    tests: pd.DataFrame  # the added tests, in order
    candidates: pd.DataFrame  # every candidate seen, with its fate
    groups: pd.DataFrame  # program_id, round, group, size after each round
    hypotheses: pd.DataFrame  # one row per hypothesis per group asked
    stop_reason: str = ""
    log: list = field(default_factory=list)
    passing: list = field(default_factory=list)  # attempts in wrong/ that pass every test


def _ask(question, results, size, sample):
    try:
        return hypotheses.propose(question, results, size, sample)
    except LLMError as exc:
        return exc


def run(
    question: Question, buggy: pd.DataFrame, correct: pd.DataFrame, settings=Settings()
) -> Result:
    calls = [t.call for t in question.distinct_tests]
    expected = dict(
        zip(calls, run_program(question.prelude, question.reference, calls), strict=True)
    )
    keys = signatures(run_question(question, buggy, calls), calls)

    # Some attempts filed as wrong in the dataset pass every original test here.
    # No autograder would fail them, so they are left out and reported.
    passing = [pid for pid, key in keys.items() if key == tuple(expected[c] for c in calls)]
    keys = keys.drop(passing)
    buggy = buggy[buggy.program_id.isin(keys.index)]
    sources = buggy.set_index("program_id").source
    features = feature_matrix(sources)

    pool = pd.DataFrame(index=keys.index)  # buggy programs x usable candidates
    origin = {}  # usable call -> its candidate row
    candidates, picks, snapshots, hyps = [], [], [], []
    log = [f"{len(passing)} attempts pass every original test and are left out"]
    # Group members -> True/False once the LLM has said whether it sees more
    # than one cause, None when it was asked and failed (or wasn't asked at
    # all). Keyed by membership because a signature grows with every added
    # test even when the group it names stays the same.
    mixed = {}
    stop = "budget"

    for round_no in range(1, settings.budget + 1):
        snapshot = number_groups(keys)
        snapshots.append(snapshot[["program_id", "group", "size"]].assign(round=round_no - 1))
        group_of = dict(zip(snapshot.signature, snapshot.group, strict=True))
        members = defaultdict(list)
        for pid, key in keys.items():
            members[key].append(pid)
        large = {
            k: frozenset(ids)
            for k, ids in members.items()
            if len(ids) >= settings.min_group and set(k) != {"LOADERR"}
        }
        fresh = [k for k, ids in large.items() if ids not in mixed]
        new = (
            mutation_candidates(question)
            if round_no == 1 and "mutation" in settings.sources
            else []
        )

        if "llm" in settings.sources and fresh:
            jobs = []
            for k in fresh:
                ids = farthest_point_sample(
                    features.loc[members[k]], settings.sample_size, settings.seed
                )
                results = [(c, expected[c], b) for c, b in zip(calls, k, strict=True)]
                jobs.append((results, len(members[k]), {pid: sources[pid] for pid in ids}))
            with ThreadPoolExecutor(settings.llm_workers) as ex:
                replies = list(ex.map(lambda job: _ask(question, *job), jobs))
            failed = []
            for k, reply in zip(fresh, replies, strict=True):
                if isinstance(reply, LLMError):
                    failed.append((group_of[k], reply))
                    continue
                answer, llm_cands = reply
                mixed[large[k]] = sum(1 for h in answer.hypotheses if h.program_ids) > 1
                hyps += [
                    {
                        "round": round_no,
                        "group": group_of[k],
                        "size": len(members[k]),
                        **h.model_dump(),
                    }
                    for h in answer.hypotheses
                ]
                new += llm_cands
            if failed:
                which = ", ".join(str(g) for g, _ in failed)
                log.append(f"round {round_no}: no hypotheses for groups {which}: {failed[0][1]}")

        if "random" in settings.sources:
            # One batch per newly seen group, matching the LLM's share; one batch
            # in round one even when no group is large.
            batches = len(fresh) or (1 if round_no == 1 else 0)
            for i in range(batches):
                seed = settings.seed * 10_000 + round_no * 100 + i
                new += random_candidates(question, settings.random_per_group, seed)
        for k in fresh:
            mixed.setdefault(large[k], None)

        if (
            "llm" in settings.sources
            and large
            and all(mixed[ids] is False for ids in large.values())
        ):
            stop = "no large group is mixed"
            break

        seen = calls + [c["call"] for c in candidates if c["call"]]
        checked = validate(question, new, correct, seen).assign(round=round_no)
        usable = checked[checked.status.isin(ACCEPTED)]
        if not usable.empty:
            runs = run_question(question, buggy, list(usable.call))
            table = runs.pivot(index="program_id", columns="call", values="behavior")
            for i, row in usable.iterrows():
                if score(keys, table[row.call])[1] == 0:
                    checked.loc[i, "status"] = "redundant"
                else:
                    pool[row.call] = table[row.call]
                    origin[row.call] = row
        candidates += checked.to_dict("records")

        best = best_pick(keys, pool, settings.min_gain_share)
        if best is None:
            stop = "no candidate separates enough pairs"
            break
        row = origin[best.call]
        picks.append(
            {
                "round": round_no,
                **best.to_dict(),
                "expected": row.expected,
                "source": row.source,
                "note": row.note,
            }
        )
        keys = extend(keys, pool.pop(best.call))
        calls.append(best.call)
        expected[best.call] = row.expected
        log.append(f"round {round_no}: added {best.call} ({row.source}), {best.separated} pairs")

    if stop == "budget":
        # Each round snapshots the groups before its pick, so only a loop that
        # spent its whole budget is missing the groups after the last one.
        final = number_groups(keys)
        snapshots.append(final[["program_id", "group", "size"]].assign(round=len(picks)))
    tests = pd.DataFrame(picks, columns=["round", *PICK_COLUMNS, "expected", "source", "note"])
    cands = pd.DataFrame(candidates)
    cands["selected"] = cands.call.isin(set(tests.call))
    return Result(
        tests=tests,
        candidates=cands,
        groups=pd.concat(snapshots, ignore_index=True),
        hypotheses=pd.DataFrame(hyps),
        stop_reason=stop,
        log=log,
        passing=passing,
    )


def save(result: Result, folder: Path, question: Question, settings: Settings) -> None:
    folder.mkdir(parents=True, exist_ok=True)
    result.tests.to_csv(folder / "tests.csv", index=False)
    result.candidates.to_parquet(folder / "candidates.parquet", index=False)
    result.groups.to_parquet(folder / "groups.parquet", index=False)
    result.hypotheses.to_json(folder / "hypotheses.json", orient="records", indent=1)
    meta = {
        "question": question.number,
        "model": llm.MODEL,
        "settings": asdict(settings),
        "stop_reason": result.stop_reason,
        "log": result.log,
    }
    (folder / "run.json").write_text(json.dumps(meta, indent=1) + "\n")
