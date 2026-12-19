# Diagnoscope

**Same failed tests. Different mistakes.**

An autograder tells a student *that* their program failed. Diagnoscope shows the
instructor *why*. It groups failing submissions by what they actually do, adds
the few tests that tell apart the different mistakes hiding behind the same
failed tests, and drafts feedback for each mistake that the instructor reviews
before any student sees it.

**Live demo:** https://diagnoscope-slay.vercel.app (no sign-in, no setup)

**Demo video:** https://youtu.be/SGFOOFKLJ-E (2 min 50 s)

Built for SLAY HACKS 2026.

![Reviewing one mistake: its verified behaviour, likely cause and draft feedback](docs/mistake.png)

## The problem

In question 3 of the dataset, students write `remove_extras(lst)`, which drops
repeated items and keeps the first of each. The course grades it with four
tests. 58 of the 306 failing submissions give exactly the same results on all
four, so an autograder sends all 58 the same message.

They don't share one mistake. On one more input, `remove_extras([0])`, they
split five ways: 48 raise `TypeError` because they add a number to a list with
`+=`, 6 return `None`, 2 return the right answer, one raises `ValueError` and
one never finishes. One feedback message can't be right for all of them.

Instructors of large courses can't read hundreds of submissions to find this.
Diagnoscope does the reading by running code, and asks the instructor only to
decide.

## What it does

1. **Groups by behaviour.** Every failing submission runs on the course's tests.
   Submissions that return the same thing on every test form a group.
2. **Proposes inputs.** Gemini reads the task, the reference solution and a few
   submissions from each large group, and suggests inputs that might tell them
   apart. Random and mutated inputs join the pool.
3. **Verifies by execution.** Each input runs on the reference solution, which
   supplies the expected output, and on every submission marked correct. Inputs
   that break the task's rules, split nothing or make correct submissions
   disagree are dropped or flagged.
4. **Selects.** It keeps the input that separates the most pairs of submissions
   still sharing a group, reruns, and repeats, up to five tests.
5. **Drafts, and the teacher decides.** Each large group gets a short title, a
   likely cause and feedback that cite a test as evidence. The instructor
   edits, approves and exports them as CSV, one row per student.

The model only ever proposes. A grouping changes only when code execution says
so, and nothing reaches a student until a teacher approves it.

## Try it

The live site has three assignments from the dataset, already run:

| Assignment | Function | Failing | Groups before → after | Tests added | Drafted mistakes |
| --- | --- | ---: | ---: | ---: | ---: |
| Q3 Duplicate elimination | `remove_extras` | 306 | 69 → 90 | 3 | 12 |
| Q4 Sorting tuples | `sort_age` | 298 | 104 → 109 | 1 | 12 |
| Q5 Top-K | `top_k` | 108 | 55 → 65 | 2 | 11 |

