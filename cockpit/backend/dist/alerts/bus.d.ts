/** Alerts bus — public emit() API + dispatcher.
 *
 * Other modules call `emitAlert({ ... })`. The dispatcher:
 *   1. Resolves the event definition (severity, category) from the catalog.
 *   2. Iterates through enabled channels matching subscriptions.
 *   3. Delivers to each channel with retry/backoff.
 *   4. Always writes a feed entry, even if all external channels fail.
 *
 * Idempotency: callers can pass an `eventUid`. If already seen within the
 * dedupe window, the call is silently dropped.
 */
import type { Severity } from './types.js';
export interface EmitInput {
    eventDefId: string;
    title: string;
    message: string;
    severity?: Severity;
    payload?: Record<string, unknown>;
    eventUid?: string;
}
export declare function recordDeliveryResult(channelId: string, ok: boolean, error?: string): void;
export declare function emitAlert(input: EmitInput): Promise<void>;
