import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  OnInit,
  computed,
  signal,
} from '@angular/core';

const LOCALE = 'en-GB';
const MINUTES_IN_DAY = 24 * 60;
const TICK_STEP_MINUTES = 120;
const HOUR_LABEL_FORMATTER = new Intl.DateTimeFormat(LOCALE, {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
const DATE_TIME_FORMATTER = new Intl.DateTimeFormat(LOCALE, {
  weekday: 'short',
  day: '2-digit',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
const SHORT_EVENT_FORMATTER = new Intl.DateTimeFormat(LOCALE, {
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
const WEEKDAY_INDEX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

interface CalendarDate {
  year: number;
  month: number;
  day: number;
}

interface TimeZoneParts extends CalendarDate {
  hour: number;
  minute: number;
  second: number;
  weekday: number;
}

interface SessionDefinition {
  id: string;
  label: string;
  city: string;
  flag: string;
  timeZone: string;
  openHour: number;
  openMinute: number;
  closeHour: number;
  closeMinute: number;
  color: string;
  note: string;
}

interface SessionOccurrence {
  start: Date;
  end: Date;
}

interface TimelineSegment {
  key: string;
  leftPercent: number;
  widthPercent: number;
  tooltip: string;
}

interface SessionComputation {
  definition: SessionDefinition;
  occurrences: SessionOccurrence[];
  displayOccurrence: SessionOccurrence;
  currentOccurrence: SessionOccurrence | null;
  nextOccurrence: SessionOccurrence | null;
  segments: TimelineSegment[];
}

interface SessionView {
  id: string;
  label: string;
  city: string;
  flag: string;
  note: string;
  color: string;
  localWindow: string;
  cityWindow: string;
  statusTone: 'active' | 'upcoming' | 'closed';
  statusLabel: string;
  segments: TimelineSegment[];
}

interface DayPhaseView {
  id: string;
  icon: string;
  label: string;
  leftPercent: number;
  widthPercent: number;
  tone: 'day' | 'night';
}

type VolumeTone = 'quiet' | 'low' | 'medium' | 'high';

interface VolumeSegment {
  key: string;
  leftPercent: number;
  widthPercent: number;
  tone: VolumeTone;
  label: string;
  tooltip: string;
  startColor: string;
  endColor: string;
}

interface VolumeStatus {
  tone: VolumeTone;
  label: string;
  detail: string;
}

interface PrimeInterval {
  label: string;
  start: Date;
  end: Date;
}

interface PrimeWindowDefinition {
  id: string;
  label: string;
  type: 'overlap' | 'opening';
  sessions?: [string, string];
  baseSession?: string;
  durationMinutes?: number;
  note: string;
}

interface PrimeWindowView {
  id: string;
  label: string;
  tone: 'active' | 'upcoming' | 'quiet';
  timeRange: string;
  note: string;
  detail: string;
}

const SESSION_DEFINITIONS: SessionDefinition[] = [
  {
    id: 'sydney',
    label: 'Sydney',
    city: 'Sydney',
    flag: '🇦🇺',
    timeZone: 'Australia/Sydney',
    openHour: 7,
    openMinute: 0,
    closeHour: 16,
    closeMinute: 0,
    color: '#4cc9f0',
    note: 'Soft weekly open and Asian-session continuity.',
  },
  {
    id: 'tokyo',
    label: 'Tokyo',
    city: 'Tokyo',
    flag: '🇯🇵',
    timeZone: 'Asia/Tokyo',
    openHour: 9,
    openMinute: 0,
    closeHour: 18,
    closeMinute: 0,
    color: '#f72585',
    note: 'Cleaner order flow and reactions in JPY, Asian indices, and gold.',
  },
  {
    id: 'london',
    label: 'London',
    city: 'London',
    flag: '🇬🇧',
    timeZone: 'Europe/London',
    openHour: 8,
    openMinute: 0,
    closeHour: 17,
    closeMinute: 0,
    color: '#3a86ff',
    note: 'Europe sets the tone for the day and accelerates liquidity.',
  },
  {
    id: 'new-york',
    label: 'New York',
    city: 'New York',
    flag: '🇺🇸',
    timeZone: 'America/New_York',
    openHour: 8,
    openMinute: 0,
    closeHour: 17,
    closeMinute: 0,
    color: '#7bd389',
    note: 'Stronger macro flow and the key overlap with London.',
  },
];

const PRIME_WINDOW_DEFINITIONS: PrimeWindowDefinition[] = [
  {
    id: 'asia-overlap',
    label: 'Asia overlap',
    type: 'overlap',
    sessions: ['sydney', 'tokyo'],
    note: 'Useful block for JPY, AUD, and overnight continuation.',
  },
  {
    id: 'london-open',
    label: 'London open burst',
    type: 'opening',
    baseSession: 'london',
    durationMinutes: 120,
    note: 'The first European hour often breaks ranges and sets direction.',
  },
  {
    id: 'ny-open',
    label: 'New York open burst',
    type: 'opening',
    baseSession: 'new-york',
    durationMinutes: 120,
    note: 'US participation, macro data, and global liquidity repricing.',
  },
  {
    id: 'london-ny-overlap',
    label: 'London + New York',
    type: 'overlap',
    sessions: ['london', 'new-york'],
    note: 'Usually the cleanest window for momentum and intraday execution.',
  },
];

const DAY_PHASES: DayPhaseView[] = [
  {
    id: 'night-early',
    icon: '☾',
    label: 'Night',
    leftPercent: 0,
    widthPercent: 25,
    tone: 'night',
  },
  {
    id: 'day',
    icon: '☀',
    label: 'Day',
    leftPercent: 25,
    widthPercent: 50,
    tone: 'day',
  },
  {
    id: 'night-late',
    icon: '☾',
    label: 'Night',
    leftPercent: 75,
    widthPercent: 25,
    tone: 'night',
  },
];

const VOLUME_TONE_COLORS: Record<VolumeTone, string> = {
  quiet: '#5a2f31',
  low: '#d45245',
  medium: '#d2b23c',
  high: '#73c86c',
};

const zonedFormatterCache = new Map<string, Intl.DateTimeFormat>();

function getZonedParts(date: Date, timeZone: string): TimeZoneParts {
  let formatter = zonedFormatterCache.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      weekday: 'short',
      hourCycle: 'h23',
    });
    zonedFormatterCache.set(timeZone, formatter);
  }

  const parts = formatter.formatToParts(date);
  const values: Partial<Record<Intl.DateTimeFormatPartTypes, string>> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      values[part.type] = part.value;
    }
  }

  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
    hour: Number(values.hour),
    minute: Number(values.minute),
    second: Number(values.second),
    weekday: WEEKDAY_INDEX[values.weekday ?? 'Sun'] ?? 0,
  };
}

