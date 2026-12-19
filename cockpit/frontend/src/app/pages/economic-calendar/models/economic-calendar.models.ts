export type EconomicCalendarImpact = 'Holiday' | 'Low' | 'Medium' | 'High' | 'Non-Economic' | 'Unknown';

export interface EconomicCalendarSourceInfo {
  id: string;
  label: string;
  actualAvailable: boolean;
  ftmoAuthenticated: boolean;
  note: string;
}

export interface EconomicCalendarEvent {
  id: string;
  title: string;
  currency: string;
  date: string;
  time: string;
  impact: EconomicCalendarImpact;
  impactRank: number;
  forecast: string | null;
  previous: string | null;
  actual: string | null;
  url: string | null;
  startsAtUtc: string | null;
  localDateKey: string;
  localDateLabel: string;
  localTimeLabel: string;
  isAllDay: boolean;
  isTentative: boolean;
  isPast: boolean;
  instruments: string[];
}

export interface EconomicCalendarResponse {
  source: EconomicCalendarSourceInfo;
  generatedAt: string;
  fetchedAt: string;
  timezone: string;
  week: {
    startsAt: string | null;
    endsAt: string | null;
  };
  events: EconomicCalendarEvent[];
}