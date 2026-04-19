"""pine2mq5 — Pine Script v5 to MQL5 converter.

Uses lexer, parser and ast_nodes from pine_lib (shared infrastructure).
Only provides a new MQL5 code generation backend.
"""

from .cli import convert, main

__all__ = ["convert", "main"]
