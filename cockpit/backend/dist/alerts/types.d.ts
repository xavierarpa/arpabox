/** Alerts module — shared types. */
export type Severity = 'debug' | 'info' | 'success' | 'warning' | 'error';
export type ChannelType = 'inapp' | 'telegram' | 'discord';
export type ChannelStatus = 'unverified' | 'ok' | 'failing';
export interface ChannelBase {
    id: string;
    type: ChannelType;
    name: string;
    enabled: boolean;
    status: ChannelStatus;
    lastDeliveryAt?: string;
    lastError?: string;
    failureCount: number;
}
export interface TelegramConfig {
    botToken: string;
    chatId: string;
}
export interface DiscordConfig {
    webhookUrl: string;
}
export interface InAppChannel extends ChannelBase {
    type: 'inapp';
}
export interface TelegramChannel extends ChannelBase {
    type: 'telegram';
    config: TelegramConfig;
}
export interface DiscordChannel extends ChannelBase {
    type: 'discord';
    config: DiscordConfig;
}
export type Channel = InAppChannel | TelegramChannel | DiscordChannel;
/** Public-safe channel: secrets masked. */
export type ChannelPublic = Omit<Channel, 'config'> & {
    config?: {
        masked: string;
    };
};
export interface Subscription {
    eventId: string;
    channelId: string;
    enabled: boolean;
}
export interface AlertsConfig {
    channels: Channel[];
    subscriptions: Subscription[];
}
export interface EventDefinition {
    id: string;
    category: string;
    description: string;
    defaultEnabled: boolean;
    severity: Severity;
    source?: string;
}
export interface AlertEvent {
    id: string;
    eventDefId: string;
    severity: Severity;
    category: string;
    title: string;
    message: string;
    payload?: Record<string, unknown>;
    createdAt: string;
}
export interface FeedEntry extends AlertEvent {
    read: boolean;
    dispatchError?: string;
    deliveries: Array<{
        channelId: string;
        channelName: string;
        channelType: ChannelType;
        status: 'ok' | 'failed' | 'skipped' | 'pending';
        error?: string;
        at: string;
    }>;
}
export declare const INAPP_CHANNEL_ID = "inapp";
