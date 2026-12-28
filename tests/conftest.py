"""With `HAN_COMPOSE_OFFLINE` set, a test that would download a font or a table is skipped."""

import os

import httpx
import pytest


def pytest_configure(config):
    if os.environ.get("HAN_COMPOSE_OFFLINE"):
        httpx.get = lambda url, **_: pytest.skip(f"needs a download: {url}")
