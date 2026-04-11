# ArpaBox

Sistema de trading automatizado multi-plataforma con estrategia propia basada en detección de cajas de consolidación, burbujas y estructura de mercado.

Soporta **Etoro**, **MetaTrader 5** y **TradingView**.

---

## Características

- **BoxEngine** — Detecta swings, construye cajas de consolidación (BUILDING → CONFIRMED → BROKEN), calcula niveles Fibonacci (0.5, 0.618, 0.764)
- **BubbleEngine** — Micro-cajas con mecánica lock-break para operar tendencias
- **StructureEngine** — ZigZag sobre pivots (HH/HL/LH/LL), cajas por breakouts estructurales
- **Señales** — Signal A (retroceso 50% + pin bar), Signal B (ruptura de caja)
- **Gestión de riesgo** — Máximo 1% por trade, SL en extremo de caja, entradas fragmentadas en Fibonacci
- **Filtro macro** — MA500 como filtro de tendencia
- **Sesiones** — Opera en Londres (09:00-10:00 UTC) y Nueva York (15:30-16:30 UTC)
- **Modo Bot y Agent** — Bot determinístico o Agent con LLM que analiza y valida antes de operar
- **Wizard interactivo** — CLI con menú para backtest, operar, ver reportes y herramientas
- **Transpiladores** — Pine Script → Python, Pine Script → MQL5, fusión de sub-indicadores

---

## Estructura del Proyecto

```
arpabox/
├── scripts/
│   ├── core/arpabox/          # Núcleo compartido (estrategia, backtest, logging, agent)
│   ├── platforms/
│   │   ├── etoro/             # Plataforma Etoro (CLI, execution, config)
│   │   ├── metatrader5/       # Plataforma MT5 (CLI, execution, config)
│   │   └── tradingview/       # Herramientas de análisis con yfinance
│   ├── pines/
│   │   ├── pine/              # Indicadores y estrategias en Pine Script
│   │   ├── mq5/               # Indicadores y EAs generados para MT5
│   │   └── py/                # Indicadores transpilados a Python
│   └── tools/
│       ├── pine2py/           # Transpilador Pine Script → Python
│       ├── pine2mq5/          # Transpilador Pine Script → MQL5
│       └── pines2pine/        # Fusiona sub-indicadores Pine en uno solo
├── logs/                      # Logs JSON estructurados por plataforma y entorno
├── documentation/             # Teoría, pseudocódigo, screenshots
└── arpabox.toml               # Configuración global del workspace
```

---

## Requisitos

- Python 3.11+
- (MT5) MetaTrader 5 terminal instalado en Windows
- (Etoro) API Keys de Etoro

---

## Instalación

### 1. Clonar el repositorio

```bash
git clone https://github.com/tu-usuario/arpabox.git
cd arpabox
```

### 2. Crear entorno virtual

```bash
python -m venv .venv
# Windows
.venv\Scripts\activate
# Linux/Mac
source .venv/bin/activate
```

### 3. Instalar el core como paquete editable

```bash
pip install -e scripts/core
```

### 4. Instalar dependencias de la plataforma que vayas a usar

```bash
# Etoro
pip install -r scripts/platforms/etoro/requirements.txt

# MetaTrader 5
pip install -r scripts/platforms/metatrader5/requirements.txt

# TradingView (no tiene requirements.txt aún, usa yfinance)
pip install yfinance
```

### 5. Configurar credenciales

Copia el `.env.example` de la plataforma y rellena tus datos:

```bash
# Etoro
cp scripts/platforms/etoro/config/.env.example scripts/platforms/etoro/config/.env

# MetaTrader 5
cp scripts/platforms/metatrader5/config/.env.example scripts/platforms/metatrader5/config/.env
```

**Etoro** (`scripts/platforms/etoro/config/.env`):
```env
ETORO_API_KEY=tu_api_key
ETORO_USER_KEY_DEMO=tu_demo_key
ETORO_USER_KEY_REAL=tu_real_key
```

**MetaTrader 5** (`scripts/platforms/metatrader5/config/.env`):
```env
MT5_ACCOUNT=tu_cuenta
MT5_PASSWORD=tu_password
MT5_SERVER=tu_servidor
MT5_PATH=               # Opcional: ruta al terminal MT5
LLM_BASE_URL=http://localhost:11434
LLM_MODEL=llama3
```

---

## Uso

### Wizard interactivo

Desde la raíz del proyecto:

```bash
arpabox
```

Abre un menú interactivo con opciones para backtest, operar, ver reportes y herramientas.

```bash
# Backtest rápido con defaults de arpabox.toml
arpabox backtest --quick
```

### Etoro

```bash
cd scripts/platforms/etoro

# Bot (sin LLM)
python -m tools bot backtest
python -m tools bot demo
python -m tools bot real

# Agent (con LLM)
python -m tools agent analyze
python -m tools agent backtest
python -m tools agent demo
python -m tools agent real
```

### MetaTrader 5

```bash
cd scripts/platforms/metatrader5

# Bot (sin LLM)
python -m tools bot backtest
python -m tools bot demo
python -m tools bot real

# Agent (con LLM)
python -m tools agent analyze
python -m tools agent backtest
python -m tools agent demo
python -m tools agent real
```

### TradingView

```bash
cd scripts/platforms/tradingview

# Analizar un símbolo
python -m tools.main analyze GOLD

# Analizar varios
python -m tools.main analyze GOLD BTC EURUSD

# Escanear watchlist
python -m tools.main scan

# Backtest
python -m tools.main backtest GOLD --period 5y

# Comparar símbolos
python -m tools.main compare GOLD BTC SPX500

# Precio actual
python -m tools.main price GOLD BTC
```

---

## Herramientas de Transpilación

### Pine Script → Python

```bash
python -m pine2py convert scripts/pines/pine/ArpaBox_Indicator.pine
python -m pine2py run scripts/pines/py/ArpaBox_Indicator.py --candles candles.json --symbol GOLD
```

### Pine Script → MQL5

```bash
python -m pine2mq5 convert scripts/pines/pine/ArpaBox_Indicator.pine
```

### Fusionar Sub-Indicadores Pine

```bash
python -m pines2pine merge
python -m pines2pine scan    # Ver símbolos y posibles conflictos
```

---

## Configuración

El archivo `arpabox.toml` en la raíz contiene los defaults globales:

```toml
[general]
default_platform = "Etoro"

[backtest]
period = "1m"
count = 1000
capital = 10_000
risk_pct = 0.01
max_trades = 3
session = "always"
engines = ["box", "bubble", "structure", "pivot"]
use_cache = true
```

Cada plataforma tiene su propio `config/parameters.json` e `instruments.json` para ajustar parámetros de estrategia e instrumentos a operar.

---

## Estrategia en Resumen

1. **Detección de cajas** — BoxEngine identifica rangos de consolidación con swings
2. **Confirmación** — Caja pasa de BUILDING a CONFIRMED cuando cumple criterios
3. **Niveles Fibonacci** — Se calculan 0.5, 0.618 y 0.764 dentro de la caja
4. **Signal A** — El precio retrocede al 50% de la caja + patrón pin bar → entrada fragmentada en los tres niveles Fib
5. **Signal B** — Ruptura de la caja → entrada en dirección del breakout
6. **Gestión** — SL en el extremo opuesto de la caja, TP abierto con trailing stop
7. **Filtros** — MA500 para confirmar tendencia macro, sesiones de Londres/NY

---

## Licencia

Ver [LICENSE](LICENSE).
