/** Health check endpoint. */

import { Hono } from 'hono';

const VERSION = '0.1.0';

const health = new Hono();

health.get('/health', (c) => c.json({ status: 'ok', version: VERSION }));

export default health;
