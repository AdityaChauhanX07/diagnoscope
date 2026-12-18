"""From behavior groups to error patterns.

Groups smaller than TINY go to a rare bucket for the teacher to look through.
Each larger group gets one LLM call that names its likely cause, from three
sample programs, the tests with their outputs and the lines Refactory's repair
changed, and drafts the hint its students would get. Causes and hints are
drafts; the teacher merges, splits, edits and approves them in the app.
"""

import difflib
from typing import Literal

import pandas as pd
from pydantic import BaseModel, field_validator

from diagnoscope.dataset import Question
from diagnoscope.hypotheses import describe_results, strip_comments
from diagnoscope.llm import LLMError, ask
from diagnoscope.runner import run_program, run_question
from diagnoscope.selection import TINY
from diagnoscope.signatures import farthest_point_sample, feature_matrix, signatures

SAMPLE_SIZE = 3
# Gemini's free quota is per model, so summaries run on a lighter model and
# leave the main model's requests for the engine's hypotheses.
MODEL = "gemini-3.5-flash-lite"
NOT_LOADING = "The program does not load, usually because of a syntax or indentation error."

PROMPT = """\
Task given to students:
{description}

These {size} student programs behave identically on every test below,
including diagnostic tests added to tell groups of programs apart:
{results}

Three of them{repairs}
{samples}

1. In one plain sentence starting with "The code", give the most likely cause.
   Describe what the code does, not what the students intend or believe.
2. Name the test call above that best shows it, and rate your confidence as
   high, medium or low.
3. Draft a hint for these students: 2 to 4 friendly sentences, no corrected
   code, no blame. Tell them which call to try and what the task expects it to
   return. Give that call on its own as try_this, and end with one question
   that helps them find the bug without naming it.
"""


NAME_PROMPT = """\
Task given to students:
{description}

A teacher reviews the mistakes below, found in students' programs for this
task, as a list. Give each one a title of 2 to 6 words that names what the
code gets wrong, so the teacher can tell the mistakes apart at a glance: a noun
phrase in plain words, such as "Loop stops one item early" or "Result built as
a string". Lead with the mistake, not the exception it raises. Put Python names
and operators in backticks, and don't start with "The code", "Attempts to" or a
verb ending in -ing.

{causes}
"""
LOAD_TITLE = "Does not load"


class Names(BaseModel):
    titles: list[str]


class PatternReply(BaseModel):
    likely_cause: str
    evidence_test: str
    confidence: Literal["high", "medium", "low"]
    hint: str
    try_this: str
    question: str

    @field_validator("hint", "question")
    @classmethod
    def no_solution_code(cls, text: str) -> str:
        if "def " in text or "```" in text:
            raise ValueError("hints must not contain code")
        return text


def repair_lines(buggy, repair, limit=12) -> str:
    if not isinstance(repair, str):
        return "(the repair tool found no fix)"
    diff = difflib.unified_diff(buggy.splitlines(), repair.splitlines(), lineterm="", n=0)
    lines = [ln for ln in diff if ln[:1] in "+-" and not ln.startswith(("+++", "---"))]
    return "\n".join(lines[:limit]) or "(no change)"


def build_prompt(question: Question, results, size: int, samples) -> str:
    """samples: (source, repair diff) for each program shown; the diff is None
    when there is no repair tool's output, as for a teacher's own class."""
    blocks = []
    for i, (src, diff) in enumerate(samples, 1):
        block = f"P{i}:\n```python\n{strip_comments(src)}\n```"
        if diff is not None:
            block += f"\nRepair:\n```diff\n{diff}\n```"
        blocks.append(block)
    repaired = any(diff is not None for _, diff in samples)
    return PROMPT.format(
        description=question.description,
        size=size,
        results=describe_results(results),
        repairs=", each followed by the lines an automatic repair tool changed:"
        if repaired
        else ":",
        samples="\n\n".join(blocks),
    )


