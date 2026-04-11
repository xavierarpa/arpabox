# Configuración — Simulación UX

Simulación navegando el menú **⚙ Configuración** del wizard.

---

## Entrada

```
? ¿Qué quieres hacer?
  ❯ ⚙  Configuración
```

---

## Menú Principal de Configuración

```
? ¿Qué configurar?
  ❯ 📝 Editar arpabox.toml     — Abrir config en VS Code
    📂 Ver rutas actuales       — Paths configurados
    🔍 Verificar entorno        — Deps, APIs, conexiones
    🔑 Credenciales             — Estado de API keys  [NUEVO]
    ← Volver
```

---

## 📝 Editar arpabox.toml

```
[ArpaBox] Abriendo arpabox.toml en VS Code...
```

> Abre con `code arpabox.toml`. Si no existe → error con instrucciones.
> Igual que actual.

---

## 📂 Ver Rutas Actuales

```
╭──────────── Rutas configuradas ───────────────╮
│                                                │
│  Raíz workspace      C:\Users\...\arpabox      │
│  Fuente default      eToro API                 │
│  MT5 terminal        C:\Users\...\MQL5         │
│  Pines dir           scripts/pines/pine          │
│  SubIndicators       scripts/pines/pine/subindicators│
│  Python output       scripts/pines/py            │
│  MQL5 output         scripts/pines/mq5           │
│  Manifest            scripts/tools/pines2pine/manifest │
│  Logs base           logs                      │
│  Deploy indicators   Indicators/ArpaBox        │
│  Deploy experts      Experts/ArpaBox           │
│                                                │
╰────────────────────────────────────────────────╯
```

> Cambio: "Plataforma default" → "Fuente default". Resto igual.

---

## 🔍 Verificar Entorno

```
Verificando dependencias...

  Python         3.11.9    ✓
  questionary    2.1.0     ✓
  rich           13.9.4    ✓
  pydantic       2.10.3    ✓
  httpx          0.28.1    ✓
  yfinance       0.2.48    ✓
  MetaTrader5    5.0.45    ✓

Verificando conexiones...

  eToro API      https://public-api.etoro.com/api/v1   200 OK     ✓
  Yahoo Finance  GC=F (test ticker)                     OK         ✓
  MetaTrader 5   Terminal                               No abierto ⚠
```

> Cambios vs actual:
> - Añade yfinance y MetaTrader5 a verificación de paquetes
> - Nuevo: test de conexión real a APIs (health check)
> - eToro: GET a endpoint público para verificar
> - Yahoo: intenta fetch de un ticker conocido
> - MT5: intenta `mt5.initialize()` para ver si terminal está abierto
> - ⚠ no es error fatal, solo aviso

---

## 🔑 Credenciales (NUEVO)

```
? Credenciales
  ❯ 🔍 Ver estado actual
    📝 Instrucciones de configuración
    ← Volver
```

### Ver estado actual

```
╭──────────── Estado de Credenciales ───────────╮
│                                                │
│  ARPABOX_ETORO_API_KEY       ✓ configurada     │
│  ARPABOX_ETORO_USER_KEY      ✓ configurada     │
│  MT5 Login                   ⚠ no verificado   │
│                                                │
╰────────────────────────────────────────────────╯
```

> Solo verifica que env vars existan (no muestra valores).
> MT5 usa login/password del terminal, no env vars.

### Instrucciones de configuración

```
╭──────────── Configurar Credenciales ──────────╮
│                                                │
│  Las credenciales se configuran como variables │
│  de entorno del sistema. NUNCA en arpabox.toml │
│                                                │
│  Windows (PowerShell):                         │
│  $env:ARPABOX_ETORO_API_KEY = "tu-api-key"    │
│  $env:ARPABOX_ETORO_USER_KEY = "tu-user-key"  │
│                                                │
│  Permanente (System Properties):               │
│  setx ARPABOX_ETORO_API_KEY "tu-api-key"      │
│                                                │
│  MetaTrader 5:                                 │
│  Configurar login/password directamente en el  │
│  terminal MT5 (File → Login to Trade Account)  │
│                                                │
╰────────────────────────────────────────────────╯
```

---

## Cambios vs Actual

| Antes | Ahora |
|-------|-------|
| 3 opciones (editar/rutas/deps) | 4 opciones (+credenciales) |
| Solo verifica paquetes pip | + health check conexiones API |
| Sin yfinance/MT5 en deps | Todos los paquetes verificados |
| Sin info de credenciales | Estado de env vars + instrucciones |
| "Plataforma default" | "Fuente default" |
