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
        payload = {"choices": [{"message": {"content": text}}]}
        return httpx.Response(status, json=payload)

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


def test_missing_key(monkeypatch, tmp_path):
    monkeypatch.setattr(llm, "CACHE_DIR", tmp_path)
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    with pytest.raises(llm.LLMError, match="GEMINI_API_KEY"):
        llm.ask("p", Pair)
