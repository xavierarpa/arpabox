"""Strip — removes comments, blank lines, and trailing whitespace from Pine Script.

Reduces character count so the script can be pasted into TradingView
without hitting the plan's character limit.

Modes:
  - comments:  remove all // comments (keeps //@version and //@ annotations)
  - blanks:    collapse consecutive blank lines into one
  - full:      comments + blanks + trailing whitespace (default)

Usage as module:
    from pine_lib.strip import strip_pine
    clean = strip_pine(source, mode="full")

Usage as CLI:
    python -m pine_lib.strip input.pine [-o output.pine] [--mode full]
"""

from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path


def strip_comments(source: str) -> str:
    """Remove // comments, preserving //@annotations and strings."""
    lines: list[str] = []
    for line in source.splitlines():
        lines.append(_strip_line_comment(line))
    return "\n".join(lines)


def strip_blanks(source: str) -> str:
    """Collapse runs of blank lines into a single blank line."""
    return re.sub(r"\n{3,}", "\n\n", source)


def strip_trailing(source: str) -> str:
    """Remove trailing whitespace from every line."""
    return "\n".join(line.rstrip() for line in source.splitlines())


def strip_pine(source: str, *, mode: str = "full") -> str:
    """Strip a Pine Script source according to *mode*.

    Modes:
        comments — remove comments only
        blanks   — collapse blank lines only
        full     — comments + blanks + trailing whitespace
    """
    if mode in ("comments", "full"):
        source = strip_comments(source)
    if mode in ("blanks", "full"):
        source = strip_blanks(source)
    if mode == "full":
        source = strip_trailing(source)
    # Ensure single trailing newline
    return source.strip("\n") + "\n"


# ─── Internals ───────────────────────────────────────────────────────────────

# Matches annotation comments: //@version, //@description, //@variable etc.
_RE_ANNOTATION = re.compile(r"^\s*//\s*@")

# Box-drawing and section separators that are pure decoration
_RE_DECORATIVE = re.compile(
    r"^\s*//"
    r"\s*[═─╔╗╚╝║╠╣╬▸▹●◆■□▲▼└┘┌┐├┤┬┴┼│─]"
)


def _strip_line_comment(line: str) -> str:
    """Remove comment from a single line, preserving annotations and strings.

    Rules:
    1. Lines that are ONLY a comment (no code) → empty string.
    2. //@... annotations → kept as-is.
    3. Inline comments after code → code kept, comment removed.
    4. // inside strings → preserved.
    """
    stripped = line.lstrip()

    # Keep annotations (//@version=5, //@description, etc.)
    if _RE_ANNOTATION.match(line):
        return line

    # Pure comment line (no code before //)
    if stripped.startswith("//"):
        return ""

    # Find // outside of strings
    pos = _find_comment_start(line)
    if pos >= 0:
        return line[:pos]

    return line


def _find_comment_start(line: str) -> int:
    """Return index of // that starts a comment, or -1 if none.

    Skips // inside single-quoted and double-quoted strings.
    """
    i = 0
    n = len(line)
    while i < n - 1:
        ch = line[i]
        # Skip string literals
        if ch in ("'", '"'):
            quote = ch
            i += 1
            while i < n:
                if line[i] == "\\" and i + 1 < n:
                    i += 2
                    continue
                if line[i] == quote:
                    break
                i += 1
            i += 1
            continue
        # Comment start
        if ch == "/" and line[i + 1] == "/":
            return i
        i += 1
    return -1


# ─── CLI ─────────────────────────────────────────────────────────────────────

def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(
        prog="pine_lib.strip",
        description="Strip comments and blanks from a Pine Script file.",
    )
    parser.add_argument("input", type=Path, help="Input .pine file")
    parser.add_argument("-o", "--output", type=Path, default=None,
                        help="Output file (default: <input>_stripped.pine)")
    parser.add_argument("--mode", choices=("comments", "blanks", "full"),
                        default="full", help="Strip mode (default: full)")
    parser.add_argument("--stats", action="store_true",
                        help="Print before/after character counts")
    args = parser.parse_args(argv)

    source = args.input.read_text(encoding="utf-8")
    result = strip_pine(source, mode=args.mode)

    out_path: Path = args.output or args.input.with_stem(args.input.stem + "_stripped")
    out_path.write_text(result, encoding="utf-8")

    if args.stats:
        before = len(source)
        after = len(result)
        saved = before - after
        pct = (saved / before * 100) if before else 0
        print(f"Before: {before:>8,} chars  ({_count_lines(source)} lines)")
        print(f"After:  {after:>8,} chars  ({_count_lines(result)} lines)")
        print(f"Saved:  {saved:>8,} chars  ({pct:.1f}%)")


def _count_lines(s: str) -> int:
    return s.count("\n") + (1 if s and not s.endswith("\n") else 0)


if __name__ == "__main__":
    main()
