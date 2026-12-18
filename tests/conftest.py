import pytest

from diagnoscope.dataset import DATA_DIR

needs_data = pytest.mark.skipif(
    not (DATA_DIR / "question_1").exists(), reason="dataset missing; run scripts/download_data.py"
)
