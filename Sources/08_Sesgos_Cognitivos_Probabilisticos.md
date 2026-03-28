# Sesgos Cognitivos y Trampas Probabilísticas en Trading

> Tu cerebro no fue diseñado para pensar en probabilidades. Conocer los bugs del sistema es el primer paso para compensarlos.

---

## 1. Falacia del jugador (Gambler's Fallacy)

**Error**: *"Llevo 5 pérdidas seguidas, así que la siguiente tiene que ser ganadora."*

**Realidad**: Si los trades son independientes, la probabilidad del próximo trade NO depende de los anteriores. 

Con win rate 55%, después de 5 pérdidas:
$$P(\text{ganar el 6º}) = 0.55$$

No 0.99, no 0.80. Sigue siendo 0.55. Los trades no tienen memoria.

**Trampa**: Después de una racha perdedora, la tentación es aumentar el size ("para recuperar más rápido"). Esto es exactamente lo contrario de lo que Kelly prescribe: la fracción óptima no cambia por el historial reciente.

---

## 2. Falacia de la mano caliente (Hot Hand Fallacy)

**Error**: *"Llevo 5 trades ganadores, estoy en racha, voy a ir fuerte."*

**Realidad**: Mismo argumento. Si el sistema es estocástico, las rachas son estadísticamente inevitables y no son predictivas.

**Matiz importante**: en algunos sistemas puede haber autocorrelación (momentum del mercado). Pero tu sistema ArpaBox genera señales independientes (cada caja es un setup nuevo). No confundas momentum del precio con "racha" de tu sistema.

---

## 3. Overconfidence Bias (Sesgo de sobreconfianza)

**Error**: *"He backtested 50 trades y tengo 70% win rate. Voy a subir el riesgo a 5%."*

**Realidad**: Con 50 trades, el intervalo de confianza del 95% para un win rate observado del 70% es:

$$\hat{p} \pm z \sqrt{\frac{\hat{p}(1-\hat{p})}{n}} = 0.70 \pm 1.96\sqrt{\frac{0.21}{50}} = 0.70 \pm 0.127$$

Es decir, tu win rate real podría ser desde **57% hasta 83%**. Y si es 57%, tu Kelly óptimo es radicalmente diferente del de 70%.

| Trades | Ancho del IC 95% |
|---|---|
| 30 | ±17% |
| 100 | ±10% |
| 300 | ±6% |
| 1000 | ±3% |

**Cura**: nunca subas el riesgo hasta tener al menos 300 trades que validen tu estadística.

---

## 4. Survivorship Bias (Sesgo de supervivencia)

**Error**: *"Este indicador funciona, mira estos trades ganadores."*

**Realidad**: solo estás viendo los trades donde funcionó. Los que no funcionaron ya se olvidaron.

**En backtesting**: el survivorship bias es devastador. Si testeas 100 configuraciones de parámetros y eliges la mejor, has encontrado la que mejor se ajustó al **pasado**, no al futuro. Esto se llama **overfitting** o **data snooping**.

**Cura**: divide tus datos en train/test. Entrena en el 60% más antiguo y valida en el 40% restante sin tocar los parámetros.

---

## 5. Confirmation Bias (Sesgo de confirmación)

**Error**: *"El precio está cerca del 50%, seguro que va a rebotar."* (Ignoras las señales de que la estructura está rota.)

**Realidad**: buscas activamente evidencia que confirme tu idea y descartas la que la contradice.

**En ArpaBox**: el checklist del sistema existe precisamente para combatir esto. Las condiciones son binarias (sí/no), no interpretativas. Si una condición falla, no operas — sin importar "lo bien que se ve el setup".

**Cura**: antes de entrar, argumenta la posición contraria durante 5 segundos. Si no puedes, tu análisis es débil.

---

## 6. Recency Bias (Sesgo de recencia)

**Error**: *"Los últimos 5 trades fueron perdedores, el sistema no funciona."*

**Realidad**: 5 trades son ruido estadístico. Con win rate 55%, la probabilidad de 5 pérdidas seguidas es $0.45^5 = 1.8\%$. En 200 trades, la probabilidad de que ocurra al menos una vez es ~34%. Es decir, **un tercio de las veces verás 5 pérdidas seguidas en una muestra de 200**.

