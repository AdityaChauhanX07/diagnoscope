"""Draw the blind labeling sample and the taxonomy programs.

50 buggy attempts from question 3 and 40 from question 5 get hand labels.
Another 10 per question, disjoint from those, are the only programs read while
drafting eval/taxonomy.md. Seeded, so rerunning gives the same file.
"""

import random
from pathlib import Path

import pandas as pd

from diagnoscope.dataset import load_programs

SEED = 42
SIZES = {3: 50, 5: 40}
TAXONOMY_SIZE = 10

out = Path(__file__).resolve().parents[1] / "eval" / "sample.csv"
progs = load_programs(SIZES)
rows = []
for q, n in SIZES.items():
    ids = sorted(progs.loc[(progs.question == q) & (progs.kind == "wrong"), "program_id"])
    picked = random.Random(SEED).sample(ids, n + TAXONOMY_SIZE)
    rows += [(q, pid, "label") for pid in sorted(picked[:n])]
    rows += [(q, pid, "taxonomy") for pid in sorted(picked[n:])]

out.parent.mkdir(exist_ok=True)
pd.DataFrame(rows, columns=["question", "program_id", "purpose"]).to_csv(out, index=False)
print(f"wrote {len(rows)} rows to {out}")
