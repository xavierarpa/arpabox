"""Helpers visuales: banner, tablas, indicadores."""

from __future__ import annotations

from rich.console import Console
from rich.panel import Panel
from rich.table import Table
from rich.text import Text

console = Console()


def banner() -> None:
    """Banner principal de ArpaBox."""
    title = Text("A R P A B O X", style="bold cyan")
    console.print(Panel(title, border_style="cyan", expand=False))
    console.print()


def summary_table(params: dict[str, str], title: str = "Resumen") -> None:
    """Tabla clave→valor para confirmar parámetros antes de ejecutar."""
    table = Table(title=title, show_header=False, border_style="dim")
    table.add_column("Parámetro", style="bold")
    table.add_column("Valor", style="green")
    for k, v in params.items():
        table.add_row(k, str(v))
    console.print(table)
    console.print()


def success(msg: str) -> None:
    console.print(f"[bold green]✔[/] {msg}")


def error(msg: str) -> None:
    console.print(f"[bold red]✘[/] {msg}")


def info(msg: str) -> None:
    console.print(f"[dim]→[/] {msg}")
