---
name: 'Python ArpaBox'
description: 'Convenciones Python para el core y plataformas de ArpaBox'
applyTo: '**/*.py'
---

# Python — Convenciones ArpaBox

## Tipado y Estructura
- Python 3.11+, type hints obligatorios en todas las firmas de funciones
- Pydantic v2 para modelos de config y datos
- httpx para peticiones HTTP (async cuando sea posible)
- Nunca usar `print()` — usar siempre el logger estructurado de `logging_arpa/`

## Nomenclatura
- Variables y funciones en `snake_case`, clases en `PascalCase`
- Nombres en inglés, comentarios aclaratorios en español cuando aclaran lógica de negocio
- Constantes en `UPPER_SNAKE_CASE`

## Arquitectura
- Los `*ManagerBase` en `execution/` son abstractos — no referenciarlos como implementaciones concretas
- Cada plataforma (Etoro, MetaTrader 5, TradingView) hereda e implementa los managers base
- El paquete `arpabox` se instala como editable: `pip install -e Platforms/core`
- Config se carga desde JSON con Pydantic: `StrategyParams`, `SessionParams`, `AgentParams`

## Strategy Engine
- Los estados de caja son: `BUILDING` → `CONFIRMED` → `BROKEN`
- Niveles Fibonacci siempre en orden: 0.5, 0.618, 0.764
- Signal A = retroceso al 50% + pin bar confirmatorio
- Signal B = ruptura directa del extremo

## Trading / Risk
- Riesgo máximo 1% del capital por trade
- Fragmentar entradas en niveles Fibonacci
- SL siempre en extremo de caja, nunca arbitrario
- Validar sesión (Londres 09-10 UTC, NY 15:30-16:30 UTC) antes de operar
