# Diagnoscope

See the mistake behind the failed test.

Autograders tell a student *that* their program failed. Diagnoscope helps an
instructor see *why*: it groups buggy submissions by how they behave, then
generates and selects new diagnostic tests that pull apart different mistakes
hiding behind the same failed tests.

AI proposes. Code execution verifies. Teachers decide.

Live site: https://diagnoscope-slay.vercel.app

Work in progress for SLAY HACKS 2026.

## Setup

```bash
uv venv && source .venv/bin/activate
uv pip install -e ".[dev]"
python scripts/download_data.py
pytest
```

Student programs are only ever run in a child process with CPU, memory and
time limits (`diagnoscope/harness.py`). Batch runs over the whole dataset go
through a container with no network and a read-only filesystem:

```bash
scripts/sandbox.sh scripts/<script>.py
```

## Web app

`web/` is a static React site that reads the JSON written by
`scripts/export_site.py` into `web/public/data`. It needs no server and no
API key: the engine runs offline and the site only shows saved results.

```bash
python scripts/export_site.py 3 4
cd web && npm ci && npm run dev
```

Vercel builds it from `web/` on every push to main.

## Evaluation labels

90 buggy attempts (50 from Duplicate elimination, 40 from Top-K, seed 42) are
labeled by hand against `eval/taxonomy.md` before any grouping is run:

```bash
python scripts/label.py
```

For question 3, `crash` and `order-lost` turned out to hide different mistakes,
so `eval/causes.csv` recodes those labels by the cause in each note. The cause
codes were written after the first engine run had been seen; results are
reported on both. The rules are at the end of `eval/taxonomy.md`.

## Data

Diagnoscope is developed and evaluated on the public
[Refactory dataset](https://github.com/githubhuyang/refactory): 1,783 buggy and
2,442 correct Python attempts at 5 intro programming assignments. The data is
LGPL-3.0 and is not redistributed here; `scripts/download_data.py` fetches it.

> Yang Hu, Umair Z. Ahmed, Sergey Mechtaev, Ben Leong, Abhik Roychoudhury.
> Re-factoring based Program Repair applied to Programming Assignments.
> ASE 2019.
