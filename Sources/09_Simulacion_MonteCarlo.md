# Simulación Monte Carlo para Validación de Sistemas

> Cuando las fórmulas cerradas no alcanzan, simula 10,000 cuentas y observa qué pasa.

---

## 1. ¿Qué es Monte Carlo?

Un método de simulación que genera miles de **escenarios aleatorios posibles** para tu sistema de trading, permitiendo estimar:
- Distribución de retornos futuros
- Probabilidad de drawdowns
- Percentiles de rendimiento (mejor caso, peor caso, caso medio)
- Validación de la robustez del sistema

**Idea central**: si tu sistema tiene win rate $W$ y R:R $R$, simula 10,000 secuencias de (por ejemplo) 500 trades cada una, y observa la distribución de resultados.

---

## 2. Algoritmo básico

```
PARA cada simulación s = 1..N_simulaciones:
    capital = capital_inicial
    max_capital = capital
    max_drawdown = 0
    
    PARA cada trade t = 1..N_trades:
        resultado = aleatorio(0, 1)
        
        SI resultado < win_rate:
            capital = capital + capital × f × R  // ganancia
        SINO:
            capital = capital - capital × f       // pérdida
        
        max_capital = max(max_capital, capital)
        drawdown_actual = (max_capital - capital) / max_capital
        max_drawdown = max(max_drawdown, drawdown_actual)
    
    GUARDAR(capital_final[s], max_drawdown[s])

ANALIZAR distribuciones de capital_final[] y max_drawdown[]
```

Donde $f$ = fracción de riesgo (ej: 0.01 para tu regla del 1%), $R$ = ratio reward/risk.

---

## 3. Métricas a extraer

### De la distribución de capital final

| Percentil | Significado |
|---|---|
| P5 | Peor caso razonable (solo 5% será peor) |
| P25 | Caso pesimista |
| P50 (mediana) | Caso típico |
| P75 | Caso optimista |
| P95 | Mejor caso razonable |

### De la distribución de drawdown máximo

| Métrica | Uso |
|---|---|
| Mediana MDD | Drawdown que esperarás "normalmente" |
| P95 MDD | Drawdown que debes estar preparado para soportar |
| P99 MDD | Escenario casi peor, para dimensionar capital de reserva |

### Probabilidad de ruina

$$P(\text{ruina}) = \frac{\text{Simulaciones con capital} < \text{umbral}}{\text{Total simulaciones}}$$

---

## 4. Variantes importantes

### 4.1 Monte Carlo con resampling (bootstrap)

En vez de generar trades aleatorios con $W$ y $R$ fijos, **resamplea de tu historial real de trades**:

```
PARA cada simulación:
    PARA cada trade:
        elegir un trade aleatorio del historial real
        aplicar su retorno al capital actual
```

**Ventaja**: captura la distribución REAL de tus retornos, incluyendo fat tails, outliers, y asimetría que los modelos simples no capturan.

**Requisito**: necesitas un historial de al menos ~100 trades para que el resampling sea representativo.

### 4.2 Monte Carlo con autocorrelación (block bootstrap)

Si sospechas que tus trades tienen correlación serial (rachas), resamplea **bloques** de trades consecutivos en vez de trades individuales:

```
PARA cada simulación:
    MIENTRAS no llene N_trades:
        elegir un bloque de k trades consecutivos del historial
        aplicar sus retornos al capital actual
```

Con $k = 5$ o $k = 10$, capturas patrones de racha.

### 4.3 Stress testing paramétrico

Simula con parámetros degradados para ver qué pasa si tu sistema empeora:

| Escenario | $W$ | $R$ | $f$ |
|---|---|---|---|
| Real (estimación) | 0.55 | 2.0 | 0.01 |
| Degradado -10% | 0.50 | 1.8 | 0.01 |
| Degradado -20% | 0.44 | 1.6 | 0.01 |
| Peor caso | 0.40 | 1.5 | 0.01 |

Si el peor caso aún produce drawdowns manejables, tu sistema es robusto.

---

## 5. Ejemplo con parámetros ArpaBox

### Parámetros

- Capital inicial: $10,000
- Win rate: 55%
- R:R: 2:1 (ganas 2% cuando ganas, pierdes 1% cuando pierdes)
- Riesgo por trade: 1% del capital
- Trades por simulación: 500
- Número de simulaciones: 10,000

### Resultados esperados (aproximados)

| Métrica | Valor |
|---|---|
| Capital final mediano | ~$14,500 (+45%) |
| Capital final P5 | ~$10,800 (+8%) |
| Capital final P95 | ~$20,000 (+100%) |
| MDD mediano | ~6% |
| MDD P95 | ~12% |
| P(ruina < $5000) | < 0.01% |

### Con Kelly completo ($f^* \approx 0.325$)

| Métrica | Valor |
|---|---|
| Capital final mediano | ~$50,000+ |
| Capital final P5 | ~$2,000 (-80%) |
| MDD mediano | ~45% |
| MDD P95 | ~75% |
| P(ruina < $5000) | ~15% |

**La diferencia es brutal.** Kelly completo promete mucho más pero el P5 es catastrófico. Tu regla del 1% es extremadamente segura.

