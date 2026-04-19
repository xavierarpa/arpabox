"""pines2pine — Pine Script SubIndicator Merger.

Takes multiple .pine files (isolated SubIndicators) and merges them
into a single unified indicator, applying prefixes to avoid name
conflicts and deduplicating shared symbols (constants, functions).

Supports two modes:
  - Manifest mode: provide a manifest.json with engine configs
  - Auto mode: provide .pine files directly, auto-detect everything
"""

from .cli import merge, generate_manifest, list_engines, main

__all__ = ["merge", "generate_manifest", "list_engines", "main"]
