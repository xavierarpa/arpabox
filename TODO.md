# TODO ArpaBox

## Prioritario
- [ ] Mejorar la Calidad de los .pine (trabajar con la IA dándole los json de los objetos para refinar sus movimientos)
- [ ] Comprobar que pine2mq5 los genere correctamente, tanto el indicator como el expert (o sea el strategy)
- [ ] Probar que opera correctamente y maneja la gestión del riesgo

## Bugs / Incompletos
- [ ] Etoro: `_modify_sl()` en `position_manager.py` es un stub con solo `pass` — implementar actualización de SL
- [ ] pine2mq5: Tuple unpacking no implementado (`codegen_mq5.py:745`) — genera solo un comentario TODO

## Testing
- [ ] Crear infraestructura de tests (`pytest`) — no hay ni un solo test en el proyecto
- [ ] Tests unitarios para el core: BoxEngine, BubbleEngine, StructureEngine, signals
- [ ] Tests unitarios para los conversores pine2py y pine2mq5
- [ ] Tests de integración para execution managers (Etoro, MT5)

## Documentación
- [ ] Crear README.md con guía de inicio rápido (instalación, configuración, uso)
- [ ] Crear `.env.example` con las variables de entorno necesarias por plataforma
- [ ] Documentar la API/CLI de cada plataforma

## TradingView
- [ ] Crear `config/parameters.json` + `config/instruments.json` (como tienen Etoro y MT5)
- [ ] Crear `requirements.txt` (usa yfinance, etc. pero no está declarado)

## CI/CD
- [ ] Configurar GitHub Actions: lint (ruff/flake8) + tests en cada push/PR
- [ ] Automatizar el deploy a MT5 en CI (o al menos validar compilación)

## Mejoras futuras
- [ ] Dashboard web para monitorizar operaciones en tiempo real (demo y real)
- [ ] Alertas por Telegram/Discord cuando se detecten señales o se abran posiciones
- [ ] Walk-forward optimization automatizado con los datos de backtest
- [ ] Comparativa cross-platform: mismos instrumentos en Etoro vs MT5 para validar consistencia
