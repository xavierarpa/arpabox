/** ArpaBox Cockpit Backend — Hono server. */

import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { serveStatic } from '@hono/node-server/serve-static';
import { getSettings } from './config.js';

import health from './api/health.js';
import config from './api/config.js';
import accounts from './api/accounts.js';
import dashboard from './api/dashboard.js';
import logs from './api/logs.js';
import backtest from './api/backtest.js';
import pines from './api/pines.js';
import simulator from './api/simulator.js';
import tools from './api/tools.js';
import mt5 from './api/mt5.js';
<<<<<<< Updated upstream
import { shutdownTerminalManager, autoRegisterMt5Accounts } from './mt5/index.js';
=======
import { shutdownTerminalManager, autoRegisterMt5Accounts, autoConnectMt5AccountsOnStartup } from './mt5/index.js';
>>>>>>> Stashed changes

const app = new Hono();
const settings = getSettings();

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
app.route('/api/tools', tools);
app.route('/api/mt5', mt5);

// ── Static — serve Angular dist ─────────────────────────────────────────────

app.use('/*', serveStatic({ root: '../frontend/dist/frontend/browser' }));

// ── Fallback → index.html (Angular SPA) ─────────────────────────────────────

app.get('*', serveStatic({ root: '../frontend/dist/frontend/browser', path: 'index.html' }));

// ── Start ───────────────────────────────────────────────────────────────────

const port = settings.port;
console.log(`ArpaBox Cockpit → http://localhost:${port}`);
serve({ fetch: app.fetch, port });

// Auto-register MT5 accounts with configured bridge ports
autoRegisterMt5Accounts().catch((err) =>
  console.error('[MT5] Auto-register failed:', err),
);

<<<<<<< Updated upstream
=======
// Proactively connect MT5 accounts so cockpit startup does not wait for the first request.
autoConnectMt5AccountsOnStartup().catch((err) =>
  console.error('[MT5] Startup auto-connect failed:', err),
);

>>>>>>> Stashed changes
process.on('SIGINT', async () => {
  await shutdownTerminalManager();
  process.exit(0);
});
process.on('SIGTERM', async () => {
  await shutdownTerminalManager();
  process.exit(0);
});
