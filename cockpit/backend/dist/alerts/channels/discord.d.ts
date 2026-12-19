/** Discord channel — send message via incoming webhook. */
import type { DiscordChannel, AlertEvent } from '../types.js';
export declare function sendDiscord(channel: DiscordChannel, event: AlertEvent): Promise<void>;
export declare function testDiscord(channel: DiscordChannel): Promise<void>;
