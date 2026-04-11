# Herramientas — Simulación UX

Simulación navegando el menú **🔧 Herramientas** del wizard.

---

## Entrada

```
? ¿Qué quieres hacer?
  ❯ 🔧 Herramientas
```

---

## Menú Principal de Herramientas

```
? Herramienta
  ❯ 🌲 Pine Tools        — Fusionar, convertir Pine scripts
    📦 Deploy to MT5      — Copiar indicadores/EAs a MT5
    🧹 Limpiar            — Logs y cachés
    ← Volver
```

> Cambio: "Limpiar logs" y "Limpiar cachés" fusionados en un solo submenú "Limpiar".

---

## 🌲 Pine Tools

```
? ¿Qué hacer?
  ❯ pines2pine — Fusionar SubIndicators en un .pine final
    pine2py    — Convertir Pine → Python
    pine2mq5   — Convertir Pine → MQL5
    ← Volver
```

---

### pines2pine — Fusionar

```
? Acción
  ❯ merge — Fusionar según manifest.json
    scan  — Escanear símbolos usados
```

Selecciono **merge**.

```
[pines2pine] Leyendo manifest: scripts/tools/pines2pine/manifest.json
[pines2pine] Fusionando 4 SubIndicators + base...
[pines2pine] Output: scripts/pines/pine/ArpaBox_Indicator.pine ✓

? ¿Convertir a Python también? (Y/n)
```

> Nuevo: tras merge exitoso, ofrece encadenar pine2py automáticamente.
> Workflow completo: merge → convert → listo para backtest.

Si acepto:

```
[pine2py] Converting ArpaBox_Indicator.pine → ArpaBox_Indicator.py
[pine2py] Output: scripts/pines/py/ArpaBox_Indicator.py ✓

¿Convertir a MQL5 también? (y/N)
```

---

### pine2py — Convertir Pine → Python

```
? Archivo .pine de entrada
  ✗ scripts/pines/pine/ArpaBox_Indicator.pine
    scripts/pines/pine/ArpaBox_Strategy.pine
    scripts/pines/pine/subindicators/BoxEngine.pine
    scripts/pines/pine/subindicators/BubbleEngine.pine
    scripts/pines/pine/subindicators/StructureEngine.pine
    scripts/pines/pine/subindicators/Signals.pine
```

Selecciono **ArpaBox_Indicator.pine**.

```
[pine2py] Converting ArpaBox_Indicator.pine → ArpaBox_Indicator.py
[pine2py] Output: scripts/pines/py/ArpaBox_Indicator.py ✓
```

---

### pine2mq5 — Convertir Pine → MQL5

```
? Archivo .pine de entrada
  ✗ scripts/pines/pine/ArpaBox_Indicator.pine
    scripts/pines/pine/ArpaBox_Strategy.pine

? Carpeta destino en MQL5
  ✗ indicators
    experts
```

Selecciono **ArpaBox_Strategy.pine** → **Experts**.

```
[pine2mq5] Converting ArpaBox_Strategy.pine → ArpaBox_Strategy.mq5
[pine2mq5] Output: scripts/pines/mq5/experts/ArpaBox_Strategy.mq5 ✓

? ¿Deploy a MT5 ahora? (y/N)
```

> Nuevo: ofrece deploy directo tras conversión.

---

## 📦 Deploy to MT5

```
? ¿Qué desplegar?
  ❯ Todo (Indicators + Experts)
    Solo Indicators
    Solo Experts
```

Selecciono **Todo**.

```
? MT5 terminal path: C:/Users/.../MQL5  [desde arpabox.toml]
  ¿Correcto? (Y/n)
```

```
  ArpaBox_Indicator.mq5 → .../MQL5/Indicators/ArpaBox/ ✓
  ArpaBox_Strategy.mq5  → .../MQL5/Experts/ArpaBox/    ✓

✓ 2 archivo(s) desplegados a MT5.
```

> Cambios vs actual:
> - Opción de desplegar selectivamente (indicators/experts/todo)
> - Confirma path antes de copiar
> - Misma funcionalidad subyacente (shutil.copy2)

---

## 🧹 Limpiar

```
? ¿Qué limpiar?
  ❯ 🗑  Logs de backtest
    🗑  Logs de operación
    🗑  Cachés de datos
    🗑  Todo
    ← Volver
```

Selecciono **Logs de backtest**.

```
? ¿De qué fuente?
  ❯ eToro API       (11 logs, 24 MB)
    Yahoo Finance    (3 logs, 8 MB)
    Todas            (14 logs, 32 MB)
```

Selecciono **eToro API**.

```
⚠  Esto eliminará 11 directorios de backtest:
   logs/etoro/backtest/

? ¿Eliminar? (y/N)
```

> Cambios vs actual:
> - Confirmación obligatoria (antes no había)
> - Muestra conteo + tamaño
> - Default = No (seguridad)
> - Separación logs backtest / operación / cachés

### Limpiar cachés

```
? ¿De qué fuente?
  ❯ eToro API       (156 archivos, 12 MB)
    MetaTrader 5     (0 archivos)
    Todas            (156 archivos, 12 MB)
```

```
⚠  Esto eliminará la caché de velas de eToro API:
   logs/etoro/cache/

? ¿Eliminar? (y/N)
```

---

## Cambios vs Actual

| Antes | Ahora |
|-------|-------|
| Limpiar logs y cachés separados | Un solo submenú "Limpiar" con categorías |
| Sin confirmación en clean | Confirmación obligatoria, default=No |
| Sin conteo/tamaño | Muestra archivos y MB |
| Deploy todo o nada | Selectivo (indicators/experts/todo) |
| Sin encadenamiento | merge → pine2py → pine2mq5 → deploy en cadena |
| "Plataforma" | "Fuente de datos" |
