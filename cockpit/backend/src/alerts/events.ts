/** Static event catalog for alerts. */

import type { EventDefinition } from './types.js';

const definitions: EventDefinition[] = [
  // Strategy / signals
  { id: 'signal.detected', category: 'Strategy', description: 'Autonomous Pine strategy emitted an entry signal', defaultEnabled: true, severity: 'info' },
  { id: 'signal.confirmed', category: 'Strategy', description: 'Signal validated by filters', defaultEnabled: true, severity: 'info' },
  { id: 'signal.rejected', category: 'Strategy', description: 'Signal discarded by a filter', defaultEnabled: false, severity: 'debug' },
  { id: 'box.confirmed', category: 'Strategy', description: 'Box transitioned BUILDING → CONFIRMED', defaultEnabled: false, severity: 'info' },
  { id: 'box.broken', category: 'Strategy', description: 'Box was invalidated', defaultEnabled: false, severity: 'info' },

  // Orders & positions
  { id: 'order.placed', category: 'Orders', description: 'Broker accepted an order; a pending order may not be filled yet', defaultEnabled: true, severity: 'info' },
  { id: 'order.filled', category: 'Orders', description: 'Order executed (entry)', defaultEnabled: true, severity: 'success' },
  { id: 'order.rejected', category: 'Orders', description: 'Broker rejected the order', defaultEnabled: true, severity: 'error' },
  { id: 'position.opened', category: 'Orders', description: 'First fill on a multi-leg entry', defaultEnabled: true, severity: 'success' },
  { id: 'position.partial_tp', category: 'Orders', description: 'Partial take profit hit', defaultEnabled: true, severity: 'success' },
  { id: 'position.sl_hit', category: 'Orders', description: 'Stop loss hit', defaultEnabled: true, severity: 'warning' },
  { id: 'position.tp_hit', category: 'Orders', description: 'Final TP hit', defaultEnabled: true, severity: 'success' },
  { id: 'position.trailing_moved', category: 'Orders', description: 'Operate confirmed a protective stop update', defaultEnabled: false, severity: 'debug' },
  { id: 'position.closed', category: 'Orders', description: 'Operate confirmed an owned position closure', defaultEnabled: true, severity: 'info' },

  // Runs
  { id: 'run.started', category: 'Runs', description: 'Backtest/tester run started', defaultEnabled: false, severity: 'info' },
  { id: 'run.finished', category: 'Runs', description: 'Run finished with summary', defaultEnabled: true, severity: 'success' },
  { id: 'run.failed', category: 'Runs', description: 'Run aborted with error', defaultEnabled: true, severity: 'error' },

  // Autonomous execution
  { id: 'operate.started', category: 'Operate', description: 'Autonomous session started', defaultEnabled: true, severity: 'success' },
  { id: 'operate.paused', category: 'Operate', description: 'Autonomous entries paused', defaultEnabled: true, severity: 'warning' },
  { id: 'operate.resumed', category: 'Operate', description: 'Autonomous entries resumed', defaultEnabled: true, severity: 'info' },
  { id: 'operate.stopped', category: 'Operate', description: 'Autonomous session stopped; review broker exposure', defaultEnabled: true, severity: 'info' },
  { id: 'operate.interrupted', category: 'Operate', description: 'Backend restart interrupted a session; broker positions may remain', defaultEnabled: true, severity: 'error' },
  { id: 'operate.failed', category: 'Operate', description: 'Autonomous session failed or became unhealthy', defaultEnabled: true, severity: 'error' },

  // System
  { id: 'system.backend_down', category: 'System', description: 'Cockpit backend unreachable', defaultEnabled: true, severity: 'error' },
  { id: 'system.mt5_disconnected', category: 'System', description: 'MT5 bridge lost', defaultEnabled: true, severity: 'error' },
  { id: 'system.account_readonly', category: 'System', description: 'An enabled account became read-only', defaultEnabled: true, severity: 'warning' },
  { id: 'system.bridge_down', category: 'System', description: 'Python MT5 bridge stopped responding', defaultEnabled: true, severity: 'error' },
  { id: 'system.channel_failing', category: 'System', description: 'A delivery channel was auto-disabled', defaultEnabled: true, severity: 'warning' },
  { id: 'system.test', category: 'System', description: 'Manual alert test from Cockpit', defaultEnabled: true, severity: 'info' },

  // Sessions
  { id: 'session.london_open', category: 'Sessions', description: 'London session started (09:00 UTC)', defaultEnabled: false, severity: 'info' },
  { id: 'session.ny_open', category: 'Sessions', description: 'New York session started (15:30 UTC)', defaultEnabled: false, severity: 'info' },
  { id: 'session.window_close', category: 'Sessions', description: 'Configured trading window ended', defaultEnabled: false, severity: 'info' },
];

const OPERATE_EVENT_IDS = new Set([
  'signal.detected', 'order.placed', 'order.rejected', 'position.closed', 'position.trailing_moved',
]);

export const EVENT_CATALOG: EventDefinition[] = definitions.map(event => ({
  ...event,
  source: event.id.startsWith('operate.') || OPERATE_EVENT_IDS.has(event.id) ? 'Operate'
    : event.id.startsWith('run.') ? 'Tester'
    : event.id === 'system.channel_failing' ? 'Alert delivery'
    : event.id === 'system.test' ? 'Manual test'
    : 'Not wired',
}));

export function getEventDefinition(id: string): EventDefinition | undefined {
  return EVENT_CATALOG.find(e => e.id === id);
}
