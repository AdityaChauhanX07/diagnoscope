"""Ask the LLM what might differ inside a behavior group, and for inputs that
would tell the competing explanations apart.

Programs go to the model under neutral names (P1, P2, ...) with comments
stripped. Expected outputs are never asked for: those come from running the
reference solution.
"""

import io
import tokenize

from pydantic import BaseModel, Field

from diagnoscope.candidates import Candidate
from diagnoscope.dataset import Question
from diagnoscope.llm import ask
from diagnoscope.validators import RULES


class Hypothesis(BaseModel):
    id: str  # "H1", "H2", ...
    description: str  # one sentence: what the code does wrong
    program_ids: list[str]  # sampled programs that fit this hypothesis
    evidence: str  # the lines or behavior that suggest it


class CandidateInput(BaseModel):
    call: str  # e.g. "remove_extras([10, 3])", literal arguments only
    separates: list[str]  # hypothesis ids it should tell apart
    rationale: str


class HypothesisReply(BaseModel):
    hypotheses: list[Hypothesis] = Field(min_length=1, max_length=4)
    candidates: list[CandidateInput] = Field(max_length=10)


PROMPT = """\
You are helping a programming instructor understand student mistakes.

Task given to students:
{description}

Reference solution:
```python
{reference}
```

On the instructor's tests, these {shown} programs (a sample of {size}) all \
behave exactly the same way:
{results}

Programs:
{programs}

1. Propose 1 to 4 distinct hypotheses about what is wrong. Programs may share one
   mistake or differ. Assign each program to the hypothesis it fits best.
2. Propose up to 10 inputs that would make programs with different hypotheses
   return different results. Each input must be a single call to {function} with
   literal arguments only, and must respect this input rule: {rule}.

Do not state expected outputs. Do not write corrected code.
"""


def strip_comments(source: str) -> str:
    try:
        tokens = list(tokenize.generate_tokens(io.StringIO(source).readline))
    except (tokenize.TokenError, SyntaxError):
        # Broken indentation or brackets: drop whole-line comments only.
        lines = (ln for ln in source.splitlines() if not ln.lstrip().startswith("#"))
        return "\n".join(lines).strip("\n")

    comment_rows = {t.start[0] for t in tokens if t.type == tokenize.COMMENT}
    text = tokenize.untokenize(t for t in tokens if t.type != tokenize.COMMENT)
    out = []
    for row, line in enumerate(text.splitlines(), 1):
        if row in comment_rows:
            if not line.strip():
                continue  # the line held only a comment
            line = line.rstrip()
        out.append(line)
    return "\n".join(out).strip("\n")


def describe_behavior(behavior: str) -> str:
    if behavior.startswith("V:"):
        return f"returns {behavior[2:]}"
    if behavior.startswith("E:"):
        return f"raises {behavior[2:]}"
    return {"TIMEOUT": "runs past the time limit", "LOADERR": "fails to load"}.get(
        behavior, behavior
    )


def describe_results(results) -> str:
    """results: (call, expected, behavior) for every test the group has seen,
    where expected and behavior are behavior strings such as "V:[1, 2]"."""
    return "\n".join(
        f"- {call}: expected {describe_behavior(expected)}, but {describe_behavior(b)}"
        if b != expected
        else f"- {call}: {describe_behavior(b)} (correct)"
        for call, expected, b in results
    )


def build_prompt(question: Question, results, size: int, sources: list[str]) -> str:
    lines = describe_results(results)
    programs = "\n\n".join(
        f"P{i}:\n```python\n{strip_comments(src)}\n```" for i, src in enumerate(sources, 1)
    )
    return PROMPT.format(
        description=question.description,
        reference=question.reference.strip(),
        shown=len(sources),
        size=size,
        results=lines,
        programs=programs,
        function=question.functions[0],
        rule=RULES[question.number],
    )


def propose(question: Question, results, size: int, sample: dict[str, str]):
    """Hypotheses and LLM candidates for one group.

    results: (call, expected, behavior) for the tests the group shares.
    sample: program_id -> source for the programs to show.
    Returns the reply with program ids mapped back to dataset ids, and the
    candidates tagged with the hypotheses they are meant to separate.
    """
    ids = list(sample)
    reply = ask(build_prompt(question, results, size, list(sample.values())), HypothesisReply)
    names = {f"P{i}": pid for i, pid in enumerate(ids, 1)}
    for h in reply.hypotheses:
        h.program_ids = [names.get(p, p) for p in h.program_ids]
    cands = [Candidate(c.call, "llm", ",".join(c.separates)) for c in reply.candidates]
    return reply, cands
