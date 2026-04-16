"""Tool execution API — whitelisted commands only."""

import asyncio
import os
import re
import shutil
import subprocess
from functools import partial
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from ..core.config import get_settings

router = APIRouter(tags=["tools"])

# --- Whitelisted tools ---

TOOL_REGISTRY: dict[str, dict] = {
    "pine2py": {
        "label": "Pine → Python",
        "description": "Transpile Pine Script to Python",
        "command": ["-m", "pine2py", "convert"],
        "needs_file": True,
        "output_flag": "-o",
        "output_dir": "scripts/pines/py",
        "output_ext": ".py",
    },
    "pine2mq5": {
        "label": "Pine → MQL5",
        "description": "Transpile Pine Script to MQL5",
        "command": ["-m", "pine2mq5", "convert"],
        "needs_file": True,
        "output_flag": "-o",
        "output_dir": "scripts/pines/mq5",
        "output_ext": ".mq5",
        "needs_subfolder": True,
        "subfolder_choices": ["indicators", "experts"],
    },
    "pine2ts": {
        "label": "Pine → TypeScript",
        "description": "Transpile Pine Script to TypeScript for Angular",
        "command": ["-m", "pine2ts", "convert"],
        "needs_file": True,
        "output_flag": "-o",
        "output_dir": "scripts/pines/ts",
        "output_ext": ".ts",
    },
    "pine2js": {
        "label": "Pine → JavaScript",
        "description": "Transpile Pine Script to JavaScript for browser evaluation",
        "command": ["-m", "pine2js", "convert"],
        "needs_file": True,
        "output_flag": "-o",
        "output_dir": "scripts/pines/js",
        "output_ext": ".js",
    },
    "pines2pine": {
        "label": "Merge Pine Scripts",
        "description": "Merge sub-indicators into one .pine",
        "command": ["-m", "pines2pine", "merge"],
        "needs_files": True,
    },
    "deploy_mt5": {
        "label": "Deploy to MT5",
        "description": "Copy indicators and EAs to MetaTrader 5 terminal",
        "deploy": True,
    },
    "clean_logs": {
        "label": "Clean Logs",
        "description": "Remove old backtest log directories",
        "script": "scripts/tools/clean_logs.py",
        "needs_target": True,
    },
    "clean_caches": {
        "label": "Clean Caches",
        "description": "Clear candle data caches",
        "script": "scripts/tools/clean_caches.py",
        "needs_target": True,
    },
}

# Allowed targets for clean tools
CLEAN_LOG_TARGETS = {"All", "etoro", "tradingview", "metatrader5"}
CLEAN_CACHE_TARGETS = {"All", "etoro", "metatrader5"}

# Safe filename pattern — no path traversal
SAFE_FILENAME = re.compile(r"^[\w\-./]+\.pine$")


class ToolRunRequest(BaseModel):
    tool: str
    file: str | None = None
    files: list[str] | None = None
    output_file: str | None = None
    subfolder: str | None = None
    target: Literal["All", "etoro", "tradingview", "metatrader5"] | None = None


class ToolRunResponse(BaseModel):
    exit_code: int
    stdout: str
    stderr: str


@router.get("/tools")
async def list_tools() -> list[dict]:
    """List available tools."""
    return [
        {"id": tid, "label": t["label"], "description": t["description"]}
        for tid, t in TOOL_REGISTRY.items()
    ]


@router.get("/tools/pine-files")
async def list_pine_files() -> list[str]:
    """List .pine files available for transpilation."""
    settings = get_settings()
    pine_dir = settings.workspace_root / "scripts" / "pines" / "pine"
    if not pine_dir.is_dir():
        return []
    files: list[str] = []
    for f in sorted(pine_dir.rglob("*.pine")):
        files.append(str(f.relative_to(settings.workspace_root)).replace("\\", "/"))
    return files


class PineMergeFiles(BaseModel):
    sources: list[str]
    outputs: list[str]


@router.get("/tools/pine-merge-files", response_model=PineMergeFiles)
async def list_pine_merge_files() -> PineMergeFiles:
    """List source (subdirectory) and output (top-level) .pine files for merge."""
    settings = get_settings()
    pine_dir = settings.workspace_root / "scripts" / "pines" / "pine"
    if not pine_dir.is_dir():
        return PineMergeFiles(sources=[], outputs=[])
    sources: list[str] = []
    outputs: list[str] = []
    for f in sorted(pine_dir.rglob("*.pine")):
        rel = str(f.relative_to(settings.workspace_root)).replace("\\", "/")
        if f.parent == pine_dir:
            outputs.append(rel)
        else:
            sources.append(rel)
    return PineMergeFiles(sources=sources, outputs=outputs)


