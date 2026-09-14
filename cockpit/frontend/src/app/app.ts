import { Component, ChangeDetectionStrategy, signal, computed, OnInit, OnDestroy, inject } from '@angular/core';
import { Router, RouterOutlet, RouterLink, RouterLinkActive } from '@angular/router';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatListModule } from '@angular/material/list';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ApiService } from './core/api.service';
import { Subscription, forkJoin, interval, startWith, switchMap, catchError, of, map } from 'rxjs';

interface NavItem {
  icon: string;
  label: string;
  route: string;
  disabled: boolean;
  badge?: string;
  showUnread?: boolean;
}

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    MatSidenavModule,
    MatIconModule,
    MatButtonModule,
    MatListModule,
    MatTooltipModule,
  ],
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private healthSub?: Subscription;
  private mt5Sub?: Subscription;
  private alertsSub?: Subscription;
  private operateSub?: Subscription;
  protected backendConnected = signal(false);
  protected mt5Running = signal(false);
  protected alertsUnread = signal(0);
  protected alertsUnavailable = signal(false);
  protected operateUnavailable = signal(false);
  protected sidebarCollapsed = signal(true);
  /** Paused sessions can still have real broker exposure. */
  protected realActiveCount = signal(0);

  protected readonly navItems: NavItem[] = [
    { icon: 'dashboard', label: 'Dashboard', route: '/dashboard', disabled: false },
    { icon: 'schedule', label: 'Market Hours', route: '/market-hours', disabled: false },
    { icon: 'calendar_month', label: 'Economic Calendar', route: '/economic-calendar', disabled: false },
    { icon: 'gps_fixed', label: 'Operate', route: '/operate', disabled: false },
    { icon: 'play_circle', label: 'Tester', route: '/tester', disabled: false },
    { icon: 'description', label: 'Logs', route: '/logs', disabled: false },
    { icon: 'build', label: 'Tools', route: '/tools', disabled: false },
    { icon: 'forest', label: 'Pines', route: '/pines', disabled: false },
    { icon: 'settings', label: 'Config', route: '/config', disabled: false },
    { icon: 'group', label: 'Accounts', route: '/accounts', disabled: false },
    { icon: 'notifications', label: 'Alerts', route: '/alerts', disabled: false, showUnread: true },
  ];

  protected sidebarWidth = computed(() =>
    this.sidebarCollapsed() ? 'var(--ab-sidebar-collapsed)' : 'var(--ab-sidebar-width)'
  );

  ngOnInit(): void {
    this.healthSub = interval(10_000).pipe(
      startWith(0),
      switchMap(() => this.api.health().pipe(
        map(() => true),
        catchError(() => of(false)),
      )),
    ).subscribe(ok => this.backendConnected.set(ok));

    this.mt5Sub = interval(10_000).pipe(
      startWith(0),
      switchMap(() => this.api.getMt5Status().pipe(
        map(s => s.running),
        catchError(() => of(false)),
      )),
    ).subscribe(running => this.mt5Running.set(running));

    this.alertsSub = interval(15_000).pipe(
      startWith(0),
      switchMap(() => this.api.getAlertsUnread().pipe(
        map(r => {
          this.alertsUnavailable.set(false);
          return r.unread;
        }),
        catchError(() => {
          this.alertsUnavailable.set(true);
          return of(null);
        }),
      )),
    ).subscribe(n => { if (n !== null) this.alertsUnread.set(n); });

    // Real-money guard: poll Operate sessions + Accounts every 10 s and count
    // active sessions whose account is on a real-money environment. The chip
    // in the bottom-right makes that count visible from every page.
    this.operateSub = interval(10_000).pipe(
      startWith(0),
      switchMap(() =>
        forkJoin({
          sessions: this.api.getOperateSessions().pipe(map((res) => res.sessions)),
          accounts: this.api.getAccounts(),
        }).pipe(catchError(() => {
          this.operateUnavailable.set(true);
          return of(null);
        })),
      ),
    ).subscribe((result) => {
      if (!result) return;
      this.operateUnavailable.set(false);
      const { sessions, accounts } = result;
      const realIds = new Set(
        accounts.filter((a) => (a.environment ?? '').toLowerCase() === 'real').map((a) => a.id),
      );
      const count = sessions.filter(
        (s) => (s.status === 'running' || s.status === 'paused' || s.status === 'starting') &&
          (s.environment ? s.environment === 'real' : realIds.has(s.accountId)),
      ).length;
      this.realActiveCount.set(count);
    });
  }

  protected goToOperate(): void {
    this.router.navigateByUrl('/operate');
  }

  ngOnDestroy(): void {
    this.healthSub?.unsubscribe();
    this.mt5Sub?.unsubscribe();
    this.alertsSub?.unsubscribe();
    this.operateSub?.unsubscribe();
  }

  protected toggleSidebar(): void {
    this.sidebarCollapsed.update(v => !v);
  }
}
