/** Static event catalog for alerts. */
import type { EventDefinition } from './types.js';
export declare const EVENT_CATALOG: EventDefinition[];
export declare function getEventDefinition(id: string): EventDefinition | undefined;
