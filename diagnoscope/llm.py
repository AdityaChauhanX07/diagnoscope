"""Gemini client with typed replies and an on-disk cache.

Talks to Gemini through Google's OpenAI-compatible endpoint, which takes the
API key as a Bearer token. Every reply must validate against a Pydantic model;
a reply that doesn't gets one retry with the validation error, and is then
dropped rather than patched.

Replies are cached by a hash of model, prompt and schema. The cache is
committed, so a rerun of the engine is free and gives the same answers. Prompts
are not stored, since they contain dataset code.
"""

import hashlib
import json
import os
import time
from pathlib import Path
from typing import TypeVar

import httpx
from pydantic import BaseModel, ValidationError

BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai"
MODEL = os.environ.get("DIAGNOSCOPE_MODEL", "gemini-3.5-flash")
CACHE_DIR = Path(__file__).resolve().parents[1] / "cache" / "llm"

# Gemini answers 503 under load and 429 on free-tier rate limits; both pass.
RETRY_STATUS = {429, 500, 502, 503, 504}

T = TypeVar("T", bound=BaseModel)


class LLMError(RuntimeError):
    pass


def _post(messages, schema: type[BaseModel], model: str) -> str:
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
    for attempt in range(6):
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
        time.sleep(min(90, 10 * 2**attempt))
    if resp is None:
        raise LLMError(f"{model} could not be reached")
    if resp.status_code != 200:
        raise LLMError(f"{model} returned {resp.status_code}: {resp.text[:300]}")
    return resp.json()["choices"][0]["message"]["content"]


def ask(prompt: str, schema: type[T], model: str = MODEL) -> T:
    schema_json = json.dumps(schema.model_json_schema(), sort_keys=True)
    digest = hashlib.sha256(f"{model}\n{schema_json}\n{prompt}".encode()).hexdigest()
    path = CACHE_DIR / f"{digest[:24]}.json"
    if path.exists():
        return schema.model_validate_json(json.loads(path.read_text())["reply"])

    messages = [{"role": "user", "content": prompt}]
    for _ in range(2):
        text = _post(messages, schema, model)
        try:
            reply = schema.model_validate_json(text)
        except ValidationError as exc:
            messages += [
                {"role": "assistant", "content": text},
                {"role": "user", "content": f"That reply is invalid:\n{exc}\nAnswer again."},
            ]
            continue
        CACHE_DIR.mkdir(parents=True, exist_ok=True)
        record = {"model": model, "schema": schema.__name__, "reply": text}
        path.write_text(json.dumps(record, indent=1))
        return reply
    raise LLMError(f"{schema.__name__} reply failed validation twice")
