"""Gemini client with typed replies and an on-disk cache.

Talks to Gemini through Google's OpenAI-compatible endpoint, which takes the
API key as a Bearer token. Every reply must validate against a Pydantic model;
a reply that doesn't gets one retry with the validation error, and is then
dropped rather than patched.

Replies are cached by a hash of model, prompt and schema. The cache is
committed, so a rerun of the engine is free and gives the same answers. Prompts
are not stored, since they contain dataset code. Live replies also keep the
token usage Gemini reports and how long the call took.

DIAGNOSCOPE_CACHE points the cache somewhere else, for a cold run.
DIAGNOSCOPE_CALL_LOG names a file that gets one JSON line per ask(), cached or
not, for counting calls and tokens.
"""

import hashlib
import json
import os
import re
import time
from pathlib import Path
from typing import TypeVar

import httpx
from pydantic import BaseModel, ValidationError

BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai"
MODEL = os.environ.get("DIAGNOSCOPE_MODEL", "gemini-3.5-flash")
CACHE_DIR = Path(
    os.environ.get("DIAGNOSCOPE_CACHE") or Path(__file__).resolve().parents[1] / "cache" / "llm"
)
CALL_LOG = os.environ.get("DIAGNOSCOPE_CALL_LOG")

# Gemini answers 503 under load and 429 on free-tier rate limits; both pass.
RETRY_STATUS = {429, 500, 502, 503, 504}
# A 429 says how long the quota window has left, as "Please retry in 37.2s."
# and as a RetryInfo detail.
RETRY_HINT = re.compile(r'retry in ([\d.]+)s|"retryDelay": ?"(\d+)s"')
MAX_WAIT = 120

T = TypeVar("T", bound=BaseModel)


class LLMError(RuntimeError):
    pass


def _post(messages, schema: type[BaseModel], model: str) -> tuple[str, dict]:
    key = os.environ.get("GEMINI_API_KEY")
    if not key:
        raise LLMError("GEMINI_API_KEY is not set")
    body = {
        "model": model,
        "messages": messages,
        "response_format": {
            "type": "json_schema",
            "json_schema": {"name": schema.__name__, "schema": schema.model_json_schema()},
        },
    }
    resp = None
    for attempt in range(8):
        try:
            resp = httpx.post(
                f"{BASE_URL}/chat/completions",
                json=body,
                headers={"Authorization": f"Bearer {key}"},
                timeout=300,
            )
        except httpx.TransportError:
            resp = None
        if resp is not None and resp.status_code not in RETRY_STATUS:
            break
        hint = RETRY_HINT.search(resp.text) if resp is not None else None
        if hint:
            wait = float(hint.group(1) or hint.group(2)) + 1
            if wait > MAX_WAIT:
                break  # a daily quota; waiting won't help this run
        else:
            wait = min(MAX_WAIT, 10 * 2**attempt)
        time.sleep(wait)
    if resp is None:
        raise LLMError(f"{model} could not be reached")
    if resp.status_code != 200:
        raise LLMError(f"{model} returned {resp.status_code}: {' '.join(resp.text.split())[:800]}")
    body = resp.json()
    return body["choices"][0]["message"]["content"], body.get("usage", {})


def _log(**entry):
    if CALL_LOG:
        with open(CALL_LOG, "a") as f:
            f.write(json.dumps(entry) + "\n")


def ask(prompt: str, schema: type[T], model: str = MODEL) -> T:
    schema_json = json.dumps(schema.model_json_schema(), sort_keys=True)
    digest = hashlib.sha256(f"{model}\n{schema_json}\n{prompt}".encode()).hexdigest()
    path = CACHE_DIR / f"{digest[:24]}.json"
    sizes = {"model": model, "schema": schema.__name__, "prompt_chars": len(prompt)}
    if path.exists():
        text = json.loads(path.read_text())["reply"]
        _log(**sizes, reply_chars=len(text), cached=True)
        return schema.model_validate_json(text)

    messages = [{"role": "user", "content": prompt}]
    usage, start = [], time.perf_counter()
    for _ in range(2):
        text, used = _post(messages, schema, model)
        usage.append(used)
        try:
            reply = schema.model_validate_json(text)
        except ValidationError as exc:
            messages += [
                {"role": "assistant", "content": text},
                {"role": "user", "content": f"That reply is invalid:\n{exc}\nAnswer again."},
            ]
            continue
        seconds = round(time.perf_counter() - start, 2)
        CACHE_DIR.mkdir(parents=True, exist_ok=True)
        record = {"model": model, "schema": schema.__name__, "reply": text}
        path.write_text(json.dumps(record | {"usage": usage, "seconds": seconds}, indent=1))
        _log(**sizes, reply_chars=len(text), cached=False, usage=usage, seconds=seconds)
        return reply
    raise LLMError(f"{schema.__name__} reply failed validation twice")
