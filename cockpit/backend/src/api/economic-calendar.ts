import { Hono } from 'hono';

const economicCalendar = new Hono();

const LOCALE = 'en-GB';
const FEED_URL = 'https://nfs.faireconomy.media/ff_calendar_thisweek.xml';
const FEED_TTL_MS = 5 * 60_000;
const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

type ImpactLevel = 'Holiday' | 'Low' | 'Medium' | 'High' | 'Non-Economic' | 'Unknown';

interface RawCalendarEvent {
  id: string;
  title: string;
  currency: string;
  date: string;
  time: string;
  impact: ImpactLevel;
  forecast: string | null;
  previous: string | null;
  url: string | null;
  startsAtUtc: string | null;
}

interface FeedCache {
  expiresAt: number;
  fetchedAt: string;
  events: RawCalendarEvent[];
}

interface LocalDateParts {
  year: string;
  month: string;
  day: string;
}

const IMPACT_RANK: Record<ImpactLevel, number> = {
  Unknown: 0,
  'Non-Economic': 1,
  Holiday: 1,
  Low: 2,
  Medium: 3,
  High: 4,
};

const CURRENCY_INSTRUMENT_MAP: Record<string, string[]> = {
  AUD: ['AUDUSD', 'AUDJPY', 'XAUUSD'],
  CAD: ['USDCAD', 'CADJPY', 'WTI'],
  CHF: ['USDCHF', 'EURCHF', 'Gold'],
  CNY: ['USDCNH', 'CNH crosses', 'China equities'],
  EUR: ['EURUSD', 'EURGBP', 'EURJPY'],
  GBP: ['GBPUSD', 'EURGBP', 'GBPJPY'],
  JPY: ['USDJPY', 'EURJPY', 'GBPJPY'],
  NZD: ['NZDUSD', 'AUDNZD', 'NZDJPY'],
  USD: ['EURUSD', 'GBPUSD', 'USDJPY', 'XAUUSD', 'DXY', 'US Indices'],
};

let feedCache: FeedCache | null = null;

function decodeXmlText(value: string | null): string | null {
  if (!value) return null;
  const cleaned = value.trim();
  if (!cleaned) return null;
  return cleaned
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'");
}

function extractTag(block: string, tag: string): string | null {
  const fullTag = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'i').exec(block);
  if (fullTag) {
    return decodeXmlText(
      fullTag[1]
        .replace(/^<!\[CDATA\[/i, '')
        .replace(/\]\]>$/i, ''),
    );
  }

  const selfClosing = new RegExp(`<${tag}\s*/>`, 'i');
  if (selfClosing.test(block)) return null;

  return null;
}

function parseImpact(value: string | null): ImpactLevel {
  switch ((value ?? '').trim()) {
    case 'Holiday':
      return 'Holiday';
    case 'Low':
      return 'Low';
    case 'Medium':
      return 'Medium';
    case 'High':
      return 'High';
    case 'Non-Economic':
      return 'Non-Economic';
    default:
      return 'Unknown';
  }
}