function shiftCalendarDate(date: CalendarDate, deltaDays: number): CalendarDate {
  const shifted = new Date(Date.UTC(date.year, date.month - 1, date.day + deltaDays));
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  };
}

function weekdayFromCalendarDate(date: CalendarDate): number {
  return new Date(Date.UTC(date.year, date.month - 1, date.day)).getUTCDay();
}

function zonedDateTimeToUtc(date: CalendarDate & { hour: number; minute: number }, timeZone: string): Date {
  const desired = Date.UTC(date.year, date.month - 1, date.day, date.hour, date.minute, 0, 0);
  let guess = desired;

  for (let index = 0; index < 3; index += 1) {
    const parts = getZonedParts(new Date(guess), timeZone);
    const actual = Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second,
      0,
    );
    const delta = desired - actual;
    guess += delta;
    if (delta === 0) {
      break;
    }
  }

  return new Date(guess);
}

function formatTime(date: Date, timeZone?: string): string {
  return new Intl.DateTimeFormat(LOCALE, {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    ...(timeZone ? { timeZone } : {}),
  }).format(date);
}

function formatDateTime(date: Date, timeZone?: string): string {
  return new Intl.DateTimeFormat(LOCALE, {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    ...(timeZone ? { timeZone } : {}),
  }).format(date);
}

