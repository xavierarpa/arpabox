/**
 * WebSocket client for eToro real-time streaming.
 *
 * Uses native WebSocket (Node 22+ or polyfill).
 */

const WS_URL = 'wss://ws.etoro.com/ws';

type WsHandler = (payload: { topic: string; type?: string; content: unknown }) => void | Promise<void>;

export class EtoroWS {
  private apiKey: string;
  private userKey: string;
  private ws: WebSocket | null = null;
  private handlers = new Map<string, WsHandler[]>();
  private running = false;

  constructor(apiKey: string, userKey: string) {
    this.apiKey = apiKey;
    this.userKey = userKey;
  }

  // -- connection lifecycle --------------------------------------------

  async connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(WS_URL);
      this.ws.onopen = async () => {
        try {
          await this.authenticate();
          this.running = true;
          this.setupMessageLoop();
          resolve();
        } catch (e) {
          reject(e);
        }
      };
      this.ws.onerror = (e) => reject(e);
    });
  }

  private authenticate(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.ws) return reject(new Error('No WebSocket'));
      const msg = {
        id: crypto.randomUUID(),
        operation: 'Authenticate',
        data: { userKey: this.userKey, apiKey: this.apiKey },
      };
      const onMsg = (ev: MessageEvent) => {
        const resp = JSON.parse(String(ev.data));
        this.ws!.removeEventListener('message', onMsg);
        if (!resp.success) reject(new Error(`WS auth failed: ${resp.errorMessage ?? JSON.stringify(resp)}`));
        else resolve();
      };
      this.ws.addEventListener('message', onMsg);
      this.ws.send(JSON.stringify(msg));
    });
  }

  disconnect(): void {
    this.running = false;
    this.ws?.close();
    this.ws = null;
  }

  // -- subscriptions ---------------------------------------------------

  async subscribe(topics: string[], snapshot = false): Promise<void> {
    if (!this.ws) throw new Error('Not connected');
    this.ws.send(JSON.stringify({
      id: crypto.randomUUID(),
      operation: 'Subscribe',
      data: { topics, snapshot },
    }));
  }

  async unsubscribe(topics: string[]): Promise<void> {
    if (!this.ws) throw new Error('Not connected');
    this.ws.send(JSON.stringify({
      id: crypto.randomUUID(),
      operation: 'Unsubscribe',
      data: { topics },
    }));
  }

  on(topic: string, handler: WsHandler): void {
    const list = this.handlers.get(topic) ?? [];
    list.push(handler);
    this.handlers.set(topic, list);
  }

  // -- message loop ----------------------------------------------------

  private setupMessageLoop(): void {
    if (!this.ws) return;

    this.ws.onmessage = async (ev: MessageEvent) => {
      const data = JSON.parse(String(ev.data));
      for (const message of (data.messages ?? [])) {
        const topic = message.topic ?? '';
        let content = message.content;
        if (typeof content === 'string') {
          try { content = JSON.parse(content); } catch { /* keep as string */ }
        }
        const payload = { topic, type: message.type, content };
        for (const handler of this.handlers.get(topic) ?? []) await handler(payload);
        for (const handler of this.handlers.get('*') ?? []) await handler(payload);
      }
    };

    this.ws.onclose = () => {
      if (!this.running) return;
      // Auto-reconnect after 5s
      setTimeout(async () => {
        try {
          await this.connect();
          const allTopics = [...this.handlers.keys()].filter(t => t !== '*');
          if (allTopics.length) await this.subscribe(allTopics);
        } catch {
          // Retry in 10s
          setTimeout(() => this.setupMessageLoop(), 10_000);
        }
      }, 5_000);
    };
  }
}