Start with [Question 3](https://diagnoscope-slay.vercel.app/q/3). The review
pages are:

- **Mistakes**: each drafted mistake with its size and a one-line summary, with
  search, filters and how many students the drafts cover.
- **One mistake**: the verified behaviour on the test that shows it, the likely
  cause, the draft feedback and every submission in the group.
  `J`/`K` move between mistakes, `A` approves, `S` skips, `E` edits.
- **Remaining**: the submissions no draft covers yet.
- **Flagged submissions**: submissions marked correct that disagree with the
  reference on an added test, for the teacher to call a bug, a fair reading of
  the task, or an ambiguous task.

The evidence pages show how the groups split after each added test, why each
test was chosen, two submissions side by side, and the evaluation below.

Approvals are saved in your browser only. Nothing is uploaded.

## Results

Two assignments were hand-labeled before any grouping was run: 50 failing
submissions from Q3 and 40 from Q5, drawn with a fixed seed, against the codes
in [`eval/taxonomy.md`](eval/taxonomy.md). Each method's groups are scored with
pairwise F1: two submissions with the same label should share a group, and two
with different labels shouldn't.

Labels are scored two ways. The original labels have a single `crash` code. The
cause codes split `crash` and similar labels by what goes wrong in the code,
because Q3's crashes turned out to hide different mistakes. Those codes were
written after the first engine run had been seen, so both are reported.

| Method | Q3, cause codes | Q3, original labels | Q5, cause codes | Q5, original labels |
| --- | ---: | ---: | ---: | ---: |
| Original tests only (the autograder's view) | 0.58 | **0.24** | **0.26** | **0.22** |
| Code similarity, clustered to the same group count | 0.55 | 0.16 | 0.22 | 0.19 |
| Five random tests, no selection (mean of 5 seeds) | 0.62 | 0.20 | 0.22 | 0.16 |
| **Diagnoscope** | **0.63** | 0.19 | 0.19 | 0.13 |
| Diagnoscope, random inputs only | 0.63 | 0.19 | 0.19 | 0.13 |
| Diagnoscope, model inputs only | 0.63 | 0.19 | 0.21 | 0.16 |

What this shows, plainly:

- **Groups get purer.** Precision rises in every case scored against cause
  codes: from 0.65 to 0.80 on Q3 and from 0.80 to 0.89 on Q5. On Q3, one of the
  three large groups that held more than one mistake gets split by mistake.
- **F1 only improves on Q3 against cause codes.** Elsewhere the added tests
  also split submissions the labels count as one mistake, and the lost recall
  outweighs the gain. Against the original labels, no method beats the
  autograder's grouping, partly because `crash` is a single label there.
- **The model's inputs aren't what drives the score.** Random inputs alone
  match the full engine on both assignments. The model proposed one of Q3's
  three chosen tests, including the `remove_extras([0])` split above.
- **Drafted feedback holds up.** One rater checked 30 drafts (every drafted
  mistake in Q3 and Q5, plus Q4's seven largest) against the code and labels:
  21 correct, 9 partly right, none wrong.

The labels and ratings come from one person, so treat differences of a few
hundredths as noise. The site's Evaluation page for
[Q3](https://diagnoscope-slay.vercel.app/q/3/evidence/evaluation) and
[Q5](https://diagnoscope-slay.vercel.app/q/5/evidence/evaluation) has every score,
including precision, recall and adjusted Rand index.

**Cost.** Run with nothing cached, from tests to drafted feedback, Q4 cost
$0.23 in Gemini calls at list prices and took 8 minutes; Q5 cost $0.02 and took
5 minutes, almost all of it waiting on the API. Q3's cost, estimated from its
cached replies, is $0.42. Rerunning from the committed cache takes seconds and
makes no calls.

## Run it on your own class

You need Python 3.11 or newer, Git and Docker. A Gemini API key from
[Google AI Studio](https://aistudio.google.com/apikey) is optional.

```bash
git clone https://github.com/AdityaChauhanX07/diagnoscope
cd diagnoscope
python -m venv .venv
source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -e .
```

Put one assignment in a folder:

```
my-class/
  task.md        the title on the first line, then the task as students saw it
  reference.py   a working solution
  tests.txt      the course's tests, one call per line, e.g. top_k([3, 1, 2], 2)
  submissions/   one .py file per student, named by whatever id you use
  rules.py       optional: valid(*args) says whether an input is fair to test with
```

Then run it:

```bash
export GEMINI_API_KEY=your-key
python scripts/run_class.py my-class
```

Open the site, go to **Your assignment** and open `my-class/diagnoscope.json`.
The file is read in your browser and kept there with your approvals.

To try this without a class of your own, write one of the dataset's
assignments out as a class folder:

```bash
python scripts/download_data.py
python scripts/make_example_class.py 5 examples/top-k
python scripts/run_class.py examples/top-k
```

**What leaves your computer.** Student code runs only on your machine, in a
Docker container with no network access and with memory, process and time
limits. With a key, Gemini receives the task, the reference solution, the test
results and up to six submissions per large group, under neutral names and
with comments removed.
With `--no-llm` nothing is sent: submissions are still grouped and split with
random and mutated inputs, but no group gets drafted feedback. For a small
class, lower the smallest group size the engine works on with
`--min-group 4`.

## Reproduce the results

Gemini replies are cached in `cache/llm/` and committed, so every step below
reruns without an API key and gives the same output.

```bash
pip install -e ".[dev]"
python scripts/download_data.py          # Refactory dataset, pinned by hash, into data/

python scripts/run_baseline.py 3 5       # groups from the original tests alone
python scripts/run_engine.py 3 4 5       # add tests: results/q<N>/full/
python scripts/run_engine.py 3 --sources random --random-per-group 20 --name random-only
python scripts/run_engine.py 5 --sources random --name random-only
python scripts/run_engine.py 3 5 --sources llm --name llm-only
python scripts/run_patterns.py 3 4 5     # titles, causes and feedback drafts
python scripts/run_eval.py 3 5           # scores: results/eval/q<N>.json
python scripts/export_site.py 3 4 5      # JSON for the site: web/public/data/
```

Student code runs in the sandbox container. The first run builds its image from
the [`Dockerfile`](Dockerfile); [`scripts/sandbox.sh`](scripts/sandbox.sh) runs
any script fully inside it. Add `--local` to a script to run student code in a
child process with CPU, memory and time limits instead.

The other scripts are how the evaluation data was made: `sample_for_labels.py`
draws the blind sample, `label.py` and `rate_hints.py` are the labeling and
rating tools, and `measure_costs.py` records the cost figures in
`results/costs.json`.

## How it's built

- **Engine** (`diagnoscope/`, Python): parses and validates candidate inputs as
  single literal calls, runs submissions through a cached runner, records each
  one's behaviour as a value, an exception type, a timeout, a crash or a load
  error, and greedily selects tests by how many same-behaving pairs they separate.
  Pydantic schemas constrain every Gemini reply.
- **Sandbox**: Docker with `--network none`, a read-only root filesystem, a
  memory cap and a process cap.
- **Model**: Gemini through its OpenAI-compatible API. `gemini-3.5-flash`
  proposes inputs; `gemini-3.5-flash-lite` drafts titles, causes and feedback.
- **Site** (`web/`): React, TypeScript and Vite, deployed as a static site on
  Vercel. It reads exported JSON and needs no server or key. Your own results
  stay in the browser's IndexedDB.
- **Tests**: 155 Python tests (`pytest`) and the site's unit tests (`vitest`).

```
diagnoscope/   engine, runner, sandbox client, Gemini client, evaluation
scripts/       command-line entry points listed above
tests/         Python tests
eval/          taxonomy, hand labels, cause codes and hint ratings
results/       saved engine runs, scores and cost measurements
cache/llm/     committed Gemini replies
web/           the review site
```

## Development

```bash
pip install -e ".[dev]"
pytest
ruff check . && ruff format --check .

cd web
npm ci
npm run dev        # http://localhost:5173
npm test
npm run lint
npm run build
```

Vercel builds `web/` on every push to `main`.

## Limitations

- Some different bugs can't be told apart by any input. Two submissions that
  both return their input unchanged look the same however they got there.
- It handles single Python functions with plain inputs. Programs that read
  files, print or keep state between calls need a different harness.
- The evaluation covers two assignments and one rater.
- Gemini's rate limits cap how many calls a run can make.

## Data and license

The student programs come from the
[Refactory dataset](https://github.com/githubhuyang/refactory): 1,783 buggy and
2,442 correct Python submissions to five introductory assignments. It is
LGPL-3.0 and isn't redistributed here; `scripts/download_data.py` fetches it.
The site shows excerpts of it under the same license.

> Yang Hu, Umair Z. Ahmed, Sergey Mechtaev, Ben Leong, Abhik Roychoudhury.
> Re-factoring based Program Repair applied to Programming Assignments.
> ASE 2019.

Diagnoscope's own code is MIT licensed; see [`LICENSE`](LICENSE).
