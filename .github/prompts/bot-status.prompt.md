---
description: 'Muestra el estado actual del bot y las posiciones abiertas en MT5'
agent: agent
tools:
  - run_in_terminal
  - read_file
  - list_dir
  - metatrader5/*
---

El usuario quiere saber el estado actual del trading.

## Información a recopilar

### 1. Bot activo
Verifica si hay un bot corriendo: busca terminales activas con `-m tools` o procesos Python relevantes.

### 2. Cuenta MT5
Usa `mcp_metatrader5_get_account_info` para mostrar:
- Balance actual
- Equity
- Margin usado
- Profit/Loss flotante

### 3. Posiciones abiertas
Usa `mcp_metatrader5_positions_get` para listar posiciones abiertas con:
- Símbolo, dirección (BUY/SELL)
- Precio de entrada vs precio actual
- P&L actual
- SL y TP configurados

### 4. Órdenes pendientes
Usa `mcp_metatrader5_orders_get` para listar órdenes limit pendientes.

### 5. Últimos logs
Lee los archivos más recientes en `logs/metatrader5/{entorno}/` para mostrar:
- Último análisis realizado
- Últimas señales detectadas
- Últimos errores (si hay)

## Formato de respuesta
Presenta todo en formato tabla limpio y conciso. Incluye timestamps relativos ("hace 5 min").
