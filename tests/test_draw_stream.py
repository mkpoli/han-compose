"""Unit test for compose_ids.py draw-stream JSONL streaming command."""
from __future__ import annotations

import io
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

import compose_ids


class _FakeComposer:
    def __init__(self):
        self.exclude = set()
        self.calls = []

    def compose(self, seq: str):
        self.calls.append((seq, frozenset(self.exclude)))
        if seq == "BAD":
            raise ValueError("cannot draw")
        return seq


def test_draw_stream_reuses_single_composer_and_handles_errors(monkeypatch):
    fake = _FakeComposer()
    created = {"n": 0}

    def _make_composer(style: str):
        created["n"] += 1
        return fake

    monkeypatch.setattr(compose_ids, "_composer", _make_composer)
    monkeypatch.setattr(compose_ids.compose, "svg", lambda parts: f"<svg>{parts}</svg>")

    stdin = io.StringIO(
        json.dumps({"sequence": "⿰木口"}) + "\n"
        + "\n"
        + json.dumps({"sequence": "BAD", "exclude": ["木"]}) + "\n"
        + json.dumps({"sequence": "⿱日木"}) + "\n"
    )
    stdout = io.StringIO()
    stderr = io.StringIO()
    monkeypatch.setattr(sys, "stdin", stdin)
    monkeypatch.setattr(sys, "stdout", stdout)
    monkeypatch.setattr(sys, "stderr", stderr)

    compose_ids.draw_stream(style="serif")

    assert created["n"] == 1
    lines = [json.loads(line) for line in stdout.getvalue().splitlines() if line.strip()]
    assert lines == [
        {"sequence": "⿰木口", "svg": "<svg>⿰木口</svg>"},
        {"sequence": "BAD", "svg": None},
        {"sequence": "⿱日木", "svg": "<svg>⿱日木</svg>"},
    ]
    assert fake.exclude == set()
    assert "BAD: cannot draw" in stderr.getvalue()
