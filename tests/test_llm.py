import json

import httpx
import pytest
from pydantic import BaseModel

from diagnoscope import llm


class Pair(BaseModel):
    a: int
    b: int


@pytest.fixture
def fake_api(monkeypatch, tmp_path):
    monkeypatch.setattr(llm, "CACHE_DIR", tmp_path)
    monkeypatch.setenv("GEMINI_API_KEY", "test")
    replies, sent = [], []

    def post(url, json, headers, timeout):
        sent.append(json)
        status, text = replies.pop(0)
        if status != 200:
            return httpx.Response(status, text=text)
        return httpx.Response(status, json={"choices": [{"message": {"content": text}}]})

    monkeypatch.setattr(llm.httpx, "post", post)
    monkeypatch.setattr(llm.time, "sleep", lambda s: None)
    return replies, sent


def test_valid_reply_is_parsed_and_cached(fake_api):
    replies, sent = fake_api
    replies.append((200, '{"a": 1, "b": 2}'))
    assert llm.ask("p", Pair) == Pair(a=1, b=2)
    assert llm.ask("p", Pair) == Pair(a=1, b=2)
    assert len(sent) == 1


def test_invalid_reply_gets_one_retry_with_the_error(fake_api):
    replies, sent = fake_api
    replies += [(200, '{"a": "x"}'), (200, '{"a": 3, "b": 4}')]
    assert llm.ask("p", Pair) == Pair(a=3, b=4)
    assert "invalid" in sent[1]["messages"][-1]["content"]


def test_two_invalid_replies_are_dropped(fake_api):
    replies, _ = fake_api
    replies += [(200, "nope"), (200, "{}")]
    with pytest.raises(llm.LLMError):
        llm.ask("p", Pair)


def test_overload_is_retried(fake_api):
    replies, sent = fake_api
    replies += [(503, ""), (429, ""), (200, '{"a": 5, "b": 6}')]
    assert llm.ask("p", Pair) == Pair(a=5, b=6)
    assert len(sent) == 3


def test_rate_limit_waits_as_long_as_the_server_asks(fake_api, monkeypatch):
    replies, _ = fake_api
    waits = []
    monkeypatch.setattr(llm.time, "sleep", waits.append)
    quota = "Quota exceeded for metric ... Please retry in 37.2s."
    replies += [(429, quota), (503, "overloaded"), (200, '{"a": 1, "b": 1}')]
    llm.ask("p", Pair)
    assert waits == [pytest.approx(38.2), 20]


def test_daily_quota_fails_without_waiting(fake_api, monkeypatch):
    replies, sent = fake_api
    waits = []
    monkeypatch.setattr(llm.time, "sleep", waits.append)
    replies.append((429, '{"retryDelay": "79952s"}'))
    with pytest.raises(llm.LLMError, match="429"):
        llm.ask("p", Pair)
    assert len(sent) == 1 and waits == []


def test_missing_key(monkeypatch, tmp_path):
    monkeypatch.setattr(llm, "CACHE_DIR", tmp_path)
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    with pytest.raises(llm.LLMError, match="GEMINI_API_KEY"):
        llm.ask("p", Pair)


def test_call_log_records_live_and_cached_calls(fake_api, monkeypatch, tmp_path):
    replies, _ = fake_api
    log = tmp_path / "calls.jsonl"
    monkeypatch.setattr(llm, "CALL_LOG", str(log))
    replies.append((200, '{"a": 1, "b": 2}'))
    llm.ask("prompt", Pair)
    llm.ask("prompt", Pair)
    live, cached = [json.loads(line) for line in log.read_text().splitlines()]
    assert (live["cached"], cached["cached"]) == (False, True)
    assert live["prompt_chars"] == cached["prompt_chars"] == len("prompt")
    assert live["usage"] == [{}] and live["seconds"] >= 0
