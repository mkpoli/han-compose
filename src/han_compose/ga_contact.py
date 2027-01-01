"""Provisional GA-IDS [@…] operator modifier parser and contact IR.

Grammar:
    Operator    ::= IDC BaiModifier? GAModifier?
    GAModifier  ::= "[@" Flag ("," Flag)* "]"
    ContactFlag ::= "c" | "c0" | "ct" | "cb" | "cl" | "cr"
                  | "c:" [01?]+
                  | "c:" Index "-" Index
"""

from __future__ import annotations

from dataclasses import dataclass
import re

CONTACT_FLAG = re.compile(
    r"^(?:c0|ct|cb|cl|cr|c|c:[01?]+(?:/[01?]+)*|c:(?:0|[1-9][0-9]*)-(?:0|[1-9][0-9]*))$"
)
PAIR_RE = re.compile(r"^(0|[1-9][0-9]*)-(0|[1-9][0-9]*)$")
GA_MODIFIER_MAX = 64


@dataclass(frozen=True)
class ContactSides:
    top: bool | None = None
    bottom: bool | None = None
    left: bool | None = None
    right: bool | None = None


@dataclass(frozen=True)
class ContactSpec:
    raw: str
    flags: tuple[str, ...]
    sides: ContactSides
    vector: str | None = None
    boundaries: tuple[str, ...] = ()
    pairs: tuple[tuple[int, int], ...] = ()


def is_ga_modifier(text: str) -> bool:
    """Whether `text` (without `[@` and `]`) is a valid GA-IDS modifier body."""
    if not text or len(text) > GA_MODIFIER_MAX:
        return False
    flags = text.split(",")
    return bool(flags) and all(CONTACT_FLAG.fullmatch(flag) for flag in flags)


def ga_modifier_at(chars: list[str] | str, at: int) -> str:
    """The GA-IDS `[@…]` modifier body at `chars[at]` (without `[@` and `]`), or ''."""
    if at + 2 >= len(chars) or chars[at] != "[" or chars[at + 1] != "@":
        return ""
    limit = min(len(chars), at + GA_MODIFIER_MAX + 3)
    close = -1
    for i in range(at + 2, limit):
        if chars[i] == "]":
            close = i
            break
    if close < 0:
        return ""
    body = "".join(chars[at + 2:close]) if isinstance(chars, list) else chars[at + 2:close]
    return body if is_ga_modifier(body) else ""


def parse_contact_modifier(ga: str | None) -> ContactSpec | None:
    """Parse a GA-IDS modifier body into a structured ContactSpec, or None."""
    if not ga or not is_ga_modifier(ga):
        return None
    flags = tuple(ga.split(","))
    has_closed_side = any(f in ("ct", "cb", "cl", "cr") for f in flags)
    top: bool | None = False if has_closed_side else None
    bottom: bool | None = False if has_closed_side else None
    left: bool | None = False if has_closed_side else None
    right: bool | None = False if has_closed_side else None
    vector: str | None = None
    boundaries: tuple[str, ...] = ()
    pairs: list[tuple[int, int]] = []

    for flag in flags:
        if flag == "c":
            top = bottom = left = right = True
        elif flag == "c0":
            top = bottom = left = right = False
        elif flag == "ct":
            top = True
        elif flag == "cb":
            bottom = True
        elif flag == "cl":
            left = True
        elif flag == "cr":
            right = True
        elif flag.startswith("c:"):
            rest = flag[2:]
            m = PAIR_RE.fullmatch(rest)
            if m:
                pairs.append((int(m.group(1)), int(m.group(2))))
            else:
                vector = rest
                boundaries = tuple(rest.split("/"))
                if len(boundaries) == 1 and len(rest) == 4:
                    decode = lambda ch: True if ch == "1" else False if ch == "0" else None
                    top, right, bottom, left = (
                        decode(rest[0]),
                        decode(rest[1]),
                        decode(rest[2]),
                        decode(rest[3]),
                    )

    return ContactSpec(
        raw=ga,
        flags=flags,
        sides=ContactSides(top=top, bottom=bottom, left=left, right=right),
        vector=vector,
        boundaries=boundaries,
        pairs=tuple(pairs),
    )
