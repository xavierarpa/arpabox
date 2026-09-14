// MT5 Terminal Health — Periodic health checks for running EA instances
const HEALTH_TIMEOUT_MS = 5000;
export class BridgeHttpError extends Error {
    status;
    responseBody;
    constructor(path, status, responseBody) {
        super(`Bridge POST ${path} failed (${status}): ${responseBody}`);
        this.status = status;
        this.responseBody = responseBody;
    }
}
export async function checkHealth(instance) {
    const url = `http://127.0.0.1:${instance.port}/api/health`;
    const headers = {};
    if (instance.authToken) {
        headers['X-Auth-Token'] = instance.authToken;
    }
    try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), HEALTH_TIMEOUT_MS);
        const res = await fetch(url, { headers, signal: controller.signal });
        clearTimeout(timeout);
        if (!res.ok)
            return null;
        return (await res.json());
    }
    catch {
        return null;
    }
}
export async function bridgeCall(instance, path) {
    const url = `http://127.0.0.1:${instance.port}${path}`;
    const headers = {};
    if (instance.authToken) {
        headers['X-Auth-Token'] = instance.authToken;
    }
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(10_000) });
    if (!res.ok) {
        const body = await res.text();
        throw new Error(`Bridge call ${path} failed (${res.status}): ${body}`);
    }
    return (await res.json());
}
export async function bridgePost(instance, path, body) {
    const url = `http://127.0.0.1:${instance.port}${path}`;
    const headers = { 'Content-Type': 'application/json' };
    if (instance.authToken) {
        headers['X-Auth-Token'] = instance.authToken;
    }
    // A timeout is an unknown write outcome, not a retryable rejection.
    const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(10_000) });
    if (!res.ok) {
        const text = await res.text();
        throw new BridgeHttpError(path, res.status, text);
    }
    return (await res.json());
}