function toEventId(url: string | null, date: string, time: string, currency: string, title: string): string {
  const fromUrl = url?.match(/\/calendar\/([^/?#]+)/)?.[1]?.trim();
  if (fromUrl) return fromUrl;
  return `${date}-${time}-${currency}-${title}`
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, '-')
    .replaceAll(/(^-|-$)/g, '');
}

function parseUtcDateTime(dateText: string, timeText: string): string | null {
  const dateMatch = /^(\d{2})-(\d{2})-(\d{4})$/.exec(dateText.trim());
  const timeMatch = /^(\d{1,2}):(\d{2})(am|pm)$/i.exec(timeText.trim());
  if (!dateMatch || !timeMatch) return null;

  const month = Number(dateMatch[1]);
  const day = Number(dateMatch[2]);
  const year = Number(dateMatch[3]);
  let hour = Number(timeMatch[1]) % 12;
  const minute = Number(timeMatch[2]);
  if (timeMatch[3].toLowerCase() === 'pm') hour += 12;

  return new Date(Date.UTC(year, month - 1, day, hour, minute, 0, 0)).toISOString();
}

function parseWeekDate(dateText: string): string | null {
  const match = /^(\d{2})-(\d{2})-(\d{4})$/.exec(dateText.trim());
  if (!match) return null;
  const month = Number(match[1]);
  const day = Number(match[2]);
  const year = Number(match[3]);
  return `${year.toString().padStart(4, '0')}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
}

function localDateParts(date: Date, timeZone: string): LocalDateParts {
  const parts = new Intl.DateTimeFormat(LOCALE, {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const map = new Map(parts.map(part => [part.type, part.value]));
  return {
    year: map.get('year') ?? '0000',
    month: map.get('month') ?? '01',
    day: map.get('day') ?? '01',
  };
}

function localDateKey(date: Date, timeZone: string): string {
  const parts = localDateParts(date, timeZone);
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function localDateLabel(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat(LOCALE, {
    timeZone,
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  }).format(date);
}

function localTimeLabel(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat(LOCALE, {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date);
}

function instrumentsForCurrency(currency: string): string[] {
  return CURRENCY_INSTRUMENT_MAP[currency] ?? [currency];
}

function isValidDateKey(value: string | null): value is string {
  return Boolean(value && DATE_KEY_RE.test(value));
}

function withinRange(dateKey: string, from: string | null, to: string | null): boolean {
  if (from && dateKey < from) return false;
  if (to && dateKey > to) return false;
  return true;
}

async function loadFeedEvents(): Promise<FeedCache> {
  const now = Date.now();
  if (feedCache && feedCache.expiresAt > now) return feedCache;

  const response = await fetch(FEED_URL, {
    headers: {
      'User-Agent': 'ArpaBox-Cockpit/0.1 (+https://arpabox.local)',
      Accept: 'application/xml,text/xml;q=0.9,*/*;q=0.8',
    },
  });

  if (!response.ok) {
    if (feedCache) return feedCache;
    throw new Error(`Economic calendar feed returned ${response.status}`);
  }

  const xml = new TextDecoder('windows-1252').decode(await response.arrayBuffer());
  const events: RawCalendarEvent[] = [];
  const eventRegex = /<event>([\s\S]*?)<\/event>/gi;

  for (const match of xml.matchAll(eventRegex)) {
    const block = match[1];
    const title = extractTag(block, 'title') ?? 'Untitled event';
    const currency = (extractTag(block, 'country') ?? 'N/A').toUpperCase();
    const date = extractTag(block, 'date') ?? '';
    const time = extractTag(block, 'time') ?? '';
    const url = extractTag(block, 'url');

    events.push({
      id: toEventId(url, date, time, currency, title),
      title,
      currency,
      date,
      time,
      impact: parseImpact(extractTag(block, 'impact')),
      forecast: extractTag(block, 'forecast'),
      previous: extractTag(block, 'previous'),
      url,
      startsAtUtc: parseUtcDateTime(date, time),
    });
  }

  feedCache = {
    expiresAt: now + FEED_TTL_MS,
    fetchedAt: new Date(now).toISOString(),
    events,
  };
  return feedCache;
}

economicCalendar.get('/economic-calendar/events', async (c) => {
  const timezone = c.req.query('timezone') ?? 'UTC';
  const from = c.req.query('from') ?? null;
  const to = c.req.query('to') ?? null;
  const includeHolidays = c.req.query('includeHolidays') !== 'false';

  try {
    new Intl.DateTimeFormat(LOCALE, { timeZone: timezone }).format(new Date());
  } catch {
    return c.json({ error: `Invalid timezone: ${timezone}` }, 400);
  }

  if (from && !isValidDateKey(from)) {
    return c.json({ error: `Invalid from date: ${from}` }, 400);
  }
  if (to && !isValidDateKey(to)) {
    return c.json({ error: `Invalid to date: ${to}` }, 400);
  }

  try {
    const feed = await loadFeedEvents();
    const now = new Date();
    const events = feed.events
      .map(event => {
        const startsAt = event.startsAtUtc ? new Date(event.startsAtUtc) : null;
        const fallbackDateKey = parseWeekDate(event.date) ?? '';
        const normalizedDateKey = startsAt ? localDateKey(startsAt, timezone) : fallbackDateKey;

        return {
          ...event,
          actual: null,
          impactRank: IMPACT_RANK[event.impact],
          localDateKey: normalizedDateKey,
          localDateLabel: startsAt ? localDateLabel(startsAt, timezone) : fallbackDateKey,
          localTimeLabel: startsAt ? localTimeLabel(startsAt, timezone) : event.time,
          isAllDay: event.time.toLowerCase() === 'all day',
          isTentative: event.time.toLowerCase() === 'tentative',
          isPast: startsAt ? startsAt.getTime() < now.getTime() : normalizedDateKey < localDateKey(now, timezone),
          instruments: instrumentsForCurrency(event.currency),
        };
      })
      .filter(event => includeHolidays || event.impact !== 'Holiday')
      .filter(event => withinRange(event.localDateKey, from, to))
      .sort((left, right) => {
        const leftTs = left.startsAtUtc ? new Date(left.startsAtUtc).getTime() : Number.MAX_SAFE_INTEGER;
        const rightTs = right.startsAtUtc ? new Date(right.startsAtUtc).getTime() : Number.MAX_SAFE_INTEGER;
        if (left.localDateKey !== right.localDateKey) {
          return left.localDateKey.localeCompare(right.localDateKey);
        }
        if (leftTs !== rightTs) return leftTs - rightTs;
        return right.impactRank - left.impactRank;
      });

    const weekStart = events[0]?.localDateKey ?? from ?? null;
    const weekEnd = events.at(-1)?.localDateKey ?? to ?? null;

    return c.json({
      source: {
        id: 'forex-factory-weekly-feed',
        label: 'Forex Factory Weekly Feed',
        actualAvailable: false,
        ftmoAuthenticated: false,
        note: 'FTMO requires an authenticated session. Public mode uses the weekly Forex Factory feed and exposes severity, forecast, previous, and source links.',
      },
      generatedAt: new Date().toISOString(),
      fetchedAt: feed.fetchedAt,
      timezone,
      week: {
        startsAt: weekStart,
        endsAt: weekEnd,
      },
      events,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown economic calendar error';
    return c.json({ error: message }, 502);
  }
});

export default economicCalendar;