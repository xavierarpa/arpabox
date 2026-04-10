"""pines2pine — Fusionador de SubIndicadores Pine Script.

Toma múltiples archivos .pine (SubIndicadores aislados) y los fusiona
en un único indicador unificado, aplicando prefijos para evitar conflictos
de nombres y deduplicando símbolos compartidos (constantes, funciones).
"""

from .cli import merge, main

__all__ = ["merge", "main"]
