# Recursos Gratuitos de awesome-pinescript para ArpaBox

Fuente: https://github.com/pinecoders/awesome-pinescript

---

## Alta Relevancia

### 1. TradingView-Screener (Python)
- **Repo**: https://github.com/shner-elmo/TradingView-Screener
- **Stars**: 896 | **Licencia**: MIT | **Estado**: Activo (v3.1.0, Feb 2026)
- **Qué es**: Wrapper Python del endpoint `/screener` de TradingView. Sin scraping, API directa.
- **Features**:
  - 3000+ campos: OHLC, indicadores técnicos, fundamentales
  - Timeframes: 1m, 5m, 15m, 30m, 1h, 2h, 4h, 1d, 1w, 1mo — mezclables por campo
  - Filtrado SQL-like con AND/OR: `col('relative_volume_10d_calc') > 1.2`
  - Mercados: stocks, crypto, forex, CFDs, futures, bonds
  - Datos real-time con cookies de sesión TV (incluso cuenta gratuita)
- **Uso en ArpaBox**: Pre-screener para filtrar instrumentos antes de aplicar BoxEngine. Escanear pares forex con mayor volumen relativo en sesión de Londres/NY.
- **Instalación**: `pip install tradingview-screener`

### 2. ICT Killzones + Pivots [TFO] (Pine Script)
- **Link**: https://www.tradingview.com/script/nW5oGfdO-ICT-Killzones-Pivots-TFO/
- **Boosts**: 44K | **Open-source** | **Estado**: Activo (última update Mar 2025)
- **Qué es**: Identificador de sesiones ICT con highs/lows almacenados como pivots extendidos hasta invalidación.
- **Features**:
  - 5 killzones/sesiones con tiempos y labels customizables
  - Pivots auto-ajustados que se extienden hasta ser tradeados
  - Tabla de rangos por sesión + promedios
  - Midpoints de killzones, D/W/M separators, open lines
  - Cutoff time para limpieza visual
- **Uso en ArpaBox**: Referencia directa para mejorar detección de sesiones en `ArpaBox_Indicator.pine`. Los pivots de killzone son conceptualmente idénticos a los extremos de caja. El código puede servir para añadir contexto de sesión (London 09-10, NY 15:30-16:30) a las cajas.

### 3. Digital Signal Processing Guide (alexgrover)
- **Link**: https://www.pinecoders.com/techniques/dsp/
- **Licencia**: Libre | **Autor**: alexgrover (TradingView)
- **Qué es**: Guía completa de DSP aplicado a Pine Script con implementaciones copiables.
- **Técnicas aplicables a ArpaBox**:
  - **SNR** = `sma(input,length)/stdev(input,length)` → Métrica de calidad de consolidación de caja. SNR alto = caja limpia.
  - **Estimación de período** → Adaptación automática del lookback de cajas según ciclo dominante.
  - **Butterworth 3-pole** → Suavizado superior a SMA para detección de swings en BoxEngine.
  - **Band-pass** = `sma(input,length/2) - sma(input,length)` → Aislar frecuencia donde viven las cajas.
  - **Tip lag reducido**: `2*input - input[length/2]` como input → Menos lag en MA500 (filtro macro).
  - **Gaussian FIR** → Filtro simétrico para swing detection sin distorsión de fase.
  - **White noise generator** → Útil para simulaciones Monte Carlo en backtesting.

### 4. TradingView-Webhook-Bot (Python)
- **Repo**: https://github.com/fabston/TradingView-Webhook-Bot
- **Stars**: 1.7K | **Licencia**: MIT | **Dockerizable**
- **Qué es**: Flask webhook receiver que envía alertas de TV a Telegram, Discord, Slack, Twitter, Email.
- **Features**:
  - Canales habilitables/deshabilitables en config
  - Routing dinámico a diferentes canales Telegram/Discord por alerta
  - Soporte de variables TV: `{{close}}`, `{{ticker}}`, `{{exchange}}`
