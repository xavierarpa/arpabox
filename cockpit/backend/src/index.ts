/** ArpaBox Cockpit Backend — Hono server. */

import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { serveStatic } from '@hono/node-server/serve-static';
import { createNodeWebSocket } from '@hono/node-ws';
import { getSettings } from './config.js';

import health from './api/health.js';
import config from './api/config.js';
import accounts from './api/accounts.js';
import dashboard from './api/dashboard.js';
import logs from './api/logs.js';
import backtest from './api/backtest.js';
import pines from './api/pines.js';
import simulator from './api/simulator.js';
import economicCalendar from './api/economic-calendar.js';
import tools from './api/tools.js';
import mt5 from './api/mt5.js';
import alerts from './api/alerts.js';
import operate from './api/operate.js';
import { registerMt5StreamRoutes } from './api/mt5-stream.js';
import { shutdownTerminalManager, autoRegisterMt5Accounts, autoConnectMt5AccountsOnStartup } from './mt5/index.js';
import { shutdownOperateManager } from './operate/manager.js';

const app = new Hono();
const settings = getSettings();

const { injectWebSocket, upgradeWebSocket } = createNodeWebSocket({ app });

// ── CORS ────────────────────────────────────────────────────────────────────

app.use('*', cors({ origin: settings.corsOrigins }));

// ── API Routes ──────────────────────────────────────────────────────────────

app.route('/api', health);
app.route('/api/config', config);
app.route('/api/accounts', accounts);
app.route('/api', dashboard);           // /api/dashboard/summary
app.route('/api/logs', logs);
app.route('/api', backtest);            // /api/backtest/*
app.route('/api/pines', pines);
app.route('/api', simulator);           // /api/simulator/*
app.route('/api', economicCalendar);    // /api/economic-calendar/*
app.route('/api/tools', tools);
app.route('/api/mt5', mt5);
app.route('/api/alerts', alerts);
app.route('/api/operate', operate);

app.all('/api/*', c => c.json({ error: 'API route not found' }, 404));

// ── WebSocket routes ────────────────────────────────────────────────────────

registerMt5StreamRoutes(app, upgradeWebSocket);

// ── Static — serve Angular dist ─────────────────────────────────────────────

app.use('/*', serveStatic({ root: '../frontend/dist/frontend/browser' }));

// ── Fallback → index.html (Angular SPA) ─────────────────────────────────────

app.get('*', serveStatic({ root: '../frontend/dist/frontend/browser', path: 'index.html' }));

// ── Start ───────────────────────────────────────────────────────────────────

const port = settings.port;
console.log(`ArpaBox Cockpit → http://localhost:${port}`);
const server = serve({ fetch: app.fetch, port });
injectWebSocket(server);

void (async () => {
  try {
    // Run MT5 startup phases in order. Auto-connect must see the final
    // auto-registered in-memory state or it can race and relaunch a healthy bridge.
    await autoRegisterMt5Accounts();
    await autoConnectMt5AccountsOnStartup();
  } catch (err) {
    console.error('[MT5] Startup bootstrap failed:', err);
  }
})();

process.on('SIGINT', async () => {
  await shutdownOperateManager();
  await shutdownTerminalManager();
  process.exit(0);
});
process.on('SIGTERM', async () => {
  await shutdownOperateManager();
  await shutdownTerminalManager();
  process.exit(0);
});
process.on('SIGHUP', async () => {
  await shutdownOperateManager();
  await shutdownTerminalManager();
  process.exit(0);
});
