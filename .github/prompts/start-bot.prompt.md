---
description: 'Arranca el bot de trading ArpaBox como proceso de fondo en MT5'
agent: agent
tools:
  - run_in_terminal
  - read_file
---

El usuario quiere arrancar el bot de trading autónomo. Este bot corre en un loop infinito (cada 5 min por defecto), analiza mercados dentro de las sesiones de trading, y opera automáticamente.

## Antes de arrancar

Pregunta al usuario:

1. **Plataforma**: MetaTrader 5 o Etoro
2. **Modo**: `bot` (determinístico, sin LLM) o `agent` (con LLM que aprueba/rechaza trades)
3. **Entorno**: `demo` o `real`

## Comando

Ejecuta el bot como proceso de **fondo** (background) para que siga corriendo independientemente del chat.

**MetaTrader 5:**
```powershell
cd scripts/platforms/metatrader5
python -m tools {modo} {entorno}
```

**Etoro:**
```powershell
cd scripts/platforms/etoro
python -m tools {modo} {entorno}
```

## Comportamiento del bot una vez arrancado

- **Scheduler**: ejecuta un ciclo cada `cycle_interval_seconds` (default 300s = 5 min)
- **Session filter**: solo analiza/opera dentro de Londres (09-10 UTC) y NY (15:30-16:30 UTC). Fuera de sesión, el ciclo se ejecuta pero no hace nada.
- **Safeguards**: si se alcanza el límite de pérdida diaria (3% por defecto), se pausa 24h automáticamente
- **Logs**: todo queda registrado en `logs/{plataforma}/{entorno}/`

## Tras arrancar

Informa al usuario:
- El bot está corriendo en segundo plano
- Puede usar `/stop-bot` para detenerlo
- Puede usar `/bot-status` para verificar que sigue activo
- Los logs se generan en tiempo real en la carpeta correspondiente
