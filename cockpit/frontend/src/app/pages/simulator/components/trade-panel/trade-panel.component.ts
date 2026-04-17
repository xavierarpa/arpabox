import {
  Component,
  ChangeDetectionStrategy,
  input,
  output,
  signal,
  computed,
  effect,
  inject,
  ElementRef,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { DecimalPipe } from '@angular/common';
import { TradeDirection, TradeOrder } from '../../models/simulator.models';

@Component({
  selector: 'app-trade-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    DecimalPipe,
    MatButtonModule,
    MatIconModule,
    MatButtonToggleModule,
    MatSlideToggleModule,
    MatFormFieldModule,
    MatInputModule,
  ],
  templateUrl: './trade-panel.component.html',
  styleUrl: './trade-panel.component.scss',
})
export class TradePanelComponent {
  /** Current candle close price — entry price */
  currentPrice = input.required<number>();
  /** Account capital */
  capital = input(10_000);
  /** Default risk % */
  defaultRisk = input(1);
  /** Visible price range from chart — used for smart SL/TP defaults */
  visibleRange = input<{ high: number; low: number } | null>(null);

  /** Emitted when user places a trade */
  placeTrade = output<TradeOrder>();
  /** Emitted when user cancels */
  cancel = output<void>();
  /** Emitted when SL price changes (for chart price line) */
  slChange = output<number | null>();
  /** Emitted when TP price changes (for chart price line) */
  tpChange = output<number | null>();

  // Host element ref for drag (the <app-trade-panel> host)
  private readonly hostEl = inject(ElementRef<HTMLElement>);

  // Internal state
  dir = signal<TradeDirection>('LONG');
  slEnabled = signal(true);
  tpEnabled = signal(true);
  riskPct = signal(1);

  /** SL price — written by input field and by parent (drag) */
  slPrice = signal(0);
  /** TP price — written by input field and by parent (drag) */
  tpPrice = signal(0);

  // Initialize defaults when currentPrice becomes available
  private initialized = false;
  constructor() {
    effect(() => {
      const price = this.currentPrice();
      const risk = this.defaultRisk();
      if (price > 0 && !this.initialized) {
        this.initialized = true;
        this.riskPct.set(risk);
        this._setDefaults(price);
      }
    });
  }

  // Derived
  slDistance = computed(() => {
    if (!this.slEnabled()) return 0;
    return Math.abs(this.currentPrice() - this.slPrice());
  });

  tpDistance = computed(() => {
    if (!this.tpEnabled() || !this.tpPrice()) return 0;
    return Math.abs(this.tpPrice() - this.currentPrice());
  });

  rr = computed(() => {
    const slDist = this.slDistance();
    if (slDist <= 0) return 0;
    const tpDist = this.tpDistance();
    return Math.round((tpDist / slDist) * 100) / 100;
  });

  riskAmount = computed(() => {
    return Math.round(this.capital() * (this.riskPct() / 100) * 100) / 100;
  });

  lotSize = computed(() => {
    const slDist = this.slDistance();
    if (slDist <= 0) return 0;
    return Math.round((this.riskAmount() / slDist) * 100) / 100;
  });

  /** Potential loss amount at SL */
  slMoney = computed(() => {
    const dist = this.slDistance();
    if (dist <= 0) return 0;
    return -Math.round(this.riskAmount() * 100) / 100;
  });

  /** Potential profit amount at TP */
  tpMoney = computed(() => {
    const slDist = this.slDistance();
    const tpDist = this.tpDistance();
    if (slDist <= 0 || tpDist <= 0) return 0;
    const lots = this.lotSize();
    return Math.round(lots * tpDist * 100) / 100;
  });

  // ── Panel drag state ────────────────────────────────────
  private panelDragging = false;
  private panelDragOffset = { x: 0, y: 0 };
  private panelDragBound = {
    mousemove: (e: MouseEvent) => this._onPanelDragMove(e),
    mouseup: () => this._onPanelDragEnd(),
  };

  // Methods
  setDir(d: TradeDirection): void {
    this.dir.set(d);
    this._setDefaults(this.currentPrice());
  }

  onSlToggle(enabled: boolean): void {
    this.slEnabled.set(enabled);
    this.slChange.emit(enabled ? this.slPrice() : null);
  }

  onTpToggle(enabled: boolean): void {
    this.tpEnabled.set(enabled);
    this.tpChange.emit(enabled ? this.tpPrice() : null);
  }

  onSlInput(val: number): void {
    this.slPrice.set(val);
    if (this.slEnabled()) this.slChange.emit(val);
  }

  onTpInput(val: number): void {
    this.tpPrice.set(val);
    if (this.tpEnabled()) this.tpChange.emit(val);
  }

  onRiskInput(val: number): void {
    this.riskPct.set(val);
  }

  /** Called by parent when user drags SL line on chart */
  updateSlFromDrag(price: number): void {
    this.slPrice.set(price);
  }

  /** Called by parent when user drags TP line on chart */
  updateTpFromDrag(price: number): void {
    this.tpPrice.set(price);
  }

  onPlace(): void {
    this.placeTrade.emit({
      dir: this.dir(),
      sl: this.slEnabled() ? this.slPrice() : this.slPrice(), // SL always required
      tp: this.tpEnabled() ? this.tpPrice() : null,
      riskPct: this.riskPct(),
    });
  }

  onCancel(): void {
    this.cancel.emit();
  }

  // ── Panel drag ────────────────────────────────────────

  onHeaderMouseDown(e: MouseEvent): void {
    const el = this.hostEl.nativeElement;
    this.panelDragging = true;
    const rect = el.getBoundingClientRect();
    this.panelDragOffset = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    document.addEventListener('mousemove', this.panelDragBound.mousemove);
    document.addEventListener('mouseup', this.panelDragBound.mouseup);
    e.preventDefault();
  }

  private _onPanelDragMove(e: MouseEvent): void {
    if (!this.panelDragging) return;
    const el = this.hostEl.nativeElement;
    const parent = el.parentElement;
    if (!parent) return;
    const parentRect = parent.getBoundingClientRect();
    const x = e.clientX - parentRect.left - this.panelDragOffset.x;
    const y = e.clientY - parentRect.top - this.panelDragOffset.y;
    const maxX = parentRect.width - el.offsetWidth;
    const maxY = parentRect.height - el.offsetHeight;
    // Set position on host element directly, override right→left
    el.style.left = `${Math.max(0, Math.min(x, maxX))}px`;
    el.style.top = `${Math.max(0, Math.min(y, maxY))}px`;
    el.style.right = 'unset';
  }

  private _onPanelDragEnd(): void {
    this.panelDragging = false;
    document.removeEventListener('mousemove', this.panelDragBound.mousemove);
    document.removeEventListener('mouseup', this.panelDragBound.mouseup);
  }

  private _setDefaults(price: number): void {
    const range = this.visibleRange();
    let offset: number;
    if (range && range.high > range.low) {
      // Use ~15% of visible price range for SL, ~30% for TP
      offset = (range.high - range.low) * 0.15;
    } else {
      offset = price * 0.005;
    }
    if (this.dir() === 'LONG') {
      this.slPrice.set(Math.round((price - offset) * 100000) / 100000);
      this.tpPrice.set(Math.round((price + offset * 2) * 100000) / 100000);
    } else {
      this.slPrice.set(Math.round((price + offset) * 100000) / 100000);
      this.tpPrice.set(Math.round((price - offset * 2) * 100000) / 100000);
    }
    this.slChange.emit(this.slPrice());
    this.tpChange.emit(this.tpPrice());
  }
}
