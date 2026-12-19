import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { ApiService } from '../../../core/api.service';
import {
  ManualTradeConfigResponse,
  ManualTradeInstrument,
  ManualTradeOrderType,
  ManualTradeQuoteResponse,
  ManualTradeSubmitRequest,
} from '../models/account.models';

export interface ManualTradeDialogData {
  accountId: string;
  accountLabel: string;
  platform: 'etoro' | 'mt5';
  environment: string;
  readonly: boolean;
  preferredSymbol?: string;
}

interface ManualTradeDialogResult {
  placed: boolean;
  message: string;
}

interface InstrumentGroup {
  group: string;
  items: ManualTradeInstrument[];
}

type EtoroSizeMode = 'amount' | 'units';

@Component({
  selector: 'app-manual-trade-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatDialogModule,
    MatButtonModule,
    MatAutocompleteModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatTooltipModule,
    FormsModule,
    DecimalPipe,
    DatePipe,
  ],
  templateUrl: './manual-trade-dialog.component.html',
  styleUrl: './manual-trade-dialog.component.scss',
})
export class ManualTradeDialogComponent implements OnInit, OnDestroy {
  readonly data = inject<ManualTradeDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<ManualTradeDialogComponent, ManualTradeDialogResult>);
  private readonly api = inject(ApiService);

  private configSub: Subscription | null = null;
  private quoteSub: Subscription | null = null;
  private submitSub: Subscription | null = null;
  private quotePollTimer: ReturnType<typeof setInterval> | null = null;
  private quoteDebounceTimer: ReturnType<typeof setTimeout> | null = null;

  readonly isMT5Platform = this.data.platform === 'mt5';
  readonly isEtoroPlatform = this.data.platform === 'etoro';

  configLoading = signal(true);
  quoteLoading = signal(false);
  submitting = signal(false);
  loadError = signal('');
  errorMsg = signal('');
  quoteError = signal('');

  config = signal<ManualTradeConfigResponse | null>(null);
  quote = signal<ManualTradeQuoteResponse | null>(null);
  orderType = signal<ManualTradeOrderType>('buy');
  instrumentQuery = signal('');
  selectedSymbol = signal('');
  sizeMode = signal<EtoroSizeMode>('amount');
  amount = signal<number | null>(100);
  units = signal<number | null>(null);
  leverage = signal<number>(1);
  volume = signal<number | null>(0.01);
  limitPrice = signal<number | null>(null);
  stopLoss = signal<number | null>(null);
  takeProfit = signal<number | null>(null);
  deviation = signal<number>(20);
  comment = signal('ArpaBox manual');

  readonly filteredInstrumentGroups = computed<InstrumentGroup[]>(() => {
    const instruments = this.config()?.instruments ?? [];
    const query = this.instrumentQuery().trim().toLowerCase();

    const ranked = query
      ? instruments
          .map((instrument) => ({ instrument, score: this.instrumentMatchScore(instrument, query) }))
          .filter((entry) => entry.score > 0)
          .sort((left, right) => right.score - left.score || left.instrument.label.localeCompare(right.instrument.label))
      : instruments.map((instrument) => ({ instrument, score: 1 }));

    const limited = ranked.slice(0, query ? 24 : 18);
    const groups = new Map<string, ManualTradeInstrument[]>();
    for (const { instrument } of limited) {
      const group = instrument.group || 'Other';
      if (!groups.has(group)) groups.set(group, []);
      groups.get(group)?.push(instrument);
    }
    return Array.from(groups.entries()).map(([group, items]) => ({ group, items }));
  });

  readonly hasInstrumentSuggestions = computed(() => this.filteredInstrumentGroups().some((group) => group.items.length > 0));

  readonly selectedInstrument = computed<ManualTradeInstrument | null>(() => {
    const symbol = this.selectedSymbol().trim();
    return this.config()?.instruments.find((instrument) => instrument.symbol === symbol) ?? null;
  });

  readonly selectedInstrumentSummary = computed(() => {
    const selected = this.selectedInstrument();
    return selected?.label || this.selectedSymbol().trim() || this.instrumentQuery().trim() || 'Not selected';
  });

  readonly isMarketOrder = computed(() => this.orderType() === 'buy' || this.orderType() === 'sell');
  readonly isLimitOrder = computed(() => !this.isMarketOrder());

  readonly executionPrice = computed(() => {
    const quote = this.quote();
    if (!quote) return null;
    if (this.orderType() === 'buy') return quote.ask;
    if (this.orderType() === 'sell') return quote.bid;
    return this.limitPrice();
  });

  readonly selectedSizeLabel = computed(() => {
    if (this.isMT5Platform) {
      const volume = this.volume();
      return volume != null ? `${volume} lots` : 'Volume not set';
    }

    if (this.isMarketOrder() && this.sizeMode() === 'units') {
      const units = this.units();
      return units != null ? `${units} units` : 'Units not set';
    }

    const amount = this.amount();
    return amount != null ? `$${amount}` : 'Amount not set';
  });

  readonly validationMessage = computed(() => {
    if (this.configLoading()) return 'Loading trading configuration';
    if (this.loadError()) return this.loadError();

    const symbol = this.selectedSymbol().trim();
    if (!symbol) return this.isMT5Platform ? 'Enter a valid MT5 symbol' : 'Select an instrument';
    if (this.isEtoroPlatform && !this.selectedInstrument()?.instrumentId) return 'Selected eToro instrument is invalid';
    if (!this.quote()) return 'Live quote is required before sending an order';

    if (this.isLimitOrder()) {
      const price = this.limitPrice();
      if (price == null || price <= 0) return 'Limit orders require a valid price';
      const quote = this.quote();
      if (quote) {
        if (this.orderType() === 'buy_limit' && price >= quote.ask) {
          return 'Buy limit must be below the current ask';
        }
        if (this.orderType() === 'sell_limit' && price <= quote.bid) {
          return 'Short limit must be above the current bid';
        }
      }
    }

    const stopLoss = this.stopLoss();
    if (stopLoss != null && stopLoss <= 0) return 'Stop loss must be greater than zero';
    const takeProfit = this.takeProfit();
    if (takeProfit != null && takeProfit <= 0) return 'Take profit must be greater than zero';

    if (this.isMT5Platform) {
      const volume = this.volume();
      if (volume == null || volume <= 0) return 'Volume is required';
      const quote = this.quote();
      if (quote?.volumeMin != null && volume < quote.volumeMin) {
        return `Volume must be at least ${quote.volumeMin}`;
      }
      if (quote?.volumeMax != null && volume > quote.volumeMax) {
        return `Volume must be at most ${quote.volumeMax}`;
      }
      if (quote?.volumeStep != null && quote.volumeStep > 0 && quote.volumeMin != null) {
        const steps = Math.round((volume - quote.volumeMin) / quote.volumeStep);
        const normalized = quote.volumeMin + (steps * quote.volumeStep);
        if (Math.abs(normalized - volume) > 1e-9) {
          return `Volume must follow step ${quote.volumeStep}`;
        }
      }
      return '';
    }

    if (this.isMarketOrder() && this.sizeMode() === 'units') {
      const units = this.units();
      if (units == null || units <= 0) return 'Units are required for market orders in unit mode';
    } else {
      const amount = this.amount();
      if (amount == null || amount <= 0) return 'Amount is required';
    }

    if (this.leverage() < 1) return 'Leverage must be at least 1';
    return '';
  });

  readonly canSubmit = computed(() => !this.submitting() && !this.validationMessage());

  ngOnInit(): void {
    this.loadConfig();
  }

  ngOnDestroy(): void {
    this.configSub?.unsubscribe();
    this.quoteSub?.unsubscribe();
    this.submitSub?.unsubscribe();
    if (this.quotePollTimer) clearInterval(this.quotePollTimer);
    if (this.quoteDebounceTimer) clearTimeout(this.quoteDebounceTimer);
  }

  orderTypeLabel(type: ManualTradeOrderType): string {
    switch (type) {
      case 'buy': return 'Buy';
      case 'sell': return 'Short';
      case 'buy_limit': return 'Buy Limit';
      case 'sell_limit': return 'Short Limit';
    }
  }

  onOrderTypeChange(value: ManualTradeOrderType): void {
    this.orderType.set(value);
    this.errorMsg.set('');
    if (this.isEtoroPlatform && this.isLimitOrder() && this.sizeMode() === 'units') {
      this.sizeMode.set('amount');
    }
    if (this.isLimitOrder() && (!this.limitPrice() || this.limitPrice()! <= 0) && this.quote()) {
      this.limitPrice.set(this.suggestLimitPrice(this.quote()!));
    }
  }

  onInstrumentQueryChange(value: string): void {
    this.instrumentQuery.set(value);
    this.errorMsg.set('');

    const exactMatch = this.resolveExactInstrument(value);
    if (exactMatch) {
      this.selectedSymbol.set(exactMatch.symbol);
    } else if (this.isMT5Platform) {
      this.selectedSymbol.set(value.trim());
    } else {
      this.selectedSymbol.set('');
    }

    this.queueQuoteRefresh(true);
  }

  selectInstrument(symbol: string): void {
    const instrument = this.config()?.instruments.find((entry) => entry.symbol === symbol) ?? null;
    this.instrumentQuery.set(instrument?.symbol ?? symbol);
    this.selectedSymbol.set(instrument?.symbol ?? symbol);
    this.errorMsg.set('');
    this.queueQuoteRefresh(true);
  }

  onSizeModeChange(mode: EtoroSizeMode): void {
    this.sizeMode.set(mode);
    this.errorMsg.set('');
  }

  refreshQuote(): void {
    this.queueQuoteRefresh(true);
  }

  submit(): void {
    const validation = this.validationMessage();
    if (validation) {
      this.errorMsg.set(validation);
      return;
    }

    const request = this.buildSubmitRequest();
    if (!request) {
      this.errorMsg.set('Could not build the manual trade request');
      return;
    }

    this.submitting.set(true);
    this.errorMsg.set('');
    this.submitSub?.unsubscribe();
    this.submitSub = this.api.submitManualTrade(this.data.accountId, request).subscribe({
      next: (result) => {
        this.submitting.set(false);
        const label = result.status === 'executed'
          ? 'Manual position opened'
          : 'Manual order submitted';
        const suffix = result.comment ? ` (${result.comment})` : '';
        this.dialogRef.close({ placed: true, message: `${label}${suffix}` });
      },
      error: (err) => {
        this.submitting.set(false);
        this.errorMsg.set(err?.error?.error ?? 'Failed to submit manual trade');
      },
    });
  }

  private loadConfig(): void {
    this.configLoading.set(true);
    this.loadError.set('');
    this.configSub?.unsubscribe();
    this.configSub = this.api.getManualTradeConfig(this.data.accountId).subscribe({
      next: (config) => {
        this.config.set(config);
        this.initializeDefaults(config);
        this.configLoading.set(false);
        this.startQuotePolling();
        this.queueQuoteRefresh(true);
      },
      error: (err) => {
        this.loadError.set(err?.error?.error ?? 'Failed to load manual trade configuration');
        this.configLoading.set(false);
      },
    });
  }

  private initializeDefaults(config: ManualTradeConfigResponse): void {
    const preferredSymbol = this.data.preferredSymbol?.trim();
    const knownPreferred = preferredSymbol
      ? config.instruments.find((instrument) => instrument.symbol === preferredSymbol)?.symbol ?? preferredSymbol
      : '';
    const fallbackSymbol = knownPreferred || config.instruments[0]?.symbol || (this.isMT5Platform ? 'XAUUSD' : '');
    this.instrumentQuery.set(fallbackSymbol);
    this.selectedSymbol.set(fallbackSymbol);

    if (this.isMT5Platform) {
      this.volume.set(0.01);
      this.comment.set('ArpaBox manual');
      this.deviation.set(20);
    } else {
      this.amount.set(100);
      this.leverage.set(1);
      this.sizeMode.set('amount');
    }
  }

  private startQuotePolling(): void {
    if (this.quotePollTimer) clearInterval(this.quotePollTimer);
    this.quotePollTimer = setInterval(() => this.loadQuote(false), 3_000);
  }

  private queueQuoteRefresh(forceDefaults: boolean): void {
    if (this.quoteDebounceTimer) clearTimeout(this.quoteDebounceTimer);
    this.quoteDebounceTimer = setTimeout(() => this.loadQuote(forceDefaults), 200);
  }

  private loadQuote(forceDefaults: boolean): void {
    const symbol = this.selectedSymbol().trim();
    if (!symbol) {
      this.quote.set(null);
      this.quoteError.set('');
      return;
    }

    const params = this.isMT5Platform
      ? { symbol }
      : { symbol, instrumentId: this.selectedInstrument()?.instrumentId };

    if (this.isEtoroPlatform && !params.instrumentId) {
      this.quote.set(null);
      this.quoteError.set('Select a valid eToro instrument');
      return;
    }

    this.quoteLoading.set(true);
    this.quoteSub?.unsubscribe();
    this.quoteSub = this.api.getManualTradeQuote(this.data.accountId, params).subscribe({
      next: (quote) => {
        const hadQuote = !!this.quote();
        this.quote.set(quote);
        this.quoteLoading.set(false);
        this.quoteError.set('');

        if (forceDefaults || !hadQuote) {
          if (this.isMT5Platform && (!this.volume() || this.volume()! <= 0)) {
            this.volume.set(quote.volumeMin ?? 0.01);
          }
          if (this.isLimitOrder() && (!this.limitPrice() || this.limitPrice()! <= 0)) {
            this.limitPrice.set(this.suggestLimitPrice(quote));
          }
        }
      },
      error: (err) => {
        this.quoteLoading.set(false);
        this.quoteError.set(err?.error?.error ?? 'Quote unavailable');
        if (!this.quote()) this.quote.set(null);
      },
    });
  }

  private suggestLimitPrice(quote: ManualTradeQuoteResponse): number {
    const digits = quote.digits ?? 2;
    const point = quote.point ?? 0;
    const suggested = this.orderType() === 'buy_limit'
      ? Math.max(quote.bid - point, 0)
      : (quote.ask + point);
    return Number(suggested.toFixed(digits));
  }

  private resolveExactInstrument(query: string): ManualTradeInstrument | null {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return null;

    return this.config()?.instruments.find((instrument) => {
      return [
        instrument.symbol,
        instrument.alias ?? '',
        instrument.label,
      ].some((value) => value.toLowerCase() === normalized);
    }) ?? null;
  }

  private instrumentMatchScore(instrument: ManualTradeInstrument, query: string): number {
    const symbol = instrument.symbol.toLowerCase();
    const alias = (instrument.alias ?? '').toLowerCase();
    const label = instrument.label.toLowerCase();
    const description = (instrument.description ?? '').toLowerCase();
    const group = instrument.group.toLowerCase();

    let score = 0;
    if (symbol === query) score = Math.max(score, 120);
    if (alias === query) score = Math.max(score, 115);
    if (label === query) score = Math.max(score, 110);
    if (symbol.startsWith(query)) score = Math.max(score, 100);
    if (alias.startsWith(query)) score = Math.max(score, 92);
    if (label.startsWith(query)) score = Math.max(score, 88);
    if (symbol.includes(query)) score = Math.max(score, 80);
    if (alias.includes(query)) score = Math.max(score, 75);
    if (label.includes(query)) score = Math.max(score, 72);
    if (description.includes(query)) score = Math.max(score, 60);
    if (group.includes(query)) score = Math.max(score, 35);
    return score;
  }

  private buildSubmitRequest(): ManualTradeSubmitRequest | null {
    const orderType = this.orderType();
    const stopLoss = this.stopLoss() || undefined;
    const takeProfit = this.takeProfit() || undefined;

    if (this.isMT5Platform) {
      const symbol = this.selectedSymbol().trim();
      const volume = this.volume() ?? undefined;
      if (!symbol || volume == null) return null;
      return {
        orderType,
        symbol,
        volume,
        price: this.isLimitOrder() ? (this.limitPrice() ?? undefined) : undefined,
        stopLoss,
        takeProfit,
        comment: this.comment().trim() || 'ArpaBox manual',
        deviation: this.deviation() ?? 20,
      };
    }

    const instrumentId = this.selectedInstrument()?.instrumentId;
    if (!instrumentId) return null;
    return {
      orderType,
      symbol: this.selectedSymbol(),
      instrumentId,
      amount: this.sizeMode() === 'amount' || this.isLimitOrder() ? (this.amount() ?? undefined) : undefined,
      units: this.isMarketOrder() && this.sizeMode() === 'units' ? (this.units() ?? undefined) : undefined,
      leverage: this.leverage(),
      price: this.isLimitOrder() ? (this.limitPrice() ?? undefined) : undefined,
      stopLoss,
      takeProfit,
    };
  }
}