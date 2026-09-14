import { Component, ChangeDetectionStrategy, DestroyRef, computed, inject, signal } from '@angular/core';
import { DatePipe, JsonPipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, finalize } from 'rxjs';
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
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { AlertChannel, AlertEventDef, AlertFeedEntry, AlertSubscription, ApiService } from '../../core/api.service';
import { ChannelDialogComponent, ChannelDialogResult } from './channel-dialog.component';

@Component({
  selector: 'app-alerts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe, JsonPipe, MatTabsModule, MatIconModule, MatButtonModule, MatCardModule,
    MatDialogModule, MatTooltipModule, MatSnackBarModule, MatCheckboxModule,
    MatSlideToggleModule, MatExpansionModule, MatFormFieldModule, MatInputModule,
    MatSelectModule, MatProgressBarModule,
  ],
  templateUrl: './alerts.component.html',
  styleUrl: './alerts.component.scss',
})
export class AlertsComponent {
  private readonly api = inject(ApiService);
  private readonly dialog = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly saving = signal(false);
  protected readonly mutationError = signal('');
  protected readonly feedSeverityFilter = signal('');
  protected readonly feedSearch = signal('');
  private readonly channelResource = httpResource<{ channels: AlertChannel[] }>(() => '/api/alerts/channels');
  private readonly eventResource = httpResource<{ events: AlertEventDef[] }>(() => '/api/alerts/events');
  private readonly subscriptionResource = httpResource<{ subscriptions: AlertSubscription[] }>(() => '/api/alerts/subscriptions');
  private readonly feedResource = httpResource<{ entries: AlertFeedEntry[]; unread: number }>(() => ({
    url: '/api/alerts/feed',
    params: { limit: 200, severity: this.feedSeverityFilter(), search: this.feedSearch() },
  }));

  protected readonly channels = computed(() => this.channelResource.hasValue() ? this.channelResource.value().channels : []);
  protected readonly events = computed(() => this.eventResource.hasValue() ? this.eventResource.value().events : []);
  protected readonly subscriptions = computed(() => this.subscriptionResource.hasValue() ? this.subscriptionResource.value().subscriptions : []);
  protected readonly feed = computed(() => this.feedResource.hasValue() ? this.feedResource.value().entries : []);
  protected readonly unread = computed(() => this.feedResource.hasValue() ? this.feedResource.value().unread : null);
  protected readonly loading = computed(() =>
    this.channelResource.isLoading() || this.eventResource.isLoading()
    || this.subscriptionResource.isLoading() || this.feedResource.isLoading(),
  );
  protected readonly loadError = computed(() =>
    !!(this.channelResource.error() || this.eventResource.error()
    || this.subscriptionResource.error() || this.feedResource.error()),
  );
  protected readonly externalChannels = computed(() => this.channels().filter(channel => channel.type !== 'inapp'));
  protected readonly groupedEvents = computed(() => {
    const groups = new Map<string, AlertEventDef[]>();
    for (const event of this.events()) {
      const items = groups.get(event.category) ?? [];
      items.push(event);
      groups.set(event.category, items);
    }
    return Array.from(groups, ([category, items]) => ({ category, items }));
  });

  constructor() {
    const timer = setInterval(() => {
      if (!this.loading() && !this.saving()) {
        this.channelResource.reload();
        this.feedResource.reload();
      }
    }, 15_000);
    this.destroyRef.onDestroy(() => clearInterval(timer));
  }

  protected refreshAll(): void {
    if (this.saving()) return;
    this.channelResource.reload();
    this.eventResource.reload();
    this.subscriptionResource.reload();
    this.feedResource.reload();
  }