**Cura**: define de antemano cuántos trades constituyen una muestra significativa (mínimo 100) y no evalúes el sistema hasta llegar ahí.

---

## 7. Loss Aversion (Aversión a la pérdida)

Kahneman y Tversky demostraron que **una pérdida duele ~2.5x más que una ganancia equivalente**:

$$U(\text{perder } x) \approx -2.5 \times U(\text{ganar } x)$$

**Consecuencia en trading**:
- Cortas los ganadores demasiado pronto (para "asegurar" la ganancia)
- Dejas correr los perdedores demasiado (para "no materializar" la pérdida)

Esto es exactamente lo opuesto a un buen sistema. ArpaBox combate esto con:
- SL mecánico (la pérdida se cierra automáticamente)
- Gestión pro-tendencia (dejas correr el ganador)

**Pero el sesgo ataca cuando mueves el SL manualmente, o cierras antes del TP "porque ya es suficiente".**

---

## 8. Sunk Cost Fallacy (Falacia del coste hundido)

**Error**: *"Ya he perdido 3% en este par hoy, necesito recuperarlo en el mismo par."*

**Realidad**: el mercado no te debe nada. El dinero perdido ya no existe. Cada trade nuevo es independiente.

**Cura**: nunca operes para "recuperar". Opera porque el setup existe.

---

## 9. Anchoring (Sesgo de anclaje)

**Error**: *"El EUR/USD estaba a 1.1200 hace un mes, así que 1.1000 es barato."*

**Realidad**: el precio pasado no tiene relación intrínseca con el precio futuro. "Barato" o "caro" no existen en forex sin un modelo de valor fundamental, que tu sistema no usa.

**Tu sistema evita esto**: la caja y la MM500 son relativas al precio reciente, no a niveles históricos arbitrarios.

---

## 10. Hindsight Bias (Sesgo retrospectivo)

**Error**: *"Obviamente iba a romper ahí, se veía clarísimo."*

**Realidad**: después del hecho, todo parece obvio. Pero en el momento de la decisión, la información era ambigua.

**Cura**: mantén un diario de trading con screenshots ANTES de la resolución del trade. Revísalos semanas después y verás cuántas "señales claras" no eran tan claras.

---

## 11. Regresión a la media

**Concepto**: después de un resultado extremo, el siguiente tiende a ser más cercano a la media. No por una fuerza mágica, sino por estadística pura.

**Trampa**: confundir regresión a la media con tendencia.
- "Ha subido mucho, tiene que bajar" ← puede ser regresión a la media, o puede ser tendencia nueva
- "Mi drawdown es grande, tiene que acabar" ← probablemente sí si tu sistema tiene edge, pero no por magia

**Tu sistema maneja esto correctamente**: la MM500 separa la tendencia de los movimientos extremos temporales. Dentro de la tendencia, esperas regresión a la media (retroceso al 50% de la caja). Contra la tendencia, no operas (no apuestas contra la tendencia esperando regresión).

---

## 12. Efecto Dunning-Kruger en trading

| Fase | Experiencia | Confianza | Rendimiento |
|---|---|---|---|
| Inconsciencia | 0-50 trades | Muy alta | Aleatorio |
| Realidad | 50-200 trades | Baja | Negativo |
| Aprendizaje | 200-500 trades | Moderada | Breakeven |
| Competencia | 500+ trades | Calibrada | Positivo consistente |

La mayoría de traders abandona en la fase 2-3 porque la curva de Dunning-Kruger es dolorosa. **Sobrevivir los primeros 300 trades con riesgo bajo es el objetivo #1.**

---

## 13. Resumen: sistema como protección contra ti mismo

| Sesgo | Cómo ArpaBox lo neutraliza |
|---|---|
| Gambler's fallacy | Fracción fija (1%), sin ajustes emocionales |
| Overconfidence | Checklist mecánico binario |
| Confirmation bias | Condiciones de no-operar explícitas |
| Loss aversion | SL mecánico, BE automático |
| Sunk cost | Cada trade es independiente, max 3/día |
| Recency bias | Evaluación solo en muestras > 100 trades |
| Hindsight | Diario con screenshots pre-resolución |

**El sistema no es solo una estrategia de mercado. Es una estrategia contra tu propio cerebro.**
