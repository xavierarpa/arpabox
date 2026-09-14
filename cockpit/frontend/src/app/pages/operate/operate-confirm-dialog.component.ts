import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';

export interface OperateConfirmDialogData {
  title: string;
  message: string;
  confirmLabel: string;
}

@Component({
  selector: 'app-operate-confirm-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatDialogModule, MatButtonModule],
  template: `
    <h2 mat-dialog-title>{{ data.title }}</h2>
    <mat-dialog-content><p>{{ data.message }}</p></mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button [mat-dialog-close]="false" cdkFocusInitial>Cancel</button>
      <button mat-flat-button color="warn" [mat-dialog-close]="true">{{ data.confirmLabel }}</button>
    </mat-dialog-actions>
  `,
  styles: `
    :host { display: flex; flex-direction: column; min-width: 0; max-height: 100%; }
    p { line-height: 1.6; overflow-wrap: anywhere; margin: 0; }
    mat-dialog-actions { flex-shrink: 0; flex-wrap: wrap; gap: 4px; }
  `,
})
export class OperateConfirmDialogComponent {
  readonly data = inject<OperateConfirmDialogData>(MAT_DIALOG_DATA);
}