  private mutate<T>(request: Observable<T>, success: (result: T) => void, failure?: () => void): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.mutationError.set('');
    request.pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.saving.set(false))).subscribe({
      next: success,
      error: err => {
        const message = err.error?.error ?? err.message ?? 'Request failed';
        this.mutationError.set(message);
        this.snack.open(message, 'OK', { duration: 6000 });
        failure?.();
      },
    });
  }

  protected addChannel(): void {
    const ref = this.dialog.open(ChannelDialogComponent, { width: '480px', data: {} });
    ref.afterClosed().pipe(takeUntilDestroyed(this.destroyRef)).subscribe((result?: ChannelDialogResult) => {
      if (!result) return;
      this.mutate(this.api.createAlertChannel(result), () => {
        this.snack.open('Channel created. Test it, then enable event subscriptions.', 'OK', { duration: 6000 });
        this.channelResource.reload();
      });
    });
  }

  protected editChannel(channel: AlertChannel): void {
    const ref = this.dialog.open(ChannelDialogComponent, { width: '480px', data: { channel } });
    ref.afterClosed().pipe(takeUntilDestroyed(this.destroyRef)).subscribe((result?: ChannelDialogResult) => {
      if (!result) return;
      this.mutate(this.api.updateAlertChannel(channel.id, result), () => {
        this.snack.open('Channel updated. Test any changed settings.', 'OK', { duration: 4000 });
        this.channelResource.reload();
      });
    });
  }

  protected toggleChannel(channel: AlertChannel, enabled: boolean): void {
    if (this.saving()) return;
    const previous = this.channels();
    this.channelResource.set({ channels: previous.map(item => item.id === channel.id ? { ...item, enabled } : item) });
    this.mutate(this.api.updateAlertChannel(channel.id, { enabled }), result => {
      this.channelResource.set({ channels: this.channels().map(item => item.id === channel.id ? result.channel : item) });
    }, () => this.channelResource.set({ channels: previous }));
  }

  protected testChannel(channel: AlertChannel): void {
    this.mutate(this.api.testAlertChannel(channel.id), () => {
      this.snack.open(`Test sent to ${channel.name}. A disabled channel still needs enabling.`, 'OK', { duration: 5000 });
      this.channelResource.reload();
    }, () => this.channelResource.reload());
  }

  protected deleteChannel(channel: AlertChannel): void {
    if (channel.type === 'inapp' || !confirm(`Delete channel "${channel.name}"?`)) return;
    this.mutate(this.api.deleteAlertChannel(channel.id), () => {
      this.channelResource.reload();
      this.subscriptionResource.reload();
    });
  }

  protected isSubscribed(eventId: string, channelId: string): boolean {
    return this.subscriptions().some(sub => sub.eventId === eventId && sub.channelId === channelId && sub.enabled);
  }

  protected toggleSubscription(eventId: string, channelId: string, enabled: boolean): void {
    if (this.saving()) return;
    const previous = this.subscriptions();
    const next = previous.filter(sub => sub.eventId !== eventId || sub.channelId !== channelId);
    next.push({ eventId, channelId, enabled });
    this.subscriptionResource.set({ subscriptions: next });
    this.mutate(this.api.saveAlertSubscriptions(next), () => {}, () =>
      this.subscriptionResource.set({ subscriptions: previous }),
    );
  }

  protected markAllRead(): void {
    this.mutate(this.api.markAlertsRead(), () => this.feedResource.reload());
  }

  protected onSeverityFilterChange(value: string): void { this.feedSeverityFilter.set(value); }
  protected onSearchChange(value: string): void { this.feedSearch.set(value); }

  protected severityIcon(severity: string): string {
    return ({ debug: 'bug_report', info: 'info', success: 'check_circle', warning: 'warning', error: 'error' } as Record<string, string>)[severity] ?? 'circle';
  }

  protected channelIcon(type: string): string {
    return ({ inapp: 'notifications', telegram: 'send', discord: 'forum' } as Record<string, string>)[type] ?? 'circle';
  }

  protected deliveryIcon(status: string): string {
    return ({ ok: 'check', failed: 'close', pending: 'schedule', skipped: 'block' } as Record<string, string>)[status] ?? 'help';
  }

  protected emitTest(): void {
    this.mutate(this.api.emitTestAlert({
      eventDefId: 'system.test',
      title: 'Manual test alert',
      message: 'Triggered from the cockpit Alerts page.',
      severity: 'info',
    }), () => {
      this.snack.open('Test recorded. Open Feed to inspect subscribed-channel delivery results.', 'OK', { duration: 6000 });
      this.feedResource.reload();
      this.channelResource.reload();
    });
  }
}
