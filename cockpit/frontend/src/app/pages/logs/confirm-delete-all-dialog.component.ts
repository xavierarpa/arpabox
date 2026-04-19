import { Component, ChangeDetectionStrategy } from '@angular/core';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';

@Component({
  selector: 'app-confirm-delete-all-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatDialogModule, MatButtonModule],
  template: `
    <h2 mat-dialog-title>Delete All Logs</h2>
    <mat-dialog-content>
      Are you sure you want to delete all backtest logs? This action cannot be undone.
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button (click)="dialogRef.close(false)">Cancel</button>
      <button mat-raised-button color="warn" (click)="dialogRef.close(true)">Delete All</button>
    </mat-dialog-actions>
  `,
})
export class ConfirmDeleteAllDialogComponent {
  constructor(public dialogRef: MatDialogRef<ConfirmDeleteAllDialogComponent>) {}
}
