import { Component, ChangeDetectionStrategy, inject, signal, OnInit } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatTabsModule } from '@angular/material/tabs';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatChipsModule } from '@angular/material/chips';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';

import {
  AlertChannel,
  AlertEventDef,
  AlertFeedEntry,
  AlertSubscription,
  ApiService,
} from '../../core/api.service';
import { ChannelDialogComponent, ChannelDialogResult } from './channel-dialog.component';

@Component({
  selector: 'app-alerts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    FormsModule,
    DatePipe,
    MatTabsModule,
    MatIconModule,
    MatButtonModule,
    MatCardModule,
    MatDialogModule,
    MatTooltipModule,
    MatSnackBarModule,
    MatCheckboxModule,
    MatSlideToggleModule,
    MatExpansionModule,
    MatChipsModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
  ],
  templateUrl: './alerts.component.html',
  styleUrl: './alerts.component.scss',
})
export class AlertsComponent implements OnInit {
  private api = inject(ApiService);
  private dialog = inject(MatDialog);
  private snack = inject(MatSnackBar);

  protected channels = signal<AlertChannel[]>([]);
  protected events = signal<AlertEventDef[]>([]);
  protected subscriptions = signal<AlertSubscription[]>([]);
  protected feed = signal<AlertFeedEntry[]>([]);
  protected loading = signal(true);
  protected feedSeverityFilter = signal<string>('');
  protected feedSearch = signal<string>('');

  ngOnInit(): void {
    this.refreshAll();
  }

  protected refreshAll(): void {
    this.loading.set(true);
    this.api.getAlertEvents().subscribe(r => this.events.set(r.events));
    this.api.getAlertsChannels().subscribe(r => this.channels.set(r.channels));
    this.api.getAlertSubscriptions().subscribe(r => this.subscriptions.set(r.subscriptions));
    this.refreshFeed();
  }

  protected refreshFeed(): void {
    this.api.getAlertsFeed({
      severity: this.feedSeverityFilter() || undefined,
      search: this.feedSearch() || undefined,
      limit: 200,
    }).subscribe(r => {
      this.feed.set(r.entries);
      this.loading.set(false);
    });
  }

  // ── Channels ──────────────────────────────────────────────────────────────

  protected addChannel(): void {
    const ref = this.dialog.open(ChannelDialogComponent, { width: '480px', data: {} });
    ref.afterClosed().subscribe((result?: ChannelDialogResult) => {
      if (!result) return;
      this.api.createAlertChannel(result).subscribe({
        next: () => {
          this.snack.open('Channel created. Run "Test" to verify it.', 'OK', { duration: 4000 });
          this.api.getAlertsChannels().subscribe(r => this.channels.set(r.channels));
        },
        error: err => this.snack.open(`Failed: ${err.error?.error ?? err.message}`, 'OK', { duration: 5000 }),
      });
    });
  }

  protected editChannel(channel: AlertChannel): void {
    const ref = this.dialog.open(ChannelDialogComponent, {
      width: '480px',
      data: { channel },
    });
    ref.afterClosed().subscribe((result?: ChannelDialogResult) => {
      if (!result) return;
      this.api.updateAlertChannel(channel.id, result).subscribe({
        next: () => {
          this.snack.open('Channel updated.', 'OK', { duration: 3000 });
          this.api.getAlertsChannels().subscribe(r => this.channels.set(r.channels));
        },
        error: err => this.snack.open(`Failed: ${err.error?.error ?? err.message}`, 'OK', { duration: 5000 }),
      });
    });
  }

  protected toggleChannel(channel: AlertChannel, enabled: boolean): void {
    this.api.updateAlertChannel(channel.id, { enabled }).subscribe(r => {
      this.channels.update(list => list.map(c => c.id === channel.id ? r.channel : c));
    });
  }

  protected testChannel(channel: AlertChannel): void {
    this.api.testAlertChannel(channel.id).subscribe({
      next: r => {
        this.snack.open(`Test sent to ${channel.name}.`, 'OK', { duration: 4000 });
        if (r.channel) {
          this.channels.update(list => list.map(c => c.id === channel.id ? r.channel! : c));
        }
      },
      error: err => this.snack.open(`Test failed: ${err.error?.error ?? err.message}`, 'OK', { duration: 6000 }),
    });
  }

  protected deleteChannel(channel: AlertChannel): void {
    if (channel.type === 'inapp') return;
    if (!confirm(`Delete channel "${channel.name}"?`)) return;
    this.api.deleteAlertChannel(channel.id).subscribe(() => {
      this.snack.open('Channel deleted.', 'OK', { duration: 3000 });
      this.refreshAll();
    });
  }

  // ── Subscriptions ─────────────────────────────────────────────────────────

  protected isSubscribed(eventId: string, channelId: string): boolean {
    return this.subscriptions().some(s => s.eventId === eventId && s.channelId === channelId && s.enabled);
  }

  protected toggleSubscription(eventId: string, channelId: string, enabled: boolean): void {
    const next = [...this.subscriptions()];
    const idx = next.findIndex(s => s.eventId === eventId && s.channelId === channelId);
    if (idx >= 0) next[idx] = { ...next[idx], enabled };
    else next.push({ eventId, channelId, enabled });
    this.subscriptions.set(next);
    this.api.saveAlertSubscriptions(next).subscribe();
  }

  protected get groupedEvents(): Array<{ category: string; items: AlertEventDef[] }> {
    const map = new Map<string, AlertEventDef[]>();
    for (const e of this.events()) {
      const arr = map.get(e.category) ?? [];
      arr.push(e);
      map.set(e.category, arr);
    }
    return Array.from(map.entries()).map(([category, items]) => ({ category, items }));
  }

  protected get externalChannels(): AlertChannel[] {
    return this.channels().filter(c => c.type !== 'inapp');
  }

  protected get inAppChannel(): AlertChannel | undefined {
    return this.channels().find(c => c.type === 'inapp');
  }

  // ── Feed ──────────────────────────────────────────────────────────────────

  protected markAllRead(): void {
    this.api.markAlertsRead().subscribe(() => this.refreshFeed());
  }

  protected onSeverityFilterChange(value: string): void {
    this.feedSeverityFilter.set(value);
    this.refreshFeed();
  }

  protected onSearchChange(value: string): void {
    this.feedSearch.set(value);
    this.refreshFeed();
  }

  protected severityIcon(s: string): string {
    return ({
      debug: 'bug_report',
      info: 'info',
      success: 'check_circle',
      warning: 'warning',
      error: 'error',
    } as Record<string, string>)[s] ?? 'circle';
  }

  protected channelIcon(t: string): string {
    return ({
      inapp: 'notifications',
      telegram: 'send',
      discord: 'forum',
    } as Record<string, string>)[t] ?? 'circle';
  }

  protected emitTest(): void {
    this.api.emitTestAlert({
      eventDefId: 'system.test',
      title: 'Manual test alert',
      message: 'Triggered from the cockpit Alerts page.',
      severity: 'info',
    }).subscribe(() => {
      this.snack.open('Test alert emitted.', 'OK', { duration: 3000 });
      this.refreshFeed();
    });
  }
}