- **Uso en ArpaBox**: Capa de notificaciones en tiempo real. `ArpaBox_Strategy.pine` dispara alert → webhook → Telegram. Monitoreo remoto de Signal A/B.
- **Setup**: Flask en VPS, configurar webhook URL en TV alerts.

### 5. Liquidity Sentiment Profile (LuxAlgo) (Pine Script)
- **Link**: https://www.tradingview.com/script/asr7nOb2-Liquidity-Sentiment-Profile-LuxAlgo/
- **Gratuito en TradingView** | **Open-source**
- **Qué es**: Combina PRECIO + VOLUMEN en perfiles por periodo anclado. Muestra distribución de liquidez y sentiment por nivel de precio.
- **Uso en ArpaBox**: Validar cajas de consolidación — una caja con perfil de volumen concentrado en niveles Fibonacci (0.5, 0.618, 0.764) es más fiable que una con volumen disperso.

### 6. Quantium Signal (Python)
- **Repo**: https://github.com/quantium-ai/signal
- **Stars**: 11 | **Licencia**: MIT | **Estado**: Beta (v0.1.0-beta)
- **Qué es**: SMTP server self-hosted que intercepta alertas de TV sin plan Premium. Usa el campo "alternative email for alerts" de TV.
- **Cómo funciona**: Configuras DNS de tu dominio → instala el paquete → TV envía email de alerta → tu server lo recibe → ejecuta webhook.
- **Uso en ArpaBox**: Alertas de TV gratuitas sin suscripción Essential ($14.95/mo). **Riesgo**: muy nuevo y solo 1 contributor.
- **Instalación**: `pip install quantium-signal`

---

## Relevancia Media

### 7. tradingview-pinescript-indicators (colección)
- **Repo**: https://github.com/everget/tradingview-pinescript-indicators
- **Stars**: 809 | **Licencia**: GPL-3.0
- **Qué es**: Colección organizada de indicadores Pine: `trailing_stops/`, `volatility/`, `volume/`, `oscillators/`, `bands_and_channels/`.
- **Uso en ArpaBox**: Referencia para trailing stops (ArpaBox usa trailing con TP abierto) y estudios de volatilidad (complemento a box width).

### 8. Pine Script VS Code Extension
- **Repo**: https://github.com/pine-language-tools/pine-script-visual-studio-code
- **Gratuito** | Extensión VS Code
- **Qué es**: Syntax highlighting y features para Pine Script v5/v6 en VS Code.
- **Uso en ArpaBox**: Mejora DX al editar `ArpaBox_Indicator.pine` y `ArpaBox_Strategy.pine`.

### 9. Pine Coders Utils
- **Repo**: https://github.com/pinecoders/pine-utils
- **Qué es**: Snippets reutilizables, tricks y tips para Pine Script.
- **Uso en ArpaBox**: Referencia rápida para patrones comunes en Pine.

### 10. Repainting Documentation
- **Link**: https://www.tradingview.com/pine-script-docs/en/v5/concepts/Repainting.html
- **Qué es**: Documentación oficial sobre repainting en Pine Script.
- **Uso en ArpaBox**: Auditar que `ArpaBox_Indicator.pine` no repinte. ArpaBox usa datos confirmados por barra, pero vale auditar `request.security()` y condiciones de alerta.

---

## Recursos Educativos Gratuitos

| Recurso | Link | Utilidad |
|---------|------|----------|
| PineCoders FAQ | https://www.pinecoders.com/faq_and_code/ | Soluciones a problemas comunes |
| Kodify tutorials | https://kodify.net/tradingview-programming-articles/ | Tutoriales Pine para todos los niveles |
| PineCoders coding conventions | https://www.pinecoders.com/coding_conventions/ | Estilo de código Pine |
| Stack Overflow [pine-script] | https://stackoverflow.com/questions/tagged/pine-script | Q&A |
| Pine Script v6 Manual | https://www.tradingview.com/pine-script-docs/welcome/ | Documentación oficial |
