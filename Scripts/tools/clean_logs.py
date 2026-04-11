"""Clean backtest log directories."""
import shutil, sys
from pathlib import Path

LOGS = Path(__file__).resolve().parent.parent / "Logs"

TARGETS = {
    "Etoro": LOGS / "Etoro" / "backtest",
    "TradingView": LOGS / "TradingView" / "backtest",
    "MetaTrader5": LOGS / "MetaTrader5" / "backtest",
}

def clean(name: str, path: Path) -> None:
    count = 0
    if path.exists():
        for child in path.iterdir():
            if child.is_dir():
                shutil.rmtree(child)
                count += 1
    print(f"  {name}: {count} carpetas eliminadas")

target = sys.argv[1] if len(sys.argv) > 1 else "All"

print(f"Limpiando logs: {target}\n")
if target == "All":
    for name, path in TARGETS.items():
        clean(name, path)
elif target in TARGETS:
    clean(target, TARGETS[target])
else:
    print(f"Target desconocido: {target}")

print("\nDone.")