function formatRange(start: Date, end: Date, timeZone?: string): string {
  const endLabel = formatTime(end, timeZone);
  const startLabel = formatTime(start, timeZone);
  const startDay = getZonedParts(start, timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone).day;
  const endDay = getZonedParts(end, timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone).day;
  return startDay === endDay ? `${startLabel} - ${endLabel}` : `${startLabel} - ${endLabel} (+1)`;
}

function formatCompactEvent(date: Date, dayStart: Date, dayEnd: Date): string {
  return date >= dayStart && date < dayEnd ? formatTime(date) : SHORT_EVENT_FORMATTER.format(date);
}

function percentFromMinutes(minutes: number): number {
  return (minutes / MINUTES_IN_DAY) * 100;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function getVolumeColor(tone: VolumeTone): string {
  return VOLUME_TONE_COLORS[tone];
}

function buildVolumeGradient(segments: VolumeSegment[]): string {
  if (segments.length === 0) {
    return 'none';
  }

  const stops = segments.flatMap(segment => {
    const left = `${segment.leftPercent}%`;
    const right = `${segment.leftPercent + segment.widthPercent}%`;
    return [
      `${segment.startColor} ${left}`,
      `${segment.endColor} ${right}`,
    ];
  });

  return `linear-gradient(90deg, ${stops.join(', ')})`;
}

function clipToRange(start: Date, end: Date, rangeStart: Date, rangeEnd: Date): SessionOccurrence | null {
  const clippedStart = new Date(Math.max(start.getTime(), rangeStart.getTime()));
  const clippedEnd = new Date(Math.min(end.getTime(), rangeEnd.getTime()));
  return clippedEnd > clippedStart ? { start: clippedStart, end: clippedEnd } : null;
}

function pickRelevantOccurrence(
  occurrences: SessionOccurrence[],
  now: Date,
  localDayStart: Date,
  localDayEnd: Date,
): SessionOccurrence {
  const current = occurrences.find(occurrence => now >= occurrence.start && now < occurrence.end);
  if (current) {
    return current;
  }

  const visible = occurrences.find(occurrence => occurrence.end > localDayStart && occurrence.start < localDayEnd);
  if (visible) {
    return visible;
  }

  const upcoming = occurrences.find(occurrence => occurrence.start > now);
  return upcoming ?? occurrences[0];
}

function buildSessionComputation(definition: SessionDefinition, now: Date, localDayStart: Date, localDayEnd: Date): SessionComputation {
  const cityNow = getZonedParts(now, definition.timeZone);
  const occurrences: SessionOccurrence[] = [];

  for (let dayOffset = -2; dayOffset <= 5; dayOffset += 1) {
    const sessionDate = shiftCalendarDate(cityNow, dayOffset);
    const weekday = weekdayFromCalendarDate(sessionDate);
    if (weekday === 0 || weekday === 6) {
      continue;
    }

    const start = zonedDateTimeToUtc(
      {
        ...sessionDate,
        hour: definition.openHour,
        minute: definition.openMinute,
      },
      definition.timeZone,
    );
    const closeDate =
      definition.closeHour > definition.openHour ||
      (definition.closeHour === definition.openHour && definition.closeMinute > definition.openMinute)
        ? sessionDate
        : shiftCalendarDate(sessionDate, 1);
    const end = zonedDateTimeToUtc(
      {
        ...closeDate,
        hour: definition.closeHour,
        minute: definition.closeMinute,
      },
      definition.timeZone,
    );

    occurrences.push({ start, end });
  }

  occurrences.sort((left, right) => left.start.getTime() - right.start.getTime());

  const segments = occurrences
    .filter(occurrence => occurrence.end > localDayStart && occurrence.start < localDayEnd)
    .map((occurrence, index) => {
      const clippedStart = Math.max(occurrence.start.getTime(), localDayStart.getTime());
      const clippedEnd = Math.min(occurrence.end.getTime(), localDayEnd.getTime());
      const startMinutes = (clippedStart - localDayStart.getTime()) / 60_000;
      const durationMinutes = (clippedEnd - clippedStart) / 60_000;
      return {
        key: `${definition.id}-${index}`,
        leftPercent: percentFromMinutes(startMinutes),
        widthPercent: percentFromMinutes(durationMinutes),
        tooltip: `${definition.label}: ${formatRange(occurrence.start, occurrence.end)}`,
      };
    });

  const currentOccurrence = occurrences.find(occurrence => now >= occurrence.start && now < occurrence.end) ?? null;
  const nextOccurrence = occurrences.find(occurrence => occurrence.start > now) ?? null;
  const displayOccurrence = pickRelevantOccurrence(occurrences, now, localDayStart, localDayEnd);

  return {
    definition,
    occurrences,
    displayOccurrence,
    currentOccurrence,
    nextOccurrence,
    segments,
  };
}

function buildPrimeWindows(models: SessionComputation[], now: Date): PrimeWindowView[] {
  const modelMap = new Map(models.map(model => [model.definition.id, model]));

  return PRIME_WINDOW_DEFINITIONS.map(definition => {
    const intervals: SessionOccurrence[] = [];

    if (definition.type === 'opening' && definition.baseSession && definition.durationMinutes) {
      const model = modelMap.get(definition.baseSession);
      for (const occurrence of model?.occurrences ?? []) {
        const windowEnd = new Date(
          Math.min(
            occurrence.end.getTime(),
            occurrence.start.getTime() + definition.durationMinutes * 60_000,
          ),
        );
        intervals.push({ start: occurrence.start, end: windowEnd });
      }
    }

    if (definition.type === 'overlap' && definition.sessions) {
      const first = modelMap.get(definition.sessions[0]);
      const second = modelMap.get(definition.sessions[1]);
      for (const left of first?.occurrences ?? []) {
        for (const right of second?.occurrences ?? []) {
          const start = new Date(Math.max(left.start.getTime(), right.start.getTime()));
          const end = new Date(Math.min(left.end.getTime(), right.end.getTime()));
          if (end > start) {
            intervals.push({ start, end });
          }
        }
      }
    }

    intervals.sort((left, right) => left.start.getTime() - right.start.getTime());
    const activeInterval = intervals.find(interval => now >= interval.start && now < interval.end) ?? null;
    const upcomingInterval = intervals.find(interval => interval.start > now) ?? null;
    const displayInterval = activeInterval ?? upcomingInterval ?? intervals[0] ?? null;

    if (!displayInterval) {
      return {
        id: definition.id,
        label: definition.label,
        tone: 'quiet',
        timeRange: 'No computed window',
        note: definition.note,
        detail: 'Check the calendar or your browser time zone.',
      };
    }

    return {
      id: definition.id,
      label: definition.label,
      tone: activeInterval ? 'active' : upcomingInterval ? 'upcoming' : 'quiet',
      timeRange: formatRange(displayInterval.start, displayInterval.end),
      note: definition.note,
      detail: activeInterval
        ? `Active now until ${formatTime(displayInterval.end)}`
        : `Next: ${formatDateTime(displayInterval.start)}`,
    };
  });
}

function buildPrimeIntervals(
  models: SessionComputation[],
  localDayStart: Date,
  localDayEnd: Date,
): PrimeInterval[] {
  const modelMap = new Map(models.map(model => [model.definition.id, model]));
  const intervals: PrimeInterval[] = [];

  for (const definition of PRIME_WINDOW_DEFINITIONS) {
    if (definition.type === 'opening' && definition.baseSession && definition.durationMinutes) {
      const model = modelMap.get(definition.baseSession);
      for (const occurrence of model?.occurrences ?? []) {
        const clipped = clipToRange(
          occurrence.start,
          new Date(
            Math.min(
              occurrence.end.getTime(),
              occurrence.start.getTime() + definition.durationMinutes * 60_000,
            ),
          ),
          localDayStart,
          localDayEnd,
        );
        if (clipped) {
          intervals.push({ label: definition.label, start: clipped.start, end: clipped.end });
        }
      }
    }

    if (definition.type === 'overlap' && definition.sessions) {
      const first = modelMap.get(definition.sessions[0]);
      const second = modelMap.get(definition.sessions[1]);
      for (const left of first?.occurrences ?? []) {
        for (const right of second?.occurrences ?? []) {
          const start = new Date(Math.max(left.start.getTime(), right.start.getTime()));
          const end = new Date(Math.min(left.end.getTime(), right.end.getTime()));
          const clipped = clipToRange(start, end, localDayStart, localDayEnd);
          if (clipped) {
            intervals.push({ label: definition.label, start: clipped.start, end: clipped.end });
          }
        }
      }
    }
  }

  return intervals.sort((left, right) => left.start.getTime() - right.start.getTime());
}

function getVolumeTone(
  activeModels: SessionComputation[],
  activePrimeIntervals: PrimeInterval[],
): VolumeTone {
  const activeIds = new Set(activeModels.map(model => model.definition.id));
  const hasLondon = activeIds.has('london');
  const hasNewYork = activeIds.has('new-york');
  const hasMajor = hasLondon || hasNewYork;
  const hasOpeningBurst = activePrimeIntervals.some(interval => interval.label.includes('open'));

  if (activeModels.length >= 2 || (hasMajor && hasOpeningBurst)) {
    return 'high';
  }
  if (hasMajor) {
    return 'medium';
  }
  if (activeModels.length === 1) {
    return 'low';
  }
  return 'quiet';
}

function getVolumeToneLabel(tone: VolumeTone): string {
  switch (tone) {
    case 'high':
      return 'High';
    case 'medium':
      return 'Medium';
    case 'low':
      return 'Low';
    default:
      return 'Very low';
  }
}

function buildVolumeSegments(
  models: SessionComputation[],
  localDayStart: Date,
  localDayEnd: Date,
): VolumeSegment[] {
  const primeIntervals = buildPrimeIntervals(models, localDayStart, localDayEnd);
  const boundaries = new Set<number>([localDayStart.getTime(), localDayEnd.getTime()]);

  for (const model of models) {
    for (const occurrence of model.occurrences) {
      const clipped = clipToRange(occurrence.start, occurrence.end, localDayStart, localDayEnd);
      if (clipped) {
        boundaries.add(clipped.start.getTime());
        boundaries.add(clipped.end.getTime());
      }
    }
  }

  for (const interval of primeIntervals) {
    boundaries.add(interval.start.getTime());
    boundaries.add(interval.end.getTime());
  }

  const ordered = [...boundaries].sort((left, right) => left - right);
  const rawSegments: Array<Omit<VolumeSegment, 'startColor' | 'endColor'> & { startMs: number; endMs: number }> = [];

  for (let index = 0; index < ordered.length - 1; index += 1) {
    const startMs = ordered[index];
    const endMs = ordered[index + 1];
    if (endMs <= startMs) {
      continue;
    }

    const midpoint = new Date((startMs + endMs) / 2);
    const activeModels = models.filter(model =>
      model.occurrences.some(occurrence => midpoint >= occurrence.start && midpoint < occurrence.end),
    );
    const activePrimeIntervals = primeIntervals.filter(interval => midpoint >= interval.start && midpoint < interval.end);
    const tone = getVolumeTone(activeModels, activePrimeIntervals);
    const label = getVolumeToneLabel(tone);
    const activeLabels = activeModels.map(model => model.definition.label).join(' + ');
    const primeLabel = activePrimeIntervals.map(interval => interval.label).join(' · ');
    const details = [
      activeLabels ? `Sessions: ${activeLabels}` : 'Quiet market',
      primeLabel ? `Window: ${primeLabel}` : '',
    ].filter(Boolean).join(' · ');

    rawSegments.push({
      key: `volume-${index}`,
      leftPercent: percentFromMinutes((startMs - localDayStart.getTime()) / 60_000),
      widthPercent: percentFromMinutes((endMs - startMs) / 60_000),
      tone,
      label,
      tooltip: `${label} · ${formatRange(new Date(startMs), new Date(endMs))} · ${details}`,
      startMs,
      endMs,
    });
  }

  const merged: Array<Omit<VolumeSegment, 'startColor' | 'endColor'> & { startMs: number; endMs: number }> = [];
  for (const segment of rawSegments) {
    const last = merged[merged.length - 1];
    if (last && last.tone === segment.tone) {
      last.endMs = segment.endMs;
      last.widthPercent = percentFromMinutes((last.endMs - last.startMs) / 60_000);
      last.tooltip = `${last.label} · ${formatRange(new Date(last.startMs), new Date(last.endMs))}`;
    } else {
      merged.push({ ...segment });
    }
  }

  return merged.map(({ startMs: _startMs, endMs: _endMs, ...segment }, index, array) => {
    const startColor = getVolumeColor(segment.tone);
    const endColor = index < array.length - 1 ? getVolumeColor(array[index + 1].tone) : startColor;
    return {
      ...segment,
      startColor,
      endColor,
    };
  });
}

function getVolumeStatus(tone: VolumeTone): VolumeStatus {
  switch (tone) {
    case 'high':
      return {
        tone,
        label: 'High volume now',
        detail: 'Major overlap or opening burst. This is the best zone for execution and expansion.',
      };
    case 'medium':
      return {
        tone,
        label: 'Medium volume now',
        detail: 'A major session is active, but the most aggressive stretch is still at openings and overlaps.',
      };
    case 'low':
      return {
        tone,
        label: 'Low volume now',
        detail: 'A session is live, but usually with less displacement and less follow-through.',
      };
    default:
      return {
        tone,
        label: 'Very low volume now',
        detail: 'Usually better to wait for the next open or one of the highlighted focus windows.',
      };
  }
}

function buildHourTicks(): Array<{ label: string; leftPercent: number }> {
  return Array.from({ length: MINUTES_IN_DAY / TICK_STEP_MINUTES }, (_, index) => {
    const minutes = index * TICK_STEP_MINUTES;
    return {
      label: HOUR_LABEL_FORMATTER.format(new Date(Date.UTC(2024, 0, 1, 0, minutes))),
      leftPercent: percentFromMinutes(minutes),
    };
  });
}

@Component({
  selector: 'app-market-hours',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './market-hours.component.html',
  styleUrl: './market-hours.component.scss',
})
export class MarketHoursComponent implements OnInit, OnDestroy {
  private timerId: number | null = null;

  protected readonly now = signal(new Date());
  protected readonly browserTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local';
  protected readonly hourTicks = buildHourTicks();
  protected readonly hourLabelFormatter = HOUR_LABEL_FORMATTER;
  protected readonly dayPhases = DAY_PHASES;

  protected readonly localDayStart = computed(() => {
    const current = this.now();
    return new Date(current.getFullYear(), current.getMonth(), current.getDate(), 0, 0, 0, 0);
  });

  protected readonly localDayEnd = computed(() => {
    const start = this.localDayStart();
    return new Date(start.getTime() + MINUTES_IN_DAY * 60_000);
  });

  protected readonly currentLinePercent = computed(() => {
    const minutes = (this.now().getTime() - this.localDayStart().getTime()) / 60_000;
    return clamp(percentFromMinutes(minutes), 0, 100);
  });

  private readonly sessionModels = computed(() =>
    SESSION_DEFINITIONS.map(definition =>
      buildSessionComputation(definition, this.now(), this.localDayStart(), this.localDayEnd()),
    ),
  );

  protected readonly sessions = computed<SessionView[]>(() =>
    this.sessionModels().map(model => ({
      id: model.definition.id,
      label: model.definition.label,
      city: model.definition.city,
      flag: model.definition.flag,
      note: model.definition.note,
      color: model.definition.color,
      localWindow: formatRange(model.displayOccurrence.start, model.displayOccurrence.end),
      cityWindow: formatRange(
        model.displayOccurrence.start,
        model.displayOccurrence.end,
        model.definition.timeZone,
      ),
      statusTone: model.currentOccurrence ? 'active' : model.nextOccurrence ? 'upcoming' : 'closed',
      statusLabel: model.currentOccurrence
        ? `Closes ${formatTime(model.currentOccurrence.end)}`
        : model.nextOccurrence
          ? `Opens ${formatCompactEvent(model.nextOccurrence.start, this.localDayStart(), this.localDayEnd())}`
          : 'No upcoming session',
      segments: model.segments,
    })),
  );

  protected readonly activeSessionLabels = computed(() =>
    this.sessionModels()
      .filter(model => model.currentOccurrence)
      .map(model => model.definition.label),
  );

  protected readonly nextOpening = computed(() => {
    const upcoming = this.sessionModels()
      .map(model => ({
        label: model.definition.label,
        start: model.nextOccurrence?.start ?? null,
      }))
      .filter((entry): entry is { label: string; start: Date } => entry.start instanceof Date)
      .sort((left, right) => left.start.getTime() - right.start.getTime())[0];

    if (!upcoming) {
      return 'No upcoming open available';
    }

    return `${upcoming.label} ${formatCompactEvent(upcoming.start, this.localDayStart(), this.localDayEnd())}`;
  });

  protected readonly activeSessionsSummary = computed(() => {
    const active = this.activeSessionLabels();
    return active.length > 0 ? active.join(' + ') : 'None';
  });

  protected readonly marketPulse = computed(() => {
    const active = this.activeSessionLabels();
    if (active.length > 1) {
      return 'High liquidity';
    }
    if (active.length === 1) {
      return `Active session: ${active[0]}`;
    }
    return 'Transition or weekend';
  });

  protected readonly currentTimeLabel = computed(() => DATE_TIME_FORMATTER.format(this.now()));
  protected readonly timelineDateLabel = computed(() =>
    new Intl.DateTimeFormat(LOCALE, {
      weekday: 'long',
      day: '2-digit',
      month: 'long',
    }).format(this.localDayStart()),
  );

  protected readonly primeWindows = computed(() => buildPrimeWindows(this.sessionModels(), this.now()));
  protected readonly volumeSegments = computed(() =>
    buildVolumeSegments(this.sessionModels(), this.localDayStart(), this.localDayEnd()),
  );

  protected readonly currentVolume = computed(() => {
    const currentPercent = this.currentLinePercent();
    const segment = this.volumeSegments().find(item =>
      currentPercent >= item.leftPercent && currentPercent <= item.leftPercent + item.widthPercent,
    );
    return getVolumeStatus(segment?.tone ?? 'quiet');
  });

  protected readonly volumeGradient = computed(() => buildVolumeGradient(this.volumeSegments()));

  protected readonly highlightedWindow = computed(() => {
    const active = this.primeWindows().find(window => window.tone === 'active');
    if (active) {
      return `${active.label} · ${active.timeRange}`;
    }

    const upcoming = this.primeWindows().find(window => window.tone === 'upcoming');
    return upcoming ? `${upcoming.label} · ${upcoming.timeRange}` : 'No strong window calculated';
  });

  ngOnInit(): void {
    this.timerId = window.setInterval(() => this.now.set(new Date()), 30_000);
  }

  ngOnDestroy(): void {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
    }
  }
}