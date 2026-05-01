import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ApiService } from '../../core/api.service';
import {
  EconomicCalendarEvent,
  EconomicCalendarImpact,
  EconomicCalendarResponse,
} from './models/economic-calendar.models';

type ImpactFilter = 'all' | 'medium-high' | 'high';

interface DayFilter {
  key: string;
  label: string;
  count: number;
}

interface DaySection {
  key: string;
  label: string;
  events: EconomicCalendarEvent[];
}

interface ImpactFilterOption {
  value: ImpactFilter;
  label: string;
}

interface CalendarErrorState {
  title: string;
  message: string;
  detail?: string;
}

const LOCALE = 'en-GB';
const BROWSER_TIMEZONE = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
const IMPACT_FILTERS: ImpactFilterOption[] = [
  { value: 'all', label: 'All impacts' },
  { value: 'medium-high', label: 'Medium + High' },
  { value: 'high', label: 'High only' },
];
const TIMEZONE_OPTIONS = [
  BROWSER_TIMEZONE,
  'Europe/Madrid',
  'UTC',
  'Europe/London',
  'America/New_York',
  'Asia/Tokyo',
].filter((value, index, values) => values.indexOf(value) === index);

function formatRangeDate(dateKey: string | null, timeZone: string): string {
  if (!dateKey) return '—';
  return new Intl.DateTimeFormat(LOCALE, {
    timeZone,
    day: '2-digit',
    month: 'short',
  }).format(new Date(`${dateKey}T00:00:00.000Z`));
}

