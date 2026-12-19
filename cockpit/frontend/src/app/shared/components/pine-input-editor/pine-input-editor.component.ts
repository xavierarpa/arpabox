import {
  Component, ChangeDetectionStrategy, input, output, computed, signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { PineInput } from '../../../pages/logs/trade-viewer/models/trade-viewer.models';

interface InputGroup {
  name: string;
  inputs: PineInput[];
}

@Component({
  selector: 'app-pine-input-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatSlideToggleModule,
    MatSelectModule,
    MatTooltipModule,
    MatButtonModule,
    MatIconModule,
  ],
  template: `
    <div class="pine-input-editor">
      <div class="editor-header">
        <span class="editor-title">Inputs</span>
        <button mat-icon-button (click)="resetClick.emit()" matTooltip="Reset to defaults">
          <mat-icon>restart_alt</mat-icon>
        </button>
      </div>

      @for (group of groups(); track group.name) {
        <div class="input-group">
          <div class="group-name">{{ group.name }}</div>
          @for (inp of group.inputs; track inp.var) {
            <div class="input-field" [matTooltip]="inp.tooltip ?? ''">
              @switch (inp.type) {
                @case ('bool') {
                  <mat-slide-toggle
                    [checked]="getBool(inp.var)"
                    (change)="onValueChange(inp.var, $event.checked)">
                    {{ inp.title }}
                  </mat-slide-toggle>
                }
                @case ('int') {
                  <mat-form-field appearance="outline" class="compact">
                    <mat-label>{{ inp.title }}</mat-label>
                    <input matInput type="number"
                           [value]="getNumber(inp.var)"
                           [attr.min]="inp.min"
                           [attr.max]="inp.max"
                           [step]="inp.step ?? 1"
                           (input)="onValueChange(inp.var, +$any($event.target).value)">
                  </mat-form-field>
                }
                @case ('float') {
                  <mat-form-field appearance="outline" class="compact">
                    <mat-label>{{ inp.title }}</mat-label>
                    <input matInput type="number"
                           [value]="getNumber(inp.var)"
                           [attr.min]="inp.min"
                           [attr.max]="inp.max"
                           [step]="inp.step ?? 0.01"
                           (input)="onValueChange(inp.var, +$any($event.target).value)">
                  </mat-form-field>
                }
                @case ('string') {
                  @if (inp.options && inp.options.length > 0) {
                    <mat-form-field appearance="outline" class="compact">
                      <mat-label>{{ inp.title }}</mat-label>
                      <mat-select
                        [value]="getString(inp.var)"
                        (selectionChange)="onValueChange(inp.var, $event.value)">
                        @for (opt of inp.options; track opt) {
                          <mat-option [value]="opt">{{ opt }}</mat-option>
                        }
                      </mat-select>
                    </mat-form-field>
                  } @else {
                    <mat-form-field appearance="outline" class="compact">
                      <mat-label>{{ inp.title }}</mat-label>
                      <input matInput
                             [value]="getString(inp.var)"
                             (input)="onValueChange(inp.var, $any($event.target).value)">
                    </mat-form-field>
                  }
                }
                @case ('color') {
                  <div class="color-field">
                    <label>{{ inp.title }}</label>
                    <div class="color-controls">
                      <input type="color"
                             [value]="getColorHex(inp.var)"
                             (input)="onColorHexChange(inp.var, $any($event.target).value)">
                      <input type="range" min="0" max="100" step="1"
                             class="alpha-slider"
                             [title]="'Alpha: ' + getColorAlphaPct(inp.var) + '%'"
                             [value]="getColorAlphaPct(inp.var)"
                             (input)="onColorAlphaChange(inp.var, +$any($event.target).value)">
                      <span class="alpha-value">{{ getColorAlphaPct(inp.var) }}%</span>
                    </div>
                  </div>
                }
                @case ('session') {
                  <mat-form-field appearance="outline" class="compact">
                    <mat-label>{{ inp.title }}</mat-label>
                    <input matInput
                           [value]="getString(inp.var)"
                           (input)="onValueChange(inp.var, $any($event.target).value)"
                           placeholder="HHMM-HHMM">
                  </mat-form-field>
                }
                @default {
                  <mat-form-field appearance="outline" class="compact">
                    <mat-label>{{ inp.title }}</mat-label>
                    <input matInput
                           [value]="getString(inp.var)"
                           (input)="onValueChange(inp.var, $any($event.target).value)">
                  </mat-form-field>
                }
              }
            </div>
          }
        </div>
      }
    </div>
  `,
  styles: [`
    :host {
      display: block;
      height: 100%;
    }
    .pine-input-editor {
      display: flex;
      flex-direction: column;
      padding: 12px 16px 20px;
      overflow-y: auto;
      max-height: 100%;
      box-sizing: border-box;
    }
    .editor-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 2px 10px;
      margin-bottom: 6px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.06);
    }
    .editor-title {
      font-weight: 600;
      font-size: 12px;
      text-transform: uppercase;
      letter-spacing: 0.6px;
      color: #bbb;
    }
    .editor-header button.mat-mdc-icon-button {
      width: 32px;
      height: 32px;
      padding: 0;
      line-height: 32px;
    }
    .input-group {
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding: 14px 2px 6px;
      margin-top: 6px;
      border-top: 1px solid rgba(255, 255, 255, 0.05);
    }
    .input-group:first-of-type {
      padding-top: 4px;
      margin-top: 0;
      border-top: none;
    }
    .group-name {
      font-size: 10.5px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.8px;
      color: #8a8a8a;
      padding: 0 2px;
      margin-bottom: 4px;
    }
    .input-field {
      padding: 2px 2px;
    }
    .input-field mat-slide-toggle {
      display: flex;
      padding: 4px 2px;
    }
    .compact {
      width: 100%;
      display: block;
    }
    :host ::ng-deep .compact .mat-mdc-form-field-infix {
      min-height: 38px;
      padding: 8px 0 !important;
    }
    :host ::ng-deep .compact .mat-mdc-text-field-wrapper {
      padding: 0 12px;
    }
    :host ::ng-deep .compact.mat-mdc-form-field {
      margin-bottom: 0;
    }
    :host ::ng-deep .compact .mat-mdc-form-field-subscript-wrapper {
      display: none;
    }
    .color-field {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 6px 4px 6px 2px;
      min-height: 34px;
    }
    .color-field label {
      font-size: 13px;
      color: #ddd;
      flex: 1;
    }
    .color-controls {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-shrink: 0;
    }
    .color-controls input[type="color"] {
      width: 36px;
      height: 22px;
      border: 1px solid rgba(255, 255, 255, 0.18);
      border-radius: 3px;
      cursor: pointer;
      background: transparent;
      padding: 0;
      flex-shrink: 0;
    }
    .alpha-slider {
      width: 80px;
      cursor: pointer;
    }
    .alpha-value {
      font-size: 11px;
      color: #9ca3af;
      font-family: var(--ab-font-mono, monospace);
      min-width: 36px;
      text-align: right;
    }
  `],
})
export class PineInputEditorComponent {
  readonly inputs = input.required<PineInput[]>();
  readonly values = input.required<Record<string, unknown>>();
  readonly valueChange = output<{ var: string; value: unknown }>();
  readonly resetClick = output<void>();

