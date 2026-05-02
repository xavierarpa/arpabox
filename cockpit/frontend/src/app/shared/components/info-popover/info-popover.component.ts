import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';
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
        class="popover-panel"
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
      z-index: 1002;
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
      z-index: 1000;
      cursor: default;
    }

    .popover-panel {
      position: absolute;
      top: calc(100% + 10px);
      right: 0;
      z-index: 1001;
      width: min(320px, calc(100vw - 32px));
      padding: 12px 14px;
      border-radius: 12px;
      border: 1px solid rgba(255, 255, 255, 0.12);
      background: #111214;
      color: var(--ab-text-secondary);
      line-height: 1.55;
      font-size: 13px;
      box-shadow: 0 14px 40px rgba(0, 0, 0, 0.45);
      white-space: pre-wrap;
    }

    @media (max-width: 640px) {
      .popover-panel {
        right: auto;
        left: 50%;
        transform: translateX(-50%);
        width: min(320px, calc(100vw - 24px));
      }
    }
  `,
})
export class InfoPopoverComponent {
  text = input.required<string>();
  label = input('More information');

  protected readonly open = signal(false);

  protected toggle(): void {
    this.open.update(value => !value);
  }

  protected close(): void {
    this.open.set(false);
  }
}