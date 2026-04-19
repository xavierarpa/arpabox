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

// ── Static — serve Angular dist ─────────────────────────────────────────────

app.use('/*', serveStatic({ root: '../frontend/dist/frontend/browser' }));

// ── Fallback → index.html (Angular SPA) ─────────────────────────────────────

app.get('*', serveStatic({ root: '../frontend/dist/frontend/browser', path: 'index.html' }));

// ── Start ───────────────────────────────────────────────────────────────────

const port = settings.port;
console.log(`ArpaBox Cockpit → http://localhost:${port}`);
serve({ fetch: app.fetch, port });
