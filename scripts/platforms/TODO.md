# Platforms — TODO

## Pending

- [ ] Resolve NSDQ100 `instrument_id` — currently null after OIL collision fix; verify correct ID via eToro `/market-data/search`
- [ ] Resolve 13 null instrument IDs in `etoro/config/instruments.json` (`NATGAS`, `COPPER`, `ETHUSD`, `SOLUSD`, `XRPUSD`, `BNBUSD`, `ADAUSD`, `MSFT`, `AMZN`, `GOOG`, `META`) via eToro API
- [ ] Document `point_value` semantics per platform (eToro = $/pip, MT5 = lot size)
- [ ] Cross-platform symbol mapping (Gold = `GOLD.24-7` / `XAUUSD` / `GOLD`, etc.)
