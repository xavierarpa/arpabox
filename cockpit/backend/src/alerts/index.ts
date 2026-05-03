/** Public entry point of the alerts module. */

export { emitAlert } from './bus.js';
export { EVENT_CATALOG, getEventDefinition } from './events.js';
export {
  listChannels,
  getChannel,
  upsertChannel,
  deleteChannel,
  listSubscriptions,
  replaceSubscriptions,
  maskChannel,
} from './store.js';
export { listFeed, unreadCount, markAllRead } from './feed.js';
export type {
  AlertEvent,
  Channel,
  ChannelPublic,
  ChannelType,
  FeedEntry,
  Severity,
  Subscription,
  EventDefinition,
} from './types.js';
