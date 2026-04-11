"""pine2mq5 — Conversor de Pine Script v5 a MQL5.

Usa lexer, parser y ast_nodes de tools.pine_lib (infraestructura compartida).
Solo aporta un nuevo backend de generación de código MQL5.
"""

from .cli import convert, main

__all__ = ["convert", "main"]