@router.post("/tools/run", response_model=ToolRunResponse)
async def run_tool(req: ToolRunRequest) -> ToolRunResponse:
    """Execute a whitelisted tool and return output."""
    if req.tool not in TOOL_REGISTRY:
        raise HTTPException(400, f"Unknown tool: {req.tool}")

    spec = TOOL_REGISTRY[req.tool]
    settings = get_settings()
    cwd = settings.workspace_root

    # --- Deploy (no subprocess) ---
    if spec.get("deploy"):
        return _deploy_mt5(settings)

    cmd: list[str] = ["python"]

    if "script" in spec:
        # Direct script execution (clean_logs, clean_caches)
        script_path = cwd / spec["script"]
        if not script_path.is_file():
            raise HTTPException(404, f"Script not found: {spec['script']}")
        cmd.append(str(script_path))

        if spec.get("needs_target"):
            target = req.target or "All"
            valid = CLEAN_LOG_TARGETS if req.tool == "clean_logs" else CLEAN_CACHE_TARGETS
            if target not in valid:
                raise HTTPException(400, f"Invalid target: {target}")
            cmd.append(target)
    else:
        # Module execution (pine2py, pine2mq5, pine2ts, pines2pine)
        cmd.extend(spec["command"])

        if spec.get("needs_files"):
            # Multi-file mode (pines2pine merge)
            if not req.files or len(req.files) < 2:
                raise HTTPException(400, "Merge requires at least 2 source files")
            if not req.output_file:
                raise HTTPException(400, "Merge requires an output_file")
            if not SAFE_FILENAME.match(req.output_file):
                raise HTTPException(400, "Invalid output filename")
            for f in req.files:
                if not SAFE_FILENAME.match(f):
                    raise HTTPException(400, f"Invalid filename: {f}")
                fp = cwd / f
                if not fp.is_file():
                    raise HTTPException(404, f"File not found: {f}")
                try:
                    fp.resolve().relative_to(cwd.resolve())
                except ValueError:
                    raise HTTPException(400, "Path traversal not allowed")
                cmd.append(str(fp))
            cmd.extend(["-o", req.output_file])

        elif spec.get("needs_file"):
            if not req.file:
                raise HTTPException(400, f"Tool '{req.tool}' requires a file parameter")
            if not SAFE_FILENAME.match(req.file):
                raise HTTPException(400, "Invalid filename")

            file_path = cwd / req.file
            if not file_path.is_file():
                raise HTTPException(404, f"File not found: {req.file}")

            # Prevent path traversal
            try:
                file_path.resolve().relative_to(cwd.resolve())
            except ValueError:
                raise HTTPException(400, "Path traversal not allowed")

            cmd.append(str(file_path))

            # Calculate output path matching wizard convention
            if spec.get("output_flag") and spec.get("output_dir"):
                out_base = spec["output_dir"]
                # pine2mq5: append subfolder (indicators/experts)
                if spec.get("needs_subfolder"):
                    subfolder = req.subfolder or "indicators"
                    if subfolder not in spec["subfolder_choices"]:
                        raise HTTPException(400, f"Invalid subfolder: {subfolder}")
                    out_base = f"{out_base}/{subfolder}"
                out_dir = cwd / out_base
                out_dir.mkdir(parents=True, exist_ok=True)
                out_file = out_dir / (file_path.stem + spec["output_ext"])
                cmd.extend([spec["output_flag"], str(out_file)])

    # Force UTF-8 output to avoid cp1252 encoding errors on Windows
    env = {**os.environ, "PYTHONIOENCODING": "utf-8"}

    try:
        loop = asyncio.get_running_loop()
        result = await asyncio.wait_for(
            loop.run_in_executor(
                None,
                partial(
                    subprocess.run,
                    cmd,
                    capture_output=True,
                    cwd=str(cwd),
                    timeout=120,
                    env=env,
                ),
            ),
            timeout=125,
        )
        stdout = result.stdout
        stderr = result.stderr
        returncode = result.returncode
    except subprocess.TimeoutExpired:
        raise HTTPException(504, "Tool execution timed out (120s)")
    except FileNotFoundError:
        raise HTTPException(500, "Python executable not found")

    return ToolRunResponse(
        exit_code=returncode,
        stdout=stdout.decode(errors="replace"),
        stderr=stderr.decode(errors="replace"),
    )


def _deploy_mt5(settings: "Settings") -> ToolRunResponse:
    """Copy indicators and EAs to the MetaTrader 5 terminal folder."""
    cfg = settings.arpabox_config
    mt5_path = cfg.get("mt5", {}).get("terminal_path")
    if not mt5_path:
        return ToolRunResponse(exit_code=1, stdout="", stderr="mt5.terminal_path not configured in arpabox.toml")

    deploy_cfg = cfg.get("deploy", {})
    mt5_root = Path(mt5_path)
    cwd = settings.workspace_root
    mq5_src = cwd / "scripts" / "pines" / "mq5"

    copies: list[tuple[Path, Path]] = [
        (mq5_src / "indicators" / "ArpaBox_Indicator.mq5", mt5_root / deploy_cfg.get("mt5_indicators", "Indicators/ArpaBox")),
        (mq5_src / "experts" / "ArpaBox_Strategy.mq5", mt5_root / deploy_cfg.get("mt5_experts", "Experts/ArpaBox")),
    ]

    lines: list[str] = []
    count = 0
    for src_file, dest_dir in copies:
        if not src_file.exists():
            lines.append(f"Not found: {src_file.name}")
            continue
        dest_dir.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src_file, dest_dir / src_file.name)
        lines.append(f"{src_file.name} → {dest_dir}")
        count += 1

    lines.append(f"\n{count} file(s) deployed to MT5.")
    return ToolRunResponse(exit_code=0 if count else 1, stdout="\n".join(lines), stderr="")
