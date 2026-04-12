"""pine_lib — Shared parsing infrastructure for Pine Script v5.

Contains lexer, parser, AST and settings extraction.
Used by pine2py, pine2mq5 and pines2pine.
"""

from .ast_nodes import *  # noqa: F401,F403
from .lexer import TT, Token, tokenize
from .parser import Parser, ParseError, parse
from .settings import extract_settings, save_settings
from .strip import strip_pine
