/** Static event catalog for alerts. */

import type { EventDefinition } from './types.js';

export const EVENT_CATALOG: EventDefinition[] = [
  // Strategy / signals
  { id: 'signal.detected', category: 'Strategy', description: 'Engine detected a Signal A or B candidate', defaultEnabled: true, severity: 'info' },
  { id: 'signal.confirmed', category: 'Strategy', description: 'Signal validated by filters', defaultEnabled: true, severity: 'info' },
  { id: 'signal.rejected', category: 'Strategy', description: 'Signal discarded by a filter', defaultEnabled: false, severity: 'debug' },
  { id: 'box.confirmed', category: 'Strategy', description: 'Box transitioned BUILDING → CONFIRMED', defaultEnabled: false, severity: 'info' },
  { id: 'box.broken', category: 'Strategy', description: 'Box was invalidated', defaultEnabled: false, severity: 'info' },

  // Orders & positions
  { id: 'order.placed', category: 'Orders', description: 'Order sent to broker', defaultEnabled: true, severity: 'info' },
  { id: 'order.filled', category: 'Orders', description: 'Order executed (entry)', defaultEnabled: true, severity: 'success' },
  { id: 'order.rejected', category: 'Orders', description: 'Broker rejected the order', defaultEnabled: true, severity: 'error' },
  { id: 'position.opened', category: 'Orders', description: 'First fill on a multi-leg entry', defaultEnabled: true, severity: 'success' },
  { id: 'position.partial_tp', category: 'Orders', description: 'Partial take profit hit', defaultEnabled: true, severity: 'success' },
  { id: 'position.sl_hit', category: 'Orders', description: 'Stop loss hit', defaultEnabled: true, severity: 'warning' },
  { id: 'position.tp_hit', category: 'Orders', description: 'Final TP hit', defaultEnabled: true, severity: 'success' },
  { id: 'position.trailing_moved', category: 'Orders', description: 'Trailing SL advanced', defaultEnabled: false, severity: 'debug' },
  { id: 'position.closed', category: 'Orders', description: 'Position fully closed', defaultEnabled: true, severity: 'info' },

  // Runs
  { id: 'run.started', category: 'Runs', description: 'Backtest/tester run started', defaultEnabled: false, severity: 'info' },
  { id: 'run.finished', category: 'Runs', description: 'Run finished with summary', defaultEnabled: true, severity: 'success' },
  { id: 'run.failed', category: 'Runs', description: 'Run aborted with error', defaultEnabled: true, severity: 'error' },

  // System
  { id: 'system.backend_down', category: 'System', description: 'Cockpit backend unreachable', defaultEnabled: true, severity: 'error' },
  { id: 'system.mt5_disconnected', category: 'System', description: 'MT5 bridge lost', defaultEnabled: true, severity: 'error' },
  { id: 'system.account_readonly', category: 'System', description: 'An enabled account became read-only', defaultEnabled: true, severity: 'warning' },
  { id: 'system.bridge_down', category: 'System', description: 'Python MT5 bridge stopped responding', defaultEnabled: true, severity: 'error' },
  { id: 'system.channel_failing', category: 'System', description: 'A delivery channel was auto-disabled', defaultEnabled: true, severity: 'warning' },

  // Sessions
  { id: 'session.london_open', category: 'Sessions', description: 'London session started (09:00 UTC)', defaultEnabled: false, severity: 'info' },
  { id: 'session.ny_open', category: 'Sessions', description: 'New York session started (15:30 UTC)', defaultEnabled: false, severity: 'info' },
  { id: 'session.window_close', category: 'Sessions', description: 'Configured trading window ended', defaultEnabled: false, severity: 'info' },
];

export function getEventDefinition(id: string): EventDefinition | undefined {
  return EVENT_CATALOG.find(e => e.id === id);
}
