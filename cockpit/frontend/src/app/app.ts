import { Component, ChangeDetectionStrategy, signal, computed, OnInit, OnDestroy, inject } from '@angular/core';
import { RouterOutlet, RouterLink, RouterLinkActive } from '@angular/router';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatListModule } from '@angular/material/list';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ApiService } from './core/api.service';
import { Subscription, interval, startWith, switchMap, catchError, of, map } from 'rxjs';

interface NavItem {
  icon: string;
  label: string;
  route: string;
  disabled: boolean;
  badge?: string;
}

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    MatSidenavModule,
    MatToolbarModule,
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
  private healthSub?: Subscription;
  protected backendConnected = signal(false);
  protected sidebarCollapsed = signal(false);

  protected readonly navItems: NavItem[] = [
    { icon: 'dashboard', label: 'Dashboard', route: '/', disabled: false },
    { icon: 'gps_fixed', label: 'Operate', route: '/operate', disabled: true, badge: 'Coming Soon' },
    { icon: 'play_circle', label: 'Simulator', route: '/simulator', disabled: false },
    { icon: 'science', label: 'Backtest', route: '/backtest', disabled: false },
    { icon: 'description', label: 'Logs', route: '/logs', disabled: false },
    { icon: 'build', label: 'Tools', route: '/tools', disabled: false },
    { icon: 'forest', label: 'Pines', route: '/pines', disabled: false },
    { icon: 'settings', label: 'Config', route: '/config', disabled: false },
    { icon: 'group', label: 'Accounts', route: '/accounts', disabled: false },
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
  }

  ngOnDestroy(): void {
    this.healthSub?.unsubscribe();
  }

  protected toggleSidebar(): void {
    this.sidebarCollapsed.update(v => !v);
  }
}