---

## 6. Análisis de sensibilidad

Ejecuta Monte Carlo variando un parámetro a la vez:

### Sensibilidad al win rate

```
WIN_RATES = [0.45, 0.50, 0.52, 0.55, 0.58, 0.60, 0.65]

Para cada W en WIN_RATES:
    Ejecutar 10,000 simulaciones
    Graficar mediana y P5/P95 del capital final
```

Esto te muestra: "si mi win rate real es 50% en vez de 55%, ¿sobrevivo?"

### Sensibilidad al R:R

```
RR_RATIOS = [1.0, 1.5, 1.8, 2.0, 2.5, 3.0]
```

### Sensibilidad al riesgo por trade

```
RISK_PCTS = [0.005, 0.01, 0.015, 0.02, 0.03, 0.05]
```

---

## 7. Equity curves y bandas de confianza

Cada simulación produce una **equity curve** (capital vs. tiempo). Con 10,000 curvas, puedes:

1. Graficar la mediana como "curva esperada"
2. Graficar P10 y P90 como "banda de confianza"
3. Si tu equity curve real sale por debajo del P10 durante un periodo prolongado, algo ha cambiado

### Detección de cambio de régimen

Si tu equity curve real cae por debajo del P5 de las simulaciones Monte Carlo, hay evidencia estadística de que:
- Tu win rate real ha bajado
- El R:R ha cambiado
- Las condiciones del mercado son diferentes

**Acción**: reducir riesgo y re-evaluar el sistema.

---

## 8. Validación Walk-Forward

Monte Carlo simula varianza estadística. Walk-forward simula cambio temporal.

### Método

1. Divide tu historial en bloques temporales (ej: 6 meses cada uno)
2. Para cada bloque $i$:
   - Entrena (calcula $W$, $R$) en bloques $1, \ldots, i-1$
   - Simula Monte Carlo con esos parámetros
   - Compara con los resultados reales del bloque $i$
3. Si los resultados reales caen consistentemente dentro de las bandas Monte Carlo, el sistema es estable

---

## 9. Pseudocódigo para implementación

```python
import numpy as np

def monte_carlo_trading(
    capital_inicial: float,
    win_rate: float,
    reward_risk: float,  
    risk_pct: float,     # fracción del capital por trade
    n_trades: int,
    n_simulaciones: int
) -> dict:
    
    resultados = {
        'capital_final': np.zeros(n_simulaciones),
        'max_drawdown': np.zeros(n_simulaciones),
        'max_racha_perdedora': np.zeros(n_simulaciones)
    }
    
    for s in range(n_simulaciones):
        capital = capital_inicial
        peak = capital
        max_dd = 0
        racha = 0
        max_racha = 0
        
        for t in range(n_trades):
            if np.random.random() < win_rate:
                capital *= (1 + risk_pct * reward_risk)
                racha = 0
            else:
                capital *= (1 - risk_pct)
                racha += 1
                max_racha = max(max_racha, racha)
            
            peak = max(peak, capital)
            dd = (peak - capital) / peak
            max_dd = max(max_dd, dd)
        
        resultados['capital_final'][s] = capital
        resultados['max_drawdown'][s] = max_dd
        resultados['max_racha_perdedora'][s] = max_racha
    
    return {
        'capital_mediano': np.median(resultados['capital_final']),
        'capital_p5': np.percentile(resultados['capital_final'], 5),
        'capital_p95': np.percentile(resultados['capital_final'], 95),
        'mdd_mediano': np.median(resultados['max_drawdown']),
        'mdd_p95': np.percentile(resultados['max_drawdown'], 95),
        'prob_ruina': np.mean(resultados['capital_final'] < capital_inicial * 0.5),
        'racha_max_mediana': np.median(resultados['max_racha_perdedora']),
        'racha_max_p95': np.percentile(resultados['max_racha_perdedora'], 95),
    }
```

---

## 10. Cuándo NO confiar en Monte Carlo

1. **Trades no-independientes**: si hay autocorrelación fuerte, el modelo simple subestima los drawdowns
2. **Cambio de régimen**: Monte Carlo asume estacionariedad (parámetros constantes). Si el mercado cambia, los resultados no aplican
3. **Fat tails**: el modelo binario simple no captura cisnes negros. Usa bootstrap de trades reales
4. **Overfitting de parámetros**: si los parámetros ($W$, $R$) vienen de datos optimizados, Monte Carlo validará un fantasy

**Regla de oro**: Monte Carlo es tan bueno como tus inputs. Garbage in, garbage out.

---

## 11. Resumen de decisiones

| Pregunta | Herramienta Monte Carlo |
|---|---|
| ¿Sobrevivo 500 trades con estos parámetros? | Simulación básica, mira P5 de capital |
| ¿Mis drawdowns reales encajan con lo esperado? | Compara tu DD real vs. banda P10-P90 |
| ¿Qué pasa si mi win rate baja 10%? | Stress test paramétrico |
| ¿Mis resultados recientes son ruido o deterioro? | Walk-forward + bandas de confianza |
| ¿Cuánto riesgo puedo subir? | Sensibilidad al risk_pct, mira MDD P95 |