def summarize(
    question: Question,
    groups: pd.Series,
    keys: pd.Series,
    calls: list[str],
    expected: dict,
    sources: pd.Series,
    repairs: pd.DataFrame | None,
    limit: int,
    model: str = MODEL,
    seed: int = 42,
) -> pd.DataFrame:
    """One row per group: size, signature, and for groups of TINY or more the
    likely cause and hint draft. Only the `limit` largest such groups are sent
    to the LLM; the rest keep their behavior as evidence and no summary.

    groups and keys are indexed by program_id; keys are signatures over calls.
    """
    features = feature_matrix(sources)
    rows = []
    for g, members in groups.index.groupby(groups).items():
        key = keys[members[0]]
        row = {"group": g, "size": len(members), "rare": len(members) < TINY, "signature": key}
        rows.append(row)
        if row["rare"]:
            continue
        if set(key) == {"LOADERR"}:
            row["likely_cause"] = NOT_LOADING
            continue
        row["sample"] = farthest_point_sample(features.loc[members], SAMPLE_SIZE, seed)

    table = pd.DataFrame(rows).sort_values(["size", "group"], ascending=[False, True])
    asked = table[table.get("sample", pd.Series(dtype=object)).notna()].head(limit)
    for i, row in asked.iterrows():
        results = [(c, expected[c], b) for c, b in zip(calls, row.signature, strict=True)]
        samples = [
            (
                sources[pid],
                None if repairs is None else repair_lines(*repairs.loc[pid, ["buggy", "repair"]]),
            )
            for pid in row["sample"]
        ]
        try:
            reply = ask(build_prompt(question, results, row["size"], samples), PatternReply, model)
        except LLMError as exc:
            table.loc[i, "error"] = str(exc)
            continue
        for field, value in reply.model_dump().items():
            table.loc[i, field] = value
        # Calls the reply points to count as evidence only if these programs
        # actually ran them; anything else has no verified expected output.
        table.loc[i, "evidence_checked"] = reply.evidence_test in calls
        table.loc[i, "try_checked"] = reply.try_this in calls
    for flag in ("evidence_checked", "try_checked"):
        if flag in table:
            table[flag] = table[flag].astype("boolean")
    return table.reset_index(drop=True)


def name(table: pd.DataFrame, description: str, model: str = MODEL) -> pd.DataFrame:
    """Adds a short title to every group with a drafted cause. All of an
    assignment's causes go in one call, so its titles can be told apart; if
    the reply doesn't give one title per cause, the groups keep none."""
    table = table.copy()
    causes = table.get("likely_cause", pd.Series(index=table.index, dtype=object))
    table.loc[causes == NOT_LOADING, "title"] = LOAD_TITLE
    drafted = causes[causes.notna() & (causes != NOT_LOADING)]
    if drafted.empty:
        return table
    listed = "\n".join(f"{i}. {cause}" for i, cause in enumerate(drafted, 1))
    try:
        reply = ask(NAME_PROMPT.format(description=description, causes=listed), Names, model)
    except LLMError:
        return table
    if len(reply.titles) == len(drafted):
        table.loc[drafted.index, "title"] = [t.strip().rstrip(".") for t in reply.titles]
    return table


def summarize_run(
    question: Question,
    programs: pd.DataFrame,
    folder,
    repairs: pd.DataFrame | None,
    limit: int,
    model: str = MODEL,
) -> pd.DataFrame:
    """summarize() for the groups an engine run saved in folder ends with."""
    snaps = pd.read_parquet(folder / "groups.parquet")
    final = snaps[snaps["round"] == snaps["round"].max()].set_index("program_id").group
    buggy = programs[programs.program_id.isin(final.index)]

    added = pd.read_csv(folder / "tests.csv")
    calls = [t.call for t in question.distinct_tests] + list(added.call)
    expected = dict(
        zip(calls, run_program(question.prelude, question.reference, calls), strict=True)
    )
    keys = signatures(run_question(question, buggy, calls), calls)

    table = summarize(
        question,
        final,
        keys,
        calls,
        expected,
        buggy.set_index("program_id").source,
        repairs,
        limit=limit,
        model=model,
    )
    table = name(table, question.description, model)
    table["members"] = table.group.map(final.index.groupby(final)).map(list)
    table["model"] = model
    return table