function formatDateTime(value: string | null | undefined, timeZone: string): string {
  if (!value) return '—';
  return new Intl.DateTimeFormat(LOCALE, {
    timeZone,
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(value));
}

function dateKeyForTimeZone(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat(LOCALE, {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const map = new Map(parts.map(part => [part.type, part.value]));
  return `${map.get('year') ?? '0000'}-${map.get('month') ?? '01'}-${map.get('day') ?? '01'}`;
}

function matchesImpactFilter(event: EconomicCalendarEvent, filter: ImpactFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'medium-high') return event.impactRank >= 3;
  return event.impactRank >= 4;
}

function matchesQuery(event: EconomicCalendarEvent, query: string): boolean {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return true;

  return [
    event.title,
    event.currency,
    event.forecast ?? '',
    event.previous ?? '',
    ...event.instruments,
  ].some(value => value.toLowerCase().includes(normalized));
}

@Component({
  selector: 'app-economic-calendar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule, MatTooltipModule],
  templateUrl: './economic-calendar.component.html',
  styleUrl: './economic-calendar.component.scss',
})
export class EconomicCalendarComponent implements OnInit {
  private readonly api = inject(ApiService);

  protected readonly browserTimeZone = BROWSER_TIMEZONE;
  protected readonly timezoneOptions = TIMEZONE_OPTIONS;
  protected readonly impactFilters = IMPACT_FILTERS;
  protected readonly externalLinks = {
    ftmo: 'https://trader.ftmo.com/economic-calendar?dateFrom=2026-04-27&dateTo=2026-05-03&timezone=Europe%2FMadrid',
    forexFactory: 'https://www.forexfactory.com/calendar',
    babyPips: 'https://www.babypips.com/economic-calendar?week=2026-W18',
  };

  protected readonly loading = signal(true);
  protected readonly refreshing = signal(false);
  protected readonly error = signal<CalendarErrorState | null>(null);
  protected readonly response = signal<EconomicCalendarResponse | null>(null);
  protected readonly timezone = signal(BROWSER_TIMEZONE);
  protected readonly selectedDay = signal('all');
  protected readonly impactFilter = signal<ImpactFilter>('all');
  protected readonly hidePastEvents = signal(false);
  protected readonly includeHolidays = signal(true);
  protected readonly query = signal('');

  protected readonly weekLabel = computed(() => {
    const data = this.response();
    if (!data) return 'Current public week';
    return `${formatRangeDate(data.week.startsAt, this.timezone())} - ${formatRangeDate(data.week.endsAt, this.timezone())}`;
  });

  protected readonly dayFilters = computed<DayFilter[]>(() => {
    const data = this.response();
    if (!data) return [{ key: 'all', label: 'Whole week', count: 0 }];

    const grouped = new Map<string, DayFilter>();
    for (const event of data.events) {
      const current = grouped.get(event.localDateKey) ?? {
        key: event.localDateKey,
        label: event.localDateLabel,
        count: 0,
      };
      current.count += 1;
      grouped.set(event.localDateKey, current);
    }

    return [
      { key: 'all', label: 'Whole week', count: data.events.length },
      ...Array.from(grouped.values()).sort((left, right) => left.key.localeCompare(right.key)),
    ];
  });

  protected readonly impactSummary = computed(() => {
    const events = this.response()?.events ?? [];
    return {
      total: events.length,
      high: events.filter(event => event.impact === 'High').length,
      medium: events.filter(event => event.impact === 'Medium').length,
      low: events.filter(event => event.impact === 'Low').length,
      holidays: events.filter(event => event.impact === 'Holiday').length,
    };
  });

  protected readonly nextMarketMover = computed(() => {
    const events = this.response()?.events ?? [];
    return events.find(event => !event.isPast && event.impactRank >= 3)
      ?? events.find(event => !event.isPast)
      ?? null;
  });

  protected readonly filteredEvents = computed(() => {
    const day = this.selectedDay();
    const query = this.query();
    const filter = this.impactFilter();
    const includeHolidays = this.includeHolidays();
    const hidePast = this.hidePastEvents();

    return (this.response()?.events ?? []).filter(event => {
      if (day !== 'all' && event.localDateKey !== day) return false;
      if (!includeHolidays && event.impact === 'Holiday') return false;
      if (hidePast && event.isPast) return false;
      if (!matchesImpactFilter(event, filter)) return false;
      if (!matchesQuery(event, query)) return false;
      return true;
    });
  });

  protected readonly visibleCount = computed(() => this.filteredEvents().length);

  protected readonly selectedDayLabel = computed(() => {
    const selected = this.selectedDay();
    if (selected === 'all') return 'Whole week';
    return this.dayFilters().find(day => day.key === selected)?.label ?? 'Selected day';
  });

  protected readonly daySections = computed<DaySection[]>(() => {
    const grouped = new Map<string, DaySection>();
    for (const event of this.filteredEvents()) {
      const current = grouped.get(event.localDateKey) ?? {
        key: event.localDateKey,
        label: event.localDateLabel,
        events: [],
      };
      current.events.push(event);
      grouped.set(event.localDateKey, current);
    }

    return Array.from(grouped.values()).sort((left, right) => left.key.localeCompare(right.key));
  });

  ngOnInit(): void {
    this.loadCalendar(false);
  }

  protected loadCalendar(refreshing: boolean): void {
    this.error.set(null);
    this.loading.set(!refreshing && !this.response());
    this.refreshing.set(refreshing);

    this.api.getEconomicCalendar(this.timezone()).subscribe({
      next: response => {
        this.response.set(response);
        this.loading.set(false);
        this.refreshing.set(false);

        const knownKeys = new Set(response.events.map(event => event.localDateKey));
        if (this.selectedDay() !== 'all' && !knownKeys.has(this.selectedDay())) {
          this.selectedDay.set('all');
        }
      },
      error: err => {
        this.error.set(this.describeLoadError(err));
        this.loading.set(false);
        this.refreshing.set(false);
      },
    });
  }

  protected describeLoadError(err: unknown): CalendarErrorState {
    const message = err && typeof err === 'object' ? String((err as { message?: unknown }).message ?? '') : String(err ?? '');
    const status = err && typeof err === 'object' ? Number((err as { status?: unknown }).status ?? 0) : 0;

    if (message.includes('Http failure during parsing')) {
      return {
        title: 'Backend Restart Required',
        message: 'The cockpit received HTML instead of calendar JSON. The backend is likely running an older build and needs restart.',
        detail: 'Restart cockpit/backend so the /api/economic-calendar/events route is available.',
      };
    }

    if (status === 0) {
      return {
        title: 'Backend Offline',
        message: 'The cockpit backend is not reachable right now.',
        detail: 'Check that cockpit/backend is running on port 8000.',
      };
    }

    if (status >= 500) {
      const apiMessage = err && typeof err === 'object'
        ? String(((err as { error?: { error?: unknown } }).error?.error) ?? '')
        : '';
      return {
        title: 'Calendar Feed Error',
        message: apiMessage || 'The economic calendar provider failed to respond with usable data.',
      };
    }

    const apiMessage = err && typeof err === 'object'
      ? String(((err as { error?: { error?: unknown } }).error?.error) ?? '')
      : '';
    return {
      title: 'Calendar Unavailable',
      message: apiMessage || message || 'Failed to load economic calendar.',
    };
  }

  protected onTimezoneChange(value: string): void {
    if (!value || value === this.timezone()) return;
    this.timezone.set(value);
    this.loadCalendar(true);
  }

  protected onSelectDay(key: string): void {
    this.selectedDay.set(key);
  }

  protected onQueryChange(value: string): void {
    this.query.set(value);
  }

  protected setImpactFilter(value: ImpactFilter): void {
    this.impactFilter.set(value);
  }

  protected togglePastEvents(): void {
    this.hidePastEvents.update(value => !value);
  }

  protected toggleHolidays(): void {
    this.includeHolidays.update(value => !value);
  }

  protected impactClass(impact: EconomicCalendarImpact): string {
    switch (impact) {
      case 'High':
        return 'impact-high';
      case 'Medium':
        return 'impact-medium';
      case 'Low':
        return 'impact-low';
      case 'Holiday':
        return 'impact-holiday';
      default:
        return 'impact-neutral';
    }
  }

  protected formatFetchedAt(value: string): string {
    return formatDateTime(value, this.timezone());
  }

  protected todayLabel(): string {
    return dateKeyForTimeZone(new Date(), this.timezone());
  }
}