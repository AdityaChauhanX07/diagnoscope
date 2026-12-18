"""Fetch the Refactory dataset (Hu et al., ASE 2019) into data/.

The archive is pinned by hash so every run works on the same 4,225 programs.
The data is LGPL-3.0 and stays out of git.
"""

import argparse
import hashlib
import io
import shutil
import sys
import urllib.request
import zipfile
from pathlib import Path

URL = "https://raw.githubusercontent.com/githubhuyang/refactory/master/data.zip"
SHA256 = "83ad73f288a372583e7a19d090ae133bf126d967534bae68bdf403f9a2cc80d7"

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--dest", type=Path, default=Path(__file__).resolve().parents[1] / "data")
parser.add_argument("--force", action="store_true", help="replace an existing copy")
args = parser.parse_args()

if (args.dest / "question_1").exists():
    if not args.force:
        sys.exit(f"{args.dest} already holds the dataset (use --force to replace it)")
    shutil.rmtree(args.dest)

print(f"fetching {URL}")
with urllib.request.urlopen(URL, timeout=120) as resp:
    blob = resp.read()

digest = hashlib.sha256(blob).hexdigest()
if digest != SHA256:
    sys.exit(f"checksum mismatch: got {digest}, expected {SHA256}")

# Members look like data/question_3/ans/input_001.txt; drop the leading data/
# so --dest can point anywhere.
count = 0
with zipfile.ZipFile(io.BytesIO(blob)) as zf:
    for info in zf.infolist():
        parts = Path(info.filename).parts
        if info.is_dir() or parts[0] != "data":
            continue
        target = args.dest.joinpath(*parts[1:])
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(zf.read(info))
        count += 1

print(f"{count} files written to {args.dest}")
