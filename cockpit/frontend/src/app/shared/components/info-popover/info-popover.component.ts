import { ChangeDetectionStrategy, Component, ElementRef, afterRenderEffect, computed, input, signal, viewChild } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-info-popover',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  host: {
    class: 'info-popover-host',
  },
  template: `
    <button
      #trigger
      type="button"
      class="info-trigger"
      [attr.aria-label]="label()"
      aria-haspopup="dialog"
      [attr.aria-expanded]="open()"
      (click)="toggle()">
      <mat-icon>info</mat-icon>
    </button>

    @if (open()) {
      <button
        type="button"
        class="popover-backdrop"
        aria-label="Close information"
        (click)="close()">
      </button>

      <div
        #panel
        class="popover-panel"
        [class.is-positioned]="positioned()"
        [style.top.px]="panelTop()"
        [style.left.px]="panelLeft()"
        role="dialog"
        [attr.aria-label]="label()"
        (click)="$event.stopPropagation()">
        {{ text() }}
      </div>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      position: relative;
      flex-shrink: 0;
    }

    .info-trigger {
      position: relative;
      z-index: 2502;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 20px;
      height: 20px;
      border: 0;
      border-radius: 50%;
      background: transparent;
      color: var(--ab-text-muted);
      cursor: pointer;
      padding: 0;
    }

    .info-trigger:hover {
      color: var(--ab-text);
      background: rgba(255, 255, 255, 0.05);
    }

    .info-trigger:focus-visible {
      outline: 2px solid color-mix(in srgb, var(--ab-accent) 60%, white 40%);
      outline-offset: 2px;
    }

    .info-trigger mat-icon {
      font-size: 18px;
      width: 18px;
      height: 18px;
    }

    .popover-backdrop {
      position: fixed;
      inset: 0;
      border: 0;
      background: transparent;
      padding: 0;
      margin: 0;
      z-index: 2500;
      cursor: default;
    }

    .popover-panel {
      position: fixed;
      z-index: 2501;
      width: min(320px, calc(100vw - 32px));
      max-height: min(280px, calc(100vh - 24px));
      overflow: auto;
      padding: 12px 14px;
      border-radius: 12px;
      border: 1px solid rgba(255, 255, 255, 0.12);
      background: #111214;
      color: var(--ab-text-secondary);
      line-height: 1.55;
      font-size: 13px;
      box-shadow: 0 14px 40px rgba(0, 0, 0, 0.45);
      white-space: pre-wrap;
      opacity: 0;
      transform: translateY(4px);
      transition: opacity 120ms ease, transform 120ms ease;
    }

    .popover-panel.is-positioned {
      opacity: 1;
      transform: translateY(0);
    }

    @media (max-width: 640px) {
      .popover-panel {
        width: min(320px, calc(100vw - 24px));
      }
    }
  `,
})
export class InfoPopoverComponent {
  text = input.required<string>();
  label = input('More information');

  protected readonly open = signal(false);
  protected readonly panelTop = signal<number | null>(null);
  protected readonly panelLeft = signal<number | null>(null);
  protected readonly positioned = computed(() => this.panelTop() !== null && this.panelLeft() !== null);

  private readonly triggerRef = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  private readonly panelRef = viewChild<ElementRef<HTMLDivElement>>('panel');

  constructor() {
    afterRenderEffect(() => {
      if (!this.open()) return;
      this.syncPosition();
    });
  }

  protected toggle(): void {
    const next = !this.open();
    if (!next) {
      this.resetPosition();
    }
    this.open.set(next);
  }

  protected close(): void {
    this.open.set(false);
    this.resetPosition();
  }

  private syncPosition(): void {
    const trigger = this.triggerRef().nativeElement;
    const panel = this.panelRef()?.nativeElement;
    if (!panel) return;

    const margin = 12;
    const gap = 10;
    const triggerRect = trigger.getBoundingClientRect();
    const panelRect = panel.getBoundingClientRect();
    const maxLeft = Math.max(margin, window.innerWidth - panelRect.width - margin);
    const preferredLeft = triggerRect.right - panelRect.width;
    const left = Math.min(Math.max(margin, preferredLeft), maxLeft);

    let top = triggerRect.bottom + gap;
    if (top + panelRect.height > window.innerHeight - margin) {
      top = Math.max(margin, triggerRect.top - panelRect.height - gap);
    }

    this.panelLeft.set(Math.round(left));
    this.panelTop.set(Math.round(top));
  }

  private resetPosition(): void {
    this.panelTop.set(null);
    this.panelLeft.set(null);
  }
}