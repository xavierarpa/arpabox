/**
 * WebSocket client for eToro real-time streaming.
 *
 * Uses native WebSocket (Node 22+ or polyfill).
 */
type WsHandler = (payload: {
    topic: string;
    type?: string;
    content: unknown;
}) => void | Promise<void>;
export declare class EtoroWS {
    private apiKey;
    private userKey;
    private ws;
    private handlers;
    private running;
    constructor(apiKey: string, userKey: string);
    connect(): Promise<void>;
    private authenticate;
    disconnect(): void;
    subscribe(topics: string[], snapshot?: boolean): Promise<void>;
    unsubscribe(topics: string[]): Promise<void>;
    on(topic: string, handler: WsHandler): void;
    private setupMessageLoop;
}
export {};
