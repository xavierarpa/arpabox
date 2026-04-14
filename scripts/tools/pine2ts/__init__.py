"""pine2ts — Pine Script v5 to TypeScript converter.

Uses lexer, parser and ast_nodes from pine_lib (shared infrastructure).
Provides a TypeScript code generation backend suitable for Angular frontends.
"""

from .cli import convert, main

__all__ = ["convert", "main"]
