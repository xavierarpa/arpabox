/** Telegram channel — send message via Bot API. */
import type { TelegramChannel, AlertEvent } from '../types.js';
export declare function sendTelegram(channel: TelegramChannel, event: AlertEvent): Promise<void>;
export interface DetectedChat {
    id: string;
    title: string;
    type: string;
}
export interface BotIdentity {
    username: string;
    firstName: string;
}
/**
 * Calls Telegram getMe to validate token and return the bot username.
 * Throws on invalid token.
 */
export declare function getBotIdentity(botToken: string): Promise<BotIdentity>;
/**
 * Calls Telegram getUpdates to discover chats that have messaged the bot recently.
 * Returns deduped list of chats by id.
 */
export declare function detectChats(botToken: string): Promise<DetectedChat[]>;
export declare function testTelegram(channel: TelegramChannel): Promise<void>;
