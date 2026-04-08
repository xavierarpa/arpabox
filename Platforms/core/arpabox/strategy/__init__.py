# Tipos compartidos (usados por agent, analysis, execution, backtest)
from .types import Box, BoxPhase, Candle, Direction
from .signals import Signal, SignalType
from .trend import Trend
from .risk import calculate_lot_size, FragmentedOrder
from .session_filter import in_trading_session
