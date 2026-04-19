# MT5 Bridge — Python Micro-Service
#
# Wraps the MetaTrader5 Python SDK and exposes it via HTTP (FastAPI).
# The Node.js @arpabox/metatrader5 package calls this service.
#
# Install:
#   pip install fastapi uvicorn MetaTrader5 numpy
#
# Run:
#   python mt5_service.py
#   # or: uvicorn mt5_service:app --port 8510
#
# Env vars:
#   MT5_ACCOUNT      - Account number
#   MT5_PASSWORD      - Password
#   MT5_SERVER        - Server (e.g. "ICMarkets-Demo")
#   MT5_PATH          - Optional path to MT5 terminal
#   MT5_BRIDGE_PORT   - HTTP port (default: 8510)
