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
                  <mat-form-field appearance="outline" class="compact">
                    <mat-label>{{ inp.title }}</mat-label>
                    <input matInput
                           [value]="getString(inp.var)"
                           (input)="onValueChange(inp.var, $any($event.target).value)">
                  </mat-form-field>
                }
                @case ('color') {
                  <div class="color-field">
                    <label>{{ inp.title }}</label>
                    <input type="color"
                           [value]="getString(inp.var)"
                           (input)="onValueChange(inp.var, $any($event.target).value)">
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
    .pine-input-editor {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 8px;
      overflow-y: auto;
      max-height: 100%;
    }
    .editor-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 4px;
    }
    .editor-title {
      font-weight: 500;
      font-size: 13px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      color: #aaa;
    }
    .input-group {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .group-name {
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      color: #888;
      padding: 4px 4px 0;
    }
    .input-field {
      padding: 0 4px;
    }
    .compact {
      width: 100%;
    }
    :host ::ng-deep .compact .mat-mdc-form-field-infix {
      min-height: 36px;
      padding: 4px 0 !important;
    }
    :host ::ng-deep .compact .mat-mdc-text-field-wrapper {
      padding: 0 8px;
    }
    .color-field {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 4px 0;
    }
    .color-field label {
      font-size: 13px;
      flex: 1;
    }
    .color-field input[type="color"] {
      width: 32px;
      height: 24px;
      border: none;
      cursor: pointer;
      background: transparent;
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
}
