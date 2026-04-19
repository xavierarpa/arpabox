# Pine Tools

Standalone tools for Pine Script processing. No project dependencies — only `pine_lib` as shared library.

## Install

```bash
cd scripts/tools
pip install -e .
```

## Tools

### pine2py — Pine Script → Python

```bash
# Convert
python -m pine2py convert indicator.pine
python -m pine2py convert indicator.pine -o output.py

# Convert and run
python -m pine2py run output.py --candles candles.json --symbol GOLD
```

### pine2mq5 — Pine Script → MQL5

```bash
python -m pine2mq5 convert indicator.pine
python -m pine2mq5 convert indicator.pine -o output.mq5
```

### pine2ts — Pine Script → TypeScript

Converts Pine Script to TypeScript for Angular/web frontends.

```bash
# Convert
python -m pine2ts convert indicator.pine
python -m pine2ts convert indicator.pine -o output.ts

# Export runtime (copy to your Angular project)
python -m pine2ts runtime -o src/app/pine-runtime.ts
```

Generated `.ts` files import from `./pine-runtime`. Copy the runtime to your project and adjust the import path if needed.

### pines2pine — Merge multiple Pine files

```bash
# With manifest
python -m pines2pine merge manifest.json
python -m pines2pine merge manifest.json --dry-run

# Without manifest (auto mode)
python -m pines2pine merge file1.pine file2.pine -o merged.pine

# Scan symbols
python -m pines2pine scan file1.pine file2.pine

# Generate manifest from files
python -m pines2pine generate-manifest file1.pine file2.pine -o manifest.json
```

## Usage from ArpaBox

ArpaBox invokes these tools with project-specific paths. The tools themselves are generic.

```bash
# Merge ArpaBox indicator from manifest
python -m pines2pine merge scripts/pines/pine/manifest.json

# Convert ArpaBox indicator to Python
python -m pine2py convert scripts/pines/pine/ArpaBox_Indicator.pine -o scripts/pines/py/ArpaBox_Indicator.py

# Convert to MQL5
python -m pine2mq5 convert scripts/pines/pine/ArpaBox_Indicator.pine -o scripts/pines/mq5/ArpaBox_Indicator.mq5

# Convert to TypeScript
python -m pine2ts convert scripts/pines/pine/ArpaBox_Indicator.pine -o cockpit/frontend/src/app/indicators/ArpaBox_Indicator.ts
python -m pine2ts runtime -o cockpit/frontend/src/app/indicators/pine-runtime.ts
```

All ArpaBox-specific config (indicator names, paths, manifest) lives outside the tools.
