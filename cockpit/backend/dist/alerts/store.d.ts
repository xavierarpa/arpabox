/** Persistent storage for alerts config (channels + subscriptions).
 *
 * For simplicity v1 keeps everything in a single JSON file at the workspace
 * root: `arpabox.alerts.json`. This file contains both metadata and secrets
 * and is gitignored. The future split into TOML + credentials.toml (per the
 * design doc) can layer on top of this without changing the public API.
 */
import { AlertsConfig, Channel, ChannelPublic, Subscription } from './types.js';
export declare function loadConfig(): AlertsConfig;
export declare function saveConfig(cfg: AlertsConfig): void;
export declare function listChannels(): Channel[];
export declare function getChannel(id: string): Channel | undefined;
export declare function maskChannel(c: Channel): ChannelPublic;
export declare function upsertChannel(channel: Channel): void;
export declare function deleteChannel(id: string): boolean;
export declare function listSubscriptions(): Subscription[];
export declare function replaceSubscriptions(subs: Subscription[]): void;
export declare function isSubscribed(eventId: string, channelId: string): boolean;
export declare function recordChannelDelivery(channelId: string, ok: boolean, error?: string): void;
export declare function resetCache(): void;