  protected readonly groups = computed<InputGroup[]>(() => {
    const inp = this.inputs();
    const map = new Map<string, PineInput[]>();
    for (const i of inp) {
      const g = i.group || 'General';
      if (!map.has(g)) map.set(g, []);
      map.get(g)!.push(i);
    }
    return Array.from(map.entries()).map(([name, inputs]) => ({ name, inputs }));
  });

  protected getBool(varName: string): boolean {
    return !!this.values()[varName];
  }

  protected getNumber(varName: string): number {
    return Number(this.values()[varName]) || 0;
  }

  protected getString(varName: string): string {
    return String(this.values()[varName] ?? '');
  }

  protected onValueChange(varName: string, value: unknown): void {
    this.valueChange.emit({ var: varName, value });
  }

  // ── Color + alpha helpers ─────────────────────────────────────────
  //
  // Stored color values can be any of: `#rgb`, `#rrggbb`, `#rrggbbaa`,
  // `rgb(r,g,b)`, `rgba(r,g,b,a)`, or a named CSS color. We parse them into
  // a {hex: '#rrggbb', alpha: 0..1} pair so the native color picker and
  // alpha slider can edit them independently, then recombine on change.
  // Output is always `rgba(r,g,b,a.aaa)` which every downstream consumer
  // (Canvas, lightweight-charts, pine-runtime) accepts.

  protected getColorHex(varName: string): string {
    return this.parseColor(this.getString(varName)).hex;
  }

  protected getColorAlphaPct(varName: string): number {
    return Math.round(this.parseColor(this.getString(varName)).alpha * 100);
  }

  protected onColorHexChange(varName: string, hex: string): void {
    const alpha = this.parseColor(this.getString(varName)).alpha;
    this.valueChange.emit({ var: varName, value: this.buildRgba(hex, alpha) });
  }

  protected onColorAlphaChange(varName: string, alphaPct: number): void {
    const hex = this.parseColor(this.getString(varName)).hex;
    this.valueChange.emit({ var: varName, value: this.buildRgba(hex, alphaPct / 100) });
  }

  private parseColor(raw: string): { hex: string; alpha: number } {
    const fallback = { hex: '#808080', alpha: 1 };
    if (!raw) return fallback;
    const s = raw.trim();

    if (s.startsWith('#')) {
      const hex = s.slice(1);
      if (hex.length === 3) {
        const r = hex[0], g = hex[1], b = hex[2];
        return { hex: `#${r}${r}${g}${g}${b}${b}`, alpha: 1 };
      }
      if (hex.length === 6) return { hex: `#${hex.toLowerCase()}`, alpha: 1 };
      if (hex.length === 8) {
        const a = parseInt(hex.slice(6, 8), 16) / 255;
        return { hex: `#${hex.slice(0, 6).toLowerCase()}`, alpha: isNaN(a) ? 1 : a };
      }
      return fallback;
    }

    const m = s.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/i);
    if (m) {
      const r = Math.max(0, Math.min(255, parseInt(m[1], 10)));
      const g = Math.max(0, Math.min(255, parseInt(m[2], 10)));
      const b = Math.max(0, Math.min(255, parseInt(m[3], 10)));
      const a = m[4] !== undefined ? Math.max(0, Math.min(1, parseFloat(m[4]))) : 1;
      const hex = `#${this.toHex(r)}${this.toHex(g)}${this.toHex(b)}`;
      return { hex, alpha: a };
    }

    return fallback;
  }

  private buildRgba(hex: string, alpha: number): string {
    const h = hex.startsWith('#') ? hex.slice(1) : hex;
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    const a = Math.max(0, Math.min(1, alpha));
    return `rgba(${r},${g},${b},${a.toFixed(3)})`;
  }

  private toHex(n: number): string {
    return n.toString(16).padStart(2, '0');
  }
}
