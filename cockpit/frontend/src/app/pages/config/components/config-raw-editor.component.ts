import {
  Component,
  ChangeDetectionStrategy,
  input,
  output,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-config-raw-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, MatIconModule],
  template: `
    <div class="editor-wrap">
      <div class="editor-header">
        <mat-icon>description</mat-icon>
        <span>arpabox.toml</span>
      </div>
      <textarea
        class="toml-editor mono"
        [ngModel]="content()"
        (ngModelChange)="contentChange.emit($event)"
        spellcheck="false"
        autocomplete="off"
      ></textarea>
    </div>
  `,
  styles: `
    :host { display: block; }

    .editor-wrap {
      border: 1px solid var(--ab-border);
      border-radius: var(--ab-radius);
      overflow: hidden;
      background: var(--ab-surface);
    }

    .editor-header {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 16px;
      background: var(--ab-surface-alt);
      border-bottom: 1px solid var(--ab-border);
      font-size: 13px;
      color: var(--ab-text-secondary);

      mat-icon {
        font-size: 16px;
        width: 16px;
        height: 16px;
      }
    }

    .toml-editor {
      width: 100%;
      min-height: 480px;
      padding: 16px;
      border: none;
      outline: none;
      resize: vertical;
      background: var(--ab-bg);
      color: var(--ab-text);
      font-size: 13px;
      line-height: 1.6;
      tab-size: 4;
      box-sizing: border-box;
    }
  `,
})
export class ConfigRawEditorComponent {
  content = input.required<string>();
  contentChange = output<string>();
}
