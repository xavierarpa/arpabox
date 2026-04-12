"""pines2pine — Pine Script SubIndicator Merger.

Takes multiple .pine files (isolated SubIndicators) and merges them
into a single unified indicator, applying prefixes to avoid name
conflicts and deduplicating shared symbols (constants, functions).
"""

from .cli import merge, main

__all__ = ["merge", "main"]
