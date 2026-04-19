"""pine2js — Pine Script v5 to JavaScript converter.

Uses lexer, parser and ast_nodes from pine_lib (shared infrastructure).
Produces a CJS JavaScript module suitable for browser evaluation.
"""

from .cli import convert, main

__all__ = ["convert", "main"]
