"""The Gemini adapter, with HTTP replaced by a mock transport. No network, no real key."""

import json

import httpx
import pytest
from google import genai

from app import llm

GOOD = {
    "room_number": "101",
    "items": [{"kind": "task", "text": "Bring extra towels", "quote": "extra towels"}],
    "unclear": False,
    "unclear_reason": None,
}


@pytest.fixture
def gemini(monkeypatch):
    """Answer the next call with gemini.status and gemini.body; record what was sent."""

    class Fake:
        status = 200
        body: dict = {}
        sent: list[dict] = []

        def handler(self, request: httpx.Request) -> httpx.Response:
            self.sent.append(json.loads(request.content))
            return httpx.Response(self.status, json=self.body)

    fake = Fake()
    fake.sent = []
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.setattr(
        llm,
        "_client",
        lambda: genai.Client(
            http_options={
                "retry_options": {"attempts": 1},
                "httpx_client": httpx.Client(transport=httpx.MockTransport(fake.handler)),
            }
        ),
    )
    return fake


def completed(text: str) -> dict:
    return {
        "id": "int_1",
        "status": "completed",
        "model": llm.MODEL,
        "steps": [{"type": "model_output", "content": [{"type": "text", "text": text}]}],
    }


def test_a_completed_answer_becomes_a_parsed_suggestion(gemini):
    gemini.body = completed(json.dumps(GOOD))
    parsed = llm.parse_guest_request("extra towels please", "101")

    assert parsed.room_number == "101"
    assert parsed.items[0].quote == "extra towels"
    sent = gemini.sent[0]
    assert sent["response_format"]["mime_type"] == "application/json"
    assert "$ref" not in json.dumps(sent["response_format"]["schema"])
    assert sent["store"] is False
    assert "extra towels please" in sent["input"]


@pytest.mark.parametrize(
    "status, body, reason",
    [
        (429, {"error": {"code": 429, "message": "quota"}}, "didn't answer"),
        (200, completed("not json"), "expected format"),
        (200, completed(json.dumps({"items": "nope"})), "expected format"),
        (200, {"id": "i", "status": "failed", "model": "m", "steps": []}, "no usable answer"),
    ],
)
def test_failures_become_llm_errors(gemini, status, body, reason):
    gemini.status, gemini.body = status, body
    with pytest.raises(llm.LLMError, match=reason):
        llm.parse_guest_request("extra towels", "101")


def test_no_key_means_not_set_up(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.delenv("GOOGLE_API_KEY", raising=False)
    with pytest.raises(llm.LLMError, match="isn't set up"):
        llm.parse_guest_request("extra towels", "101")


def test_client_is_kept_alive(monkeypatch):
    # A throwaway genai.Client is garbage-collected mid-call and closes its HTTP
    # connection ("client has been closed"), so the module keeps one for the process.
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    llm._client.cache_clear()
    try:
        assert llm._client() is llm._client()
    finally:
        llm._client.cache_clear()
