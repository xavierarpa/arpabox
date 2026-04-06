---
name: 'MQL5 ArpaBox'
description: 'Convenciones MQL5 para indicadores y Expert Advisors de ArpaBox'
applyTo: '**/*.mq5'
---

# MQL5 — Convenciones ArpaBox

## Nomenclatura
- Prefijo `ArpaBox_` en todos los nombres de archivo
- MAGIC_NUMBER = 202604 (compartido entre EA y bot Python)
- Funciones auxiliares con prefijo `AB_` para evitar colisiones

## Tipos de Datos
- Usar `datetime` para timestamps, no `int`
- Usar `MqlRates` para datos de velas, no arrays de doubles separados
- Usar `ENUM_TIMEFRAMES` para periodos, no valores numéricos directos

## Estructura de Indicadores
- Buffers de indicador claramente nombrados y documentados
- Input variables al inicio del archivo con comentarios descriptivos
- Usar `#property indicator_chart_window` o `indicator_separate_window` explícitamente

## Expert Advisors
- OnTick() debe ser ligero — delegar lógica a funciones auxiliares
- Validar spread y sesión de trading antes de operar
- Logs con `PrintFormat()` incluyendo símbolo y timeframe
- Gestión de errores con `GetLastError()` tras cada operación de trade

## Deploy
- Destino: `C:\Users\Xavier Arpa\AppData\Roaming\MetaQuotes\Terminal\D0E8209F77C8CF37AD8BF550E51FF075\MQL5`
- Indicadores → `MQL5\Indicators\ArpaBox\`
- EAs → `MQL5\Experts\ArpaBox\`
- Recompilar en MetaEditor (F7) tras cada cambio
